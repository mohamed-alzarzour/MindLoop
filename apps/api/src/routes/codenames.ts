import type { FastifyInstance } from "fastify";
import { z } from "zod";
import {
  createCodenamesRoomSchema,
  safeImageRefSchema,
} from "@mindloop/shared";
import { prisma } from "../lib/prisma.js";
import { AUTH_COOKIE_NAME } from "../lib/auth.js";
import { requireAuth, requireVerifiedEmail, type JwtPayload } from "../middleware/auth.js";
import { codenamesManager } from "../realtime/codenamesManager.js";

const joinCodenamesSchema = z.object({
  displayName: z.string().trim().min(2).max(40).optional(),
  avatarUrl: safeImageRefSchema.nullable().optional(),
  team: z.enum(["RED", "BLUE"]).optional(),
  role: z.enum(["SPYMASTER", "OPERATIVE"]).optional(),
});

export async function codenamesRoutes(app: FastifyInstance): Promise<void> {
  // POST /api/arcade/codenames/rooms — Host creates a Codenames 5x5 room
  app.post(
    "/api/arcade/codenames/rooms",
    { preHandler: [requireAuth, requireVerifiedEmail] },
    async (request, reply) => {
      const parsed = createCodenamesRoomSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.status(400).send({
          error: "VALIDATION_ERROR",
          message: "Invalid Codenames settings",
          details: parsed.error.flatten().fieldErrors,
        });
      }

      const room = codenamesManager.createRoom(
        request.currentUser!.id,
        parsed.data
      );

      return reply.status(201).send({
        room: codenamesManager.serializeRoom(room, null),
      });
    }
  );

  // GET /api/arcade/codenames/rooms/:code — Public TV-safe room summary (NO secret colors!)
  app.get("/api/arcade/codenames/rooms/:code", async (request, reply) => {
    const { code } = request.params as { code: string };
    const room = codenamesManager.getRoom(code);
    if (!room) {
      return reply.status(404).send({
        error: "ROOM_NOT_FOUND",
        message: "Codenames room not found",
      });
    }
    return reply.send({ room: codenamesManager.serializeRoom(room, null) });
  });

  // POST /api/arcade/codenames/rooms/:code/join — Single QR join for logged-in users & guests!
  app.post(
    "/api/arcade/codenames/rooms/:code/join",
    async (request, reply) => {
      const { code } = request.params as { code: string };
      const parsed = joinCodenamesSchema.safeParse(request.body || {});
      if (!parsed.success) {
        return reply.status(400).send({
          error: "VALIDATION_ERROR",
          message: "Invalid join payload",
          details: parsed.error.flatten().fieldErrors,
        });
      }

      const room = codenamesManager.getRoom(code);
      if (!room) {
        return reply.status(404).send({
          error: "ROOM_NOT_FOUND",
          message: "Codenames room not found",
        });
      }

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
        const player = codenamesManager.joinPlayer({
          roomCode: room.roomCode,
          userId,
          displayName: resolvedName,
          avatarUrl: parsed.data.avatarUrl || userAvatar,
          preferredTeam: parsed.data.team,
          preferredRole: parsed.data.role,
        });

        return reply.status(201).send({
          join: {
            roomCode: room.roomCode,
            gameName: room.settings.name,
            playerId: player.id,
            token: player.token,
            displayName: player.displayName,
            avatarUrl: player.avatarUrl,
            team: player.team,
            role: player.role,
            isController: player.isController,
            isAuthenticated: Boolean(userId),
          },
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Join failed";
        return reply
          .status(msg === "ROOM_FULL" ? 409 : 400)
          .send({ error: msg, message: msg });
      }
    }
  );
}
