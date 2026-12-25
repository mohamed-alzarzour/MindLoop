import type { FastifyInstance } from "fastify";
import {
  ColorMode,
  CreditTxType,
  Language,
  Prisma,
  UserRole,
} from "@prisma/client";
import {
  changePasswordSchema,
  loginSchema,
  registerSchema,
  themeKeyToPrisma,
  updateProfileSchema,
} from "@mindloop/shared";
import { prisma } from "../lib/prisma.js";
import {
  clearAuthCookie,
  hashPassword,
  setAuthCookie,
  toAuthUserDTO,
  verifyPassword,
} from "../lib/auth.js";
import { requireAuth } from "../middleware/auth.js";
import { config } from "../config.js";

const STARTER_GAME_CREDITS = 3;

export async function authRoutes(app: FastifyInstance): Promise<void> {
  // POST /api/auth/register
  app.post("/api/auth/register", async (request, reply) => {
    const parsed = registerSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({
        error: "VALIDATION_ERROR",
        message: "Invalid registration data",
        details: parsed.error.flatten().fieldErrors,
      });
    }

    const data = parsed.data;
    const existing = await prisma.user.findUnique({
      where: { email: data.email },
    });
    if (existing) {
      return reply.status(409).send({
        error: "EMAIL_EXISTS",
        message: "An account with this email already exists",
      });
    }

    const passwordHash = await hashPassword(data.password);
    const parsedBirthDate =
      data.birthDate && !Number.isNaN(Date.parse(data.birthDate))
        ? new Date(data.birthDate)
        : null;

    let user;
    try {
      user = await prisma.$transaction(async (tx) => {
        const created = await tx.user.create({
          data: {
            email: data.email,
            passwordHash,
            firstName: data.firstName,
            lastName: data.lastName,
            phoneCountryCode: data.phoneCountryCode,
            phoneNumber: data.phoneNumber || null,
            birthDate: parsedBirthDate,
            role: UserRole.PLAYER,
            preferredLang: data.preferredLang as Language,
            lastLoginAt: new Date(),
            wallet: {
              create: {
                gameCredits: STARTER_GAME_CREDITS,
              },
            },
          },
          include: { wallet: true },
        });

        await tx.creditTransaction.create({
          data: {
            userId: created.id,
            type: CreditTxType.GRANT,
            delta: STARTER_GAME_CREDITS,
            balanceAfter: STARTER_GAME_CREDITS,
            reason: "Welcome starter game credits",
          },
        });

        return created;
      });
    } catch (err) {
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === "P2002"
      ) {
        return reply.status(409).send({
          error: "EMAIL_EXISTS",
          message: "An account with this email already exists",
        });
      }
      throw err;
    }

    const token = app.jwt.sign(
      { sub: user.id, role: user.role, tv: user.tokenVersion },
      { expiresIn: "14d" }
    );
    setAuthCookie(reply, token);

    return reply.status(201).send({
      user: toAuthUserDTO(user),
      token,
      freeMode: config.freeMode,
    });
  });

  // POST /api/auth/login
  app.post("/api/auth/login", async (request, reply) => {
    const parsed = loginSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({
        error: "VALIDATION_ERROR",
        message: "Invalid login payload",
        details: parsed.error.flatten().fieldErrors,
      });
    }

    const { email, password } = parsed.data;
    const user = await prisma.user.findUnique({
      where: { email },
      include: { wallet: true },
    });

    if (!user || !(await verifyPassword(password, user.passwordHash))) {
      return reply.status(401).send({
        error: "INVALID_CREDENTIALS",
        message: "Invalid email or password",
      });
    }

    if (!user.isActive) {
      return reply.status(403).send({
        error: "ACCOUNT_DISABLED",
        message: "This account has been deactivated",
      });
    }

    const refreshed = await prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
      include: { wallet: true },
    });

    const token = app.jwt.sign(
      { sub: refreshed.id, role: refreshed.role, tv: refreshed.tokenVersion },
      { expiresIn: "14d" }
    );
    setAuthCookie(reply, token);

    return reply.send({
      user: toAuthUserDTO(refreshed),
      token,
      freeMode: config.freeMode,
    });
  });

  // POST /api/auth/logout
  app.post("/api/auth/logout", async (_request, reply) => {
    clearAuthCookie(reply);
    return reply.send({ ok: true });
  });

  // GET /api/auth/me
  app.get(
    "/api/auth/me",
    { preHandler: [requireAuth] },
    async (request, reply) => {
      return reply.send({
        user: toAuthUserDTO(request.currentUser!),
        freeMode: config.freeMode,
      });
    }
  );

  // PATCH /api/auth/profile
  app.patch(
    "/api/auth/profile",
    { preHandler: [requireAuth] },
    async (request, reply) => {
      const parsed = updateProfileSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.status(400).send({
          error: "VALIDATION_ERROR",
          message: "Invalid profile data",
          details: parsed.error.flatten().fieldErrors,
        });
      }

      const data = parsed.data;
      const updatePayload: Record<string, unknown> = {};

      if (data.firstName !== undefined) updatePayload.firstName = data.firstName;
      if (data.lastName !== undefined) updatePayload.lastName = data.lastName;
      if (data.phoneCountryCode !== undefined)
        updatePayload.phoneCountryCode = data.phoneCountryCode;
      if (data.phoneNumber !== undefined)
        updatePayload.phoneNumber = data.phoneNumber;
      if (data.avatarUrl !== undefined) updatePayload.avatarUrl = data.avatarUrl;
      if (data.birthDate !== undefined) {
        updatePayload.birthDate =
          data.birthDate && !Number.isNaN(Date.parse(data.birthDate))
            ? new Date(data.birthDate)
            : null;
      }
      if (data.preferredLang !== undefined) {
        updatePayload.preferredLang = data.preferredLang as Language;
      }
      if (data.preferredTheme !== undefined) {
        updatePayload.preferredTheme = themeKeyToPrisma(data.preferredTheme);
      }
      if (data.preferredMode !== undefined) {
        updatePayload.preferredMode =
          data.preferredMode === "light" ? ColorMode.LIGHT : ColorMode.DARK;
      }

      const updated = await prisma.user.update({
        where: { id: request.currentUser!.id },
        data: updatePayload,
        include: { wallet: true },
      });

      return reply.send({ user: toAuthUserDTO(updated) });
    }
  );

  // PATCH /api/auth/password — Revokes all older JWT sessions via tokenVersion++
  app.patch(
    "/api/auth/password",
    { preHandler: [requireAuth] },
    async (request, reply) => {
      const parsed = changePasswordSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.status(400).send({
          error: "VALIDATION_ERROR",
          message: "Invalid password payload",
          details: parsed.error.flatten().fieldErrors,
        });
      }

      const user = request.currentUser!;
      const valid = await verifyPassword(
        parsed.data.currentPassword,
        user.passwordHash
      );
      if (!valid) {
        return reply.status(400).send({
          error: "INVALID_PASSWORD",
          message: "Current password is incorrect",
        });
      }

      const newHash = await hashPassword(parsed.data.newPassword);
      const updated = await prisma.user.update({
        where: { id: user.id },
        data: {
          passwordHash: newHash,
          tokenVersion: { increment: 1 },
        },
      });

      const freshToken = app.jwt.sign(
        { sub: updated.id, role: updated.role, tv: updated.tokenVersion },
        { expiresIn: "14d" }
      );
      setAuthCookie(reply, freshToken);

      return reply.send({ ok: true, token: freshToken });
    }
  );
}
