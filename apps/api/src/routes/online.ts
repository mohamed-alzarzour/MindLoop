import crypto from "crypto";
import os from "os";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { GameMode, GameStatus } from "@prisma/client";
import { prisma } from "../lib/prisma.js";
import { config } from "../config.js";
import { AUTH_COOKIE_NAME } from "../lib/auth.js";
import type { JwtPayload } from "../middleware/auth.js";

const joinRoomSchema = z.object({
  roomCode: z.string().trim().min(4).max(12),
  displayName: z.string().trim().min(2).max(40).optional(),
  teamId: z.string().uuid().optional(),
});

const pairTeamSchema = z.object({
  roomCode: z.string().trim().min(4).max(12),
  teamId: z.string().uuid(),
  displayName: z.string().trim().min(1).max(40).optional(),
});

function detectLanIp(): string | null {
  const ifaces = os.networkInterfaces();
  const candidates: Array<{ ip: string; priority: number }> = [];

  for (const name of Object.keys(ifaces)) {
    // Skip virtual Docker / container bridge interfaces
    if (/^(docker|br-|veth|virbr)/i.test(name)) continue;

    for (const iface of ifaces[name] || []) {
      if (iface.family !== "IPv4" || iface.internal) continue;
      if (iface.address.startsWith("192.168.")) {
        candidates.push({ ip: iface.address, priority: 1 });
      } else if (iface.address.startsWith("10.")) {
        candidates.push({ ip: iface.address, priority: 2 });
      } else if (/^172\.(1[6-9]|2\d|3[01])\./.test(iface.address)) {
        candidates.push({ ip: iface.address, priority: 3 });
      } else if (iface.address.startsWith("100.")) {
        candidates.push({ ip: iface.address, priority: 4 });
      }
    }
  }

  candidates.sort((a, b) => a.priority - b.priority);
  return candidates[0]?.ip ?? null;
}

