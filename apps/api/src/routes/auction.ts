import type { FastifyInstance } from "fastify";
import { z } from "zod";
import {
  createAuctionRoomSchema,
  safeImageRefSchema,
} from "@mindloop/shared";
import { prisma } from "../lib/prisma.js";
import { AUTH_COOKIE_NAME } from "../lib/auth.js";
import { requireAuth, requireVerifiedEmail, type JwtPayload } from "../middleware/auth.js";
import { auctionManager } from "../realtime/auctionManager.js";

const joinAuctionSchema = z.object({
  displayName: z.string().trim().min(2).max(40).optional(),
  avatarUrl: safeImageRefSchema.nullable().optional(),
  teamId: z.string().trim().max(24).optional(),
});

export async function auctionRoutes(app: FastifyInstance): Promise<void> {
  app.post(
    "/api/arcade/auction/rooms",
    { preHandler: [requireAuth, requireVerifiedEmail] },
    async (request, reply) => {
      const parsed = createAuctionRoomSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.status(400).send({
          error: "VALIDATION_ERROR",
          message: "Invalid Auction settings",
          details: parsed.error.flatten().fieldErrors,
        });
      }

      const room = auctionManager.createRoom(
        request.currentUser!.id,
        parsed.data
      );

      return reply.status(201).send({
        room: auctionManager.serializeRoom(room),
      });
    }
  );

  app.get("/api/arcade/auction/rooms/:code", async (request, reply) => {
    const { code } = request.params as { code: string };
    const room = auctionManager.getRoom(code);
    if (!room) {
      return reply.status(404).send({
        error: "ROOM_NOT_FOUND",
        message: "Auction room not found",
      });
    }
    return reply.send({ room: auctionManager.serializeRoom(room) });
  });

  app.post(
    "/api/arcade/auction/rooms/:code/join",
    async (request, reply) => {
      const { code } = request.params as { code: string };
      const parsed = joinAuctionSchema.safeParse(request.body || {});
      if (!parsed.success) {
        return reply.status(400).send({
          error: "VALIDATION_ERROR",
          message: "Invalid join payload",
          details: parsed.error.flatten().fieldErrors,
        });
      }

      const room = auctionManager.getRoom(code);
      if (!room) {
        return reply.status(404).send({
          error: "ROOM_NOT_FOUND",
          message: "Auction room not found",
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
        const player = auctionManager.joinPlayer({
          roomCode: room.roomCode,
          userId,
          displayName: resolvedName,
          avatarUrl: parsed.data.avatarUrl || userAvatar,
          teamId: parsed.data.teamId,
        });

        return reply.status(201).send({
          join: {
            roomCode: room.roomCode,
            gameName: room.settings.name,
            playerId: player.id,
            token: player.token,
            displayName: player.displayName,
            avatarUrl: player.avatarUrl,
            teamId: player.teamId,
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
