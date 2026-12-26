import type { FastifyReply, FastifyRequest } from "fastify";
import type { Prisma, User, UserWallet } from "@prisma/client";
import {
  hasPermission,
  type Permission,
  type UserRoleKey,
} from "@mindloop/shared";
import { prisma } from "../lib/prisma.js";
import { AUTH_COOKIE_NAME } from "../lib/auth.js";

export type AuthenticatedUser = User & { wallet: UserWallet | null };

declare module "fastify" {
  interface FastifyRequest {
    currentUser?: AuthenticatedUser;
  }
}

export interface JwtPayload {
  sub: string;
  role: UserRoleKey;
  tv?: number;
}

export async function requireAuth(
  request: FastifyRequest,
  reply: FastifyReply
): Promise<void> {
  try {
    let token: string | undefined;

    const authHeader = request.headers.authorization;
    if (authHeader?.startsWith("Bearer ")) {
      token = authHeader.slice(7);
    } else if (request.cookies?.[AUTH_COOKIE_NAME]) {
      token = request.cookies[AUTH_COOKIE_NAME];
    }

    if (!token) {
      return reply.status(401).send({
        error: "UNAUTHORIZED",
        message: "Authentication required",
      });
    }

    const payload = request.server.jwt.verify<JwtPayload>(token);
    const user = await prisma.user.findUnique({
      where: { id: payload.sub },
      include: { wallet: true },
    });

    if (!user || !user.isActive) {
      return reply.status(401).send({
        error: "UNAUTHORIZED",
        message: "Account is invalid or deactivated",
      });
    }

    // Reject revoked tokens after password change or account suspension
    if (typeof payload.tv === "number" && payload.tv !== user.tokenVersion) {
      return reply.status(401).send({
        error: "SESSION_REVOKED",
        message: "Session expired — please sign in again",
      });
    }

    request.currentUser = user;
  } catch {
    return reply.status(401).send({
      error: "UNAUTHORIZED",
      message: "Invalid or expired session",
    });
  }
}

export function requirePermission(permission: Permission) {
  return async (request: FastifyRequest, reply: FastifyReply): Promise<void> => {
    await requireAuth(request, reply);
    if (reply.sent) return;

    const user = request.currentUser;
    if (!user || !hasPermission(user.role as UserRoleKey, permission)) {
      return reply.status(403).send({
        error: "FORBIDDEN",
        message: `Missing required permission: ${permission}`,
      });
    }
  };
}

/**
 * Allows ADMIN / SUPER_ADMIN or any PLAYER whose email is verified via Resend.
 * Unverified players can still log in and play Shared Screen games immediately,
 * while Online/TV QR hosting and community submissions require verified email.
 */
export async function requireVerifiedEmail(
  request: FastifyRequest,
  reply: FastifyReply
): Promise<void> {
  if (!request.currentUser) {
    await requireAuth(request, reply);
    if (reply.sent) return;
  }

  const user = request.currentUser;
  if (!user) return;
  if (user.role === "ADMIN" || user.role === "SUPER_ADMIN" || user.emailVerified) {
    return;
  }

  return reply.status(403).send({
    error: "EMAIL_NOT_VERIFIED",
    message:
      "Please verify your email address first to host online/QR rooms or submit community categories.",
  });
}

export async function writeAuditLog(params: {
  actorId: string;
  action: string;
  entityType: string;
  entityId?: string;
  metadata?: Prisma.InputJsonValue;
}): Promise<void> {
  await prisma.auditLog.create({
    data: {
      actorId: params.actorId,
      action: params.action,
      entityType: params.entityType,
      entityId: params.entityId,
      metadata: params.metadata,
    },
  });
}