export async function onlineRoutes(app: FastifyInstance): Promise<void> {
  // GET /api/network-info — Helps TV QR codes use LAN IP when running locally on home Wi-Fi
  // Disabled in production so cloud/container private IPs are never disclosed.
  app.get("/api/network-info", async (_request, reply) => {
    if (config.isProd) {
      return reply.send({
        lanIp: null,
        suggestedWebOrigin: null,
        suggestedApiOrigin: null,
      });
    }
    const lanIp = detectLanIp();
    return reply.send({
      lanIp,
      suggestedWebOrigin: lanIp ? `http://${lanIp}:3000` : null,
      suggestedApiOrigin: lanIp ? `http://${lanIp}:4100` : null,
    });
  });

  // GET /api/online/rooms/:code — Public room lobby summary (zero answers leaked)
  app.get("/api/online/rooms/:code", async (request, reply) => {
    const { code } = request.params as { code: string };
    const normalizedCode = code.trim().toUpperCase();

    const session = await prisma.gameSession.findUnique({
      where: { roomCode: normalizedCode },
      include: {
        teams: { orderBy: { orderIndex: "asc" } },
        participants: {
          select: {
            id: true,
            displayName: true,
            teamId: true,
            isHost: true,
            isConnected: true,
          },
        },
      },
    });

    if (
      !session ||
      (session.mode !== GameMode.ONLINE && session.mode !== GameMode.TV_CONTROLLER)
    ) {
      return reply.status(404).send({
        error: "ROOM_NOT_FOUND",
        message: "Online or TV room not found",
      });
    }

    return reply.send({
      room: {
        gameId: session.id,
        roomCode: session.roomCode,
        name: session.name,
        mode: session.mode,
        language: session.language,
        gradingMode: session.gradingMode,
        status: session.status,
        teams: session.teams.map((t) => ({
          id: t.id,
          name: t.name,
          color: t.color,
          score: t.score,
        })),
        participants: session.participants,
      },
    });
  });

  // POST /api/online/join — Guest (or logged-in user) joins an online or TV room
  app.post("/api/online/join", async (request, reply) => {
    const parsed = joinRoomSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({
        error: "VALIDATION_ERROR",
        message: "Valid room code and display name are required",
        details: parsed.error.flatten().fieldErrors,
      });
    }

    const code = parsed.data.roomCode.toUpperCase();
    const session = await prisma.gameSession.findUnique({
      where: { roomCode: code },
      include: { teams: { orderBy: { orderIndex: "asc" } } },
    });

    if (
      !session ||
      (session.mode !== GameMode.ONLINE && session.mode !== GameMode.TV_CONTROLLER)
    ) {
      return reply.status(404).send({
        error: "ROOM_NOT_FOUND",
        message: "Room not found — double-check the room code",
      });
    }

    if (session.status === GameStatus.FINISHED) {
      return reply.status(410).send({
        error: "ROOM_FINISHED",
        message: "This game has already finished",
      });
    }

    let userId: string | null = null;
    let userRecord: { firstName: string; lastName: string; avatarUrl: string | null } | null =
      null;
    try {
      const authHeader = request.headers.authorization;
      const token = authHeader?.startsWith("Bearer ")
        ? authHeader.slice(7)
        : request.cookies?.[AUTH_COOKIE_NAME];
      if (token) {
        const decoded = app.jwt.verify<JwtPayload>(token);
        const found = await prisma.user.findUnique({
          where: { id: decoded.sub },
          select: { id: true, firstName: true, lastName: true, avatarUrl: true, isActive: true },
        });
        if (found && found.isActive) {
          userId = found.id;
          userRecord = {
            firstName: found.firstName,
            lastName: found.lastName,
            avatarUrl: found.avatarUrl,
          };
        }
      }
    } catch {
      userId = null;
    }

    const resolvedName =
      parsed.data.displayName?.trim() ||
      (userRecord ? `${userRecord.firstName} ${userRecord.lastName}`.trim() : "");

    if (!resolvedName || resolvedName.length < 2) {
      return reply.status(400).send({
        error: "DISPLAY_NAME_REQUIRED",
        message: "Display name is required for guests",
      });
    }

    const defaultTeamId =
      parsed.data.teamId &&
      session.teams.some((t) => t.id === parsed.data.teamId)
        ? parsed.data.teamId
        : (session.teams[0]?.id ?? null);

    // If this logged-in user already joined this room (or is re-entering via invite link),
    // seamlessly reuse their participant record instead of creating duplicates!
    let participant = userId
      ? await prisma.gameParticipant.findFirst({
          where: { gameSessionId: session.id, userId, isHost: false },
        })
      : null;

    let guestToken = participant?.guestToken || crypto.randomBytes(20).toString("hex");

    if (participant) {
      participant = await prisma.gameParticipant.update({
        where: { id: participant.id },
        data: {
          guestToken,
          displayName: resolvedName,
          isConnected: true,
        },
      });
    } else {
      participant = await prisma.gameParticipant.create({
        data: {
          gameSessionId: session.id,
          teamId: defaultTeamId,
          userId,
          guestToken,
          displayName: resolvedName,
          isHost: false,
          isConnected: true,
        },
      });
    }

    return reply.status(201).send({
      join: {
        gameId: session.id,
        roomCode: session.roomCode,
        name: session.name,
        mode: session.mode,
        gradingMode: session.gradingMode,
        participantId: participant.id,
        guestToken,
        displayName: participant.displayName,
        avatarUrl: userRecord?.avatarUrl ?? null,
        isAuthenticated: Boolean(userId),
        teamId: participant.teamId,
        teams: session.teams.map((t) => ({
          id: t.id,
          name: t.name,
          color: t.color,
        })),
      },
    });
  });

  // POST /api/online/pair-team — Dedicated Team QR scan pairing for TV_CONTROLLER mode!
  app.post("/api/online/pair-team", async (request, reply) => {
    const parsed = pairTeamSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({
        error: "VALIDATION_ERROR",
        message: "Valid roomCode and teamId are required",
      });
    }

    const code = parsed.data.roomCode.toUpperCase();
    const session = await prisma.gameSession.findUnique({
      where: { roomCode: code },
      include: { teams: { orderBy: { orderIndex: "asc" } } },
    });

    if (!session || session.mode !== GameMode.TV_CONTROLLER) {
      return reply.status(404).send({
        error: "TV_ROOM_NOT_FOUND",
        message: "TV Controller room not found",
      });
    }
    if (session.status === GameStatus.FINISHED) {
      return reply.status(409).send({
        error: "GAME_FINISHED",
        message: "This game has already finished",
      });
    }

    const team = session.teams.find((t) => t.id === parsed.data.teamId);
    if (!team) {
      return reply.status(404).send({
        error: "TEAM_NOT_FOUND",
        message: "Team not found in this room",
      });
    }

    const guestToken = crypto.randomBytes(20).toString("hex");
    const participant = await prisma.gameParticipant.create({
      data: {
        gameSessionId: session.id,
        teamId: team.id,
        userId: null,
        guestToken,
        displayName: parsed.data.displayName?.trim() || team.name,
        isHost: false,
        isConnected: true,
      },
    });

    return reply.status(201).send({
      controller: {
        gameId: session.id,
        roomCode: session.roomCode,
        gameName: session.name,
        gradingMode: session.gradingMode,
        participantId: participant.id,
        guestToken,
        teamId: team.id,
        teamName: team.name,
        teamColor: team.color,
      },
    });
  });
}
