import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { createLetterRushRoomSchema, safeImageRefSchema } from "@mindloop/shared";
import { prisma } from "../lib/prisma.js";
import { AUTH_COOKIE_NAME } from "../lib/auth.js";
import { requireAuth, requireVerifiedEmail, type JwtPayload } from "../middleware/auth.js";
import { letterRushManager } from "../realtime/letterRushManager.js";
import { hexLettersManager } from "../realtime/hexLettersManager.js";
import { codenamesManager } from "../realtime/codenamesManager.js";
import { bluffLoopManager } from "../realtime/bluffLoopManager.js";
import { millionaireManager } from "../realtime/millionaireManager.js";
import { spyLoopManager } from "../realtime/spyLoopManager.js";
import { auctionManager } from "../realtime/auctionManager.js";

const joinLetterRushSchema = z.object({
  displayName: z.string().trim().min(2).max(40).optional(),
  avatarUrl: safeImageRefSchema.nullable().optional(),
});

export async function letterRushRoutes(app: FastifyInstance): Promise<void> {
  // GET /api/party/lookup/:code — Unified lookup across ALL MindLoop games!
  app.get("/api/party/lookup/:code", async (request, reply) => {
    const { code } = request.params as { code: string };
    const normalized = code.trim().toUpperCase();

    const lrRoom = letterRushManager.getRoom(normalized);
    if (lrRoom) {
      return reply.send({
        gameType: "LETTER_RUSH",
        roomCode: lrRoom.roomCode,
        name: lrRoom.settings.name,
        playerCount: lrRoom.players.size,
      });
    }

    const hxRoom = hexLettersManager.getRoom(normalized);
    if (hxRoom) {
      return reply.send({
        gameType: "HEX_LETTERS",
        roomCode: hxRoom.roomCode,
        name: hxRoom.settings.name,
        playerCount: hxRoom.players.size,
      });
    }

    const cnRoom = codenamesManager.getRoom(normalized);
    if (cnRoom) {
      return reply.send({
        gameType: "CODENAMES",
        roomCode: cnRoom.roomCode,
        name: cnRoom.settings.name,
        playerCount: cnRoom.players.size,
      });
    }

    const bfRoom = bluffLoopManager.getRoom(normalized);
    if (bfRoom) {
      return reply.send({
        gameType: "BLUFF_LOOP",
        roomCode: bfRoom.roomCode,
        name: bfRoom.settings.name,
        playerCount: bfRoom.players.size,
      });
    }

    const mlRoom = millionaireManager.getRoom(normalized);
    if (mlRoom) {
      return reply.send({
        gameType: "MILLIONAIRE",
        roomCode: mlRoom.roomCode,
        name: mlRoom.settings.name,
        playerCount: mlRoom.players.size,
      });
    }

    const spRoom = spyLoopManager.getRoom(normalized);
    if (spRoom) {
      return reply.send({
        gameType: "SPY_LOOP",
        roomCode: spRoom.roomCode,
        name: spRoom.settings.name,
        playerCount: spRoom.players.size,
      });
    }

    const auRoom = auctionManager.getRoom(normalized);
    if (auRoom) {
      return reply.send({
        gameType: "TOP_TEN_AUCTION",
        roomCode: auRoom.roomCode,
        name: auRoom.settings.name,
        playerCount: auRoom.players.size,
      });
    }

    const triviaSession = await prisma.gameSession.findUnique({
      where: { roomCode: normalized },
      select: { id: true, roomCode: true, name: true, mode: true },
    });
    if (triviaSession) {
      return reply.send({
        gameType: "TRIVIA_BOARD",
        roomCode: triviaSession.roomCode,
        name: triviaSession.name,
        mode: triviaSession.mode,
      });
    }

    return reply.status(404).send({
      error: "ROOM_NOT_FOUND",
      message: "Room not found — check your code and try again",
    });
  });

  // POST /api/arcade/letter-rush/rooms — Host creates a new Letter Rush party room
  app.post(
    "/api/arcade/letter-rush/rooms",
    { preHandler: [requireAuth, requireVerifiedEmail] },
    async (request, reply) => {
      const parsed = createLetterRushRoomSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.status(400).send({
          error: "VALIDATION_ERROR",
          message: "Invalid Letter Rush settings",
          details: parsed.error.flatten().fieldErrors,
        });
      }

      const room = letterRushManager.createRoom(
        request.currentUser!.id,
        parsed.data
      );

      return reply.status(201).send({
        room: letterRushManager.serializeRoom(room),
      });
    }
  );

  // GET /api/arcade/letter-rush/rooms/:code — Public room lobby info
  app.get("/api/arcade/letter-rush/rooms/:code", async (request, reply) => {
    const { code } = request.params as { code: string };
    const room = letterRushManager.getRoom(code);
    if (!room) {
      return reply.status(404).send({
        error: "ROOM_NOT_FOUND",
        message: "Letter Rush room not found",
      });
    }
    return reply.send({ room: letterRushManager.serializeRoom(room) });
  });

  // POST /api/arcade/letter-rush/rooms/:code/join — Single QR / code entry for ALL players (logged-in OR Guest!)
  app.post(
    "/api/arcade/letter-rush/rooms/:code/join",
    async (request, reply) => {
      const { code } = request.params as { code: string };
      const parsed = joinLetterRushSchema.safeParse(request.body || {});
      if (!parsed.success) {
        return reply.status(400).send({
          error: "VALIDATION_ERROR",
          message: "Invalid join payload",
          details: parsed.error.flatten().fieldErrors,
        });
      }

      const room = letterRushManager.getRoom(code);
      if (!room) {
        return reply.status(404).send({
          error: "ROOM_NOT_FOUND",
          message: "Letter Rush room not found",
        });
      }

      // Auto-detect logged-in user so they enter directly with their account & avatar!
      let userId: string | null = null;
      let userName = "";
      let userAvatar: string | null = null;
      try {
        const authHeader = request.headers.authorization;
        const token = authHeader?.startsWith("Bearer ")
          ? authHeader.slice(7)
          : request.cookies?.[AUTH_COOKIE_NAME];
        if (token) {
          const decoded = app.jwt.verify<JwtPayload>(token);
          const dbUser = await prisma.user.findUnique({
            where: { id: decoded.sub },
            select: {
              id: true,
              firstName: true,
              lastName: true,
              avatarUrl: true,
              isActive: true,
            },
          });
          if (dbUser && dbUser.isActive) {
            userId = dbUser.id;
            userName = `${dbUser.firstName} ${dbUser.lastName}`.trim();
            userAvatar = dbUser.avatarUrl;
          }
        }
      } catch {
        userId = null;
      }

      const resolvedName = parsed.data.displayName?.trim() || userName;
      if (!resolvedName || resolvedName.length < 2) {
        return reply.status(400).send({
          error: "DISPLAY_NAME_REQUIRED",
          message: "Please enter your name to join",
        });
      }

      try {
        const player = letterRushManager.joinPlayer({
          roomCode: room.roomCode,
          userId,
          displayName: resolvedName,
          avatarUrl: parsed.data.avatarUrl || userAvatar,
        });

        return reply.status(201).send({
          join: {
            roomCode: room.roomCode,
            gameName: room.settings.name,
            playerId: player.id,
            token: player.token,
            displayName: player.displayName,
            avatarUrl: player.avatarUrl,
            color: player.color,
            isController: player.isController,
            isAuthenticated: Boolean(userId),
          },
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Could not join room";
        const status = msg === "ROOM_FULL" ? 409 : 400;
        return reply.status(status).send({ error: msg, message: msg });
      }
    }
  );
}
