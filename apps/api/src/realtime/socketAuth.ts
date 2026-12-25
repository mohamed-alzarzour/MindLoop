import type { FastifyInstance } from "fastify";
import type { Server as SocketIOServer, Socket } from "socket.io";
import { AUTH_COOKIE_NAME } from "../lib/auth.js";
import type { JwtPayload } from "../middleware/auth.js";
import { prisma } from "../lib/prisma.js";

/**
 * Parses a raw Cookie header into a key/value map.
 */
function parseCookieHeader(header: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const part of header.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) {
      try {
        out[key] = decodeURIComponent(val);
      } catch {
        out[key] = val;
      }
    }
  }
  return out;
}

/**
 * Attaches Socket.IO connection middleware that verifies the HTTP-only JWT cookie
 * (or handshake `auth.token`) and stores trusted `socket.data.userId` + `socket.data.role`.
 * Guests without a cookie connect cleanly with `socket.data.userId = null`.
 */
export function attachSocketAuthMiddleware(
  io: SocketIOServer,
  app: FastifyInstance
): void {
  io.use(async (socket, next) => {
    socket.data.userId = null;
    socket.data.role = null;

    try {
      const cookies = parseCookieHeader(socket.handshake.headers.cookie);
      const authToken =
        (typeof socket.handshake.auth?.token === "string"
          ? socket.handshake.auth.token
          : undefined) || cookies[AUTH_COOKIE_NAME];

      if (authToken) {
        const decoded = app.jwt.verify<JwtPayload>(authToken);
        const dbUser = await prisma.user.findUnique({
          where: { id: decoded.sub },
          select: { id: true, role: true, isActive: true, tokenVersion: true },
        });
        if (
          dbUser &&
          dbUser.isActive &&
          (typeof decoded.tv !== "number" || decoded.tv === dbUser.tokenVersion)
        ) {
          socket.data.userId = dbUser.id;
          socket.data.role = dbUser.role;
        }
      }
    } catch {
      socket.data.userId = null;
      socket.data.role = null;
    }

    next();
  });
}

/**
 * Verifies whether a socket belongs to the authenticated host user who created the room.
 */
export function isVerifiedHostSocket(
  socket: Socket,
  hostUserId: string
): boolean {
  return Boolean(socket.data?.userId && socket.data.userId === hostUserId);
}

/**
 * Reassigns `isController` if the current controller disconnects (prefers host user if connected,
 * otherwise picks the first connected player) so phone control never deadlocks!
 */
export function ensureLiveController<
  P extends {
    id: string;
    userId: string | null;
    isController: boolean;
    isConnected: boolean;
  },
>(players: Map<string, P>, hostUserId: string): void {
  const list = Array.from(players.values());
  const hasOnlineController = list.some(
    (p) => p.isController && p.isConnected
  );
  if (hasOnlineController) return;

  const onlinePlayers = list.filter((p) => p.isConnected);
  if (onlinePlayers.length === 0) return;

  for (const p of list) p.isController = false;
  const hostOnline = onlinePlayers.find((p) => p.userId === hostUserId);
  (hostOnline || onlinePlayers[0]).isController = true;
}

/**
 * Periodically evicts abandoned/idle in-memory party rooms (default 2 hours idle & 0 sockets)
 * to prevent unbounded RAM leaks.
 */
export function startRoomGarbageCollector<
  R extends {
    createdAt: number;
    tvSockets: Set<string>;
    socketToPlayer: Map<string, unknown>;
    timerHandle?: ReturnType<typeof setTimeout> | null;
  },
>(rooms: Map<string, R>, maxIdleMs = 2 * 60 * 60 * 1000): void {
  const timer = setInterval(() => {
    const now = Date.now();
    for (const [code, room] of rooms.entries()) {
      const noSockets =
        room.tvSockets.size === 0 && room.socketToPlayer.size === 0;
      if (noSockets && now - room.createdAt > maxIdleMs) {
        if (room.timerHandle) {
          clearTimeout(room.timerHandle);
          room.timerHandle = null;
        }
        rooms.delete(code);
      }
    }
  }, 15 * 60 * 1000);
  timer.unref();
}
