import type { FastifyInstance } from "fastify";
import {
  CreditTxType,
  QuestionStatus,
  ReportStatus,
  UserRole,
} from "@prisma/client";
import {
  adminUpdateUserSchema,
  createStaffSchema,
  transferCreditsSchema,
  type UserRoleKey,
} from "@mindloop/shared";
import { prisma } from "../lib/prisma.js";
import {
  SETTING_GEMINI_API_KEY,
  SETTING_GEMINI_MODEL,
  getGeminiRuntimeConfig,
  maskSecret,
} from "../services/gemini.js";
import { hashPassword, toAuthUserDTO } from "../lib/auth.js";
import {
  requireAuth,
  requirePermission,
  writeAuditLog,
} from "../middleware/auth.js";

export async function adminRoutes(app: FastifyInstance): Promise<void> {
  // GET /api/admin/overview
  app.get(
    "/api/admin/overview",
    { preHandler: [requirePermission("question:read_admin")] },
    async (_request, reply) => {
      const [
        totalUsers,
        approvedQuestions,
        pendingQuestions,
        openReports,
        totalGames,
        activePackages,
      ] = await Promise.all([
        prisma.user.count(),
        prisma.question.count({ where: { status: QuestionStatus.APPROVED } }),
        prisma.question.count({
          where: {
            status: {
              in: [
                QuestionStatus.DRAFT,
                QuestionStatus.AI_VERIFIED,
                QuestionStatus.PENDING_REVIEW,
              ],
            },
          },
        }),
        prisma.questionReport.count({
          where: { status: { in: [ReportStatus.OPEN, ReportStatus.IN_REVIEW] } },
        }),
        prisma.gameSession.count(),
        prisma.package.count({ where: { isActive: true } }),
      ]);

      return reply.send({
        stats: {
          totalUsers,
          approvedQuestions,
          pendingQuestions,
          openReports,
          totalGames,
          activePackages,
        },
      });
    }
  );

  // ============================================================
  // FULL USER DIRECTORY & PROFILE INSPECTOR (ADMIN + SUPER_ADMIN)
  // ============================================================

  app.get(
    "/api/admin/users",
    { preHandler: [requirePermission("users:read")] },
    async (request, reply) => {
      const query = request.query as {
        q?: string;
        role?: string;
        isActive?: string;
        emailVerified?: string;
      };

      const search = query.q?.trim();
      const roleFilter =
        query.role === "PLAYER" ||
        query.role === "ADMIN" ||
        query.role === "SUPER_ADMIN"
          ? (query.role as UserRole)
          : undefined;

      const users = await prisma.user.findMany({
        where: {
          ...(roleFilter ? { role: roleFilter } : {}),
          ...(query.isActive === "true"
            ? { isActive: true }
            : query.isActive === "false"
              ? { isActive: false }
              : {}),
          ...(query.emailVerified === "true"
            ? { emailVerified: true }
            : query.emailVerified === "false"
              ? { emailVerified: false }
              : {}),
          ...(search
            ? {
                OR: [
                  { firstName: { contains: search, mode: "insensitive" } },
                  { lastName: { contains: search, mode: "insensitive" } },
                  { email: { contains: search, mode: "insensitive" } },
                  { phoneNumber: { contains: search, mode: "insensitive" } },
                ],
              }
            : {}),
        },
        include: {
          wallet: true,
          _count: {
            select: {
              hostedGames: true,
              participations: true,
              createdCategories: true,
              filedReports: true,
            },
          },
        },
        orderBy: [{ createdAt: "desc" }],
        take: 200,
      });

      return reply.send({
        users: users.map((u) => ({
          ...toAuthUserDTO(u),
          isActive: u.isActive,
          stats: {
            hostedGames: u._count.hostedGames,
            participations: u._count.participations,
            communityCategories: u._count.createdCategories,
            filedReports: u._count.filedReports,
          },
        })),
      });
    }
  );

  app.get(
    "/api/admin/users/:id",
    { preHandler: [requirePermission("users:read")] },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const u = await prisma.user.findUnique({
        where: { id },
        include: {
          wallet: true,
          creditTransactions: {
            orderBy: { createdAt: "desc" },
            take: 20,
            include: {
              performedBy: {
                select: { firstName: true, lastName: true, email: true },
              },
            },
          },
          hostedGames: {
            orderBy: { createdAt: "desc" },
            take: 15,
            select: {
              id: true,
              name: true,
              mode: true,
              status: true,
              createdAt: true,
            },
          },
          createdCategories: {
            where: { isCommunity: true },
            orderBy: { createdAt: "desc" },
            select: {
              id: true,
              nameAr: true,
              nameEn: true,
              verificationStatus: true,
              rewardGranted: true,
              createdAt: true,
            },
          },
          _count: {
            select: {
              hostedGames: true,
              participations: true,
              createdCategories: true,
              filedReports: true,
            },
          },
        },
      });

      if (!u) {
        return reply.status(404).send({
          error: "USER_NOT_FOUND",
          message: "User not found",
        });
      }

      return reply.send({
        user: {
          ...toAuthUserDTO(u),
          isActive: u.isActive,
          stats: {
            hostedGames: u._count.hostedGames,
            participations: u._count.participations,
            communityCategories: u._count.createdCategories,
            filedReports: u._count.filedReports,
          },
          creditTransactions: u.creditTransactions,
          hostedGames: u.hostedGames,
          communityCategories: u.createdCategories,
        },
      });
    }
  );

  // PATCH /api/admin/users/:id — Manage profile verification, active status, & (SUPER_ADMIN only) ADMIN role
  app.patch(
    "/api/admin/users/:id",
    { preHandler: [requirePermission("users:manage")] },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const parsed = adminUpdateUserSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.status(400).send({
          error: "VALIDATION_ERROR",
          message: "Invalid user update data",
          details: parsed.error.flatten().fieldErrors,
        });
      }

      const actor = request.currentUser!;
      const actorRole = actor.role as UserRoleKey;
      const target = await prisma.user.findUnique({
        where: { id },
        include: { wallet: true },
      });
      if (!target) {
        return reply.status(404).send({
          error: "USER_NOT_FOUND",
          message: "User not found",
        });
      }

      // Hierarchy protection:
      // 1. Nobody can edit SUPER_ADMIN except themselves (and never deactivate self).
      // 2. ADMIN can ONLY manage PLAYER accounts (cannot edit/suspend other ADMINs).
      // 3. ONLY SUPER_ADMIN can promote/demote role between PLAYER and ADMIN.
      if (target.role === UserRole.SUPER_ADMIN && actor.id !== target.id) {
        return reply.status(403).send({
          error: "FORBIDDEN",
          message: "Cannot modify SUPER_ADMIN account",
        });
      }
      if (actorRole !== "SUPER_ADMIN" && target.role !== UserRole.PLAYER) {
        return reply.status(403).send({
          error: "FORBIDDEN",
          message: "Only SUPER_ADMIN can modify Admin accounts",
        });
      }
      if (parsed.data.role !== undefined && actorRole !== "SUPER_ADMIN") {
        return reply.status(403).send({
          error: "FORBIDDEN",
          message: "Only SUPER_ADMIN can change Admin roles",
        });
      }
      if (parsed.data.isActive === false && target.id === actor.id) {
        return reply.status(400).send({
          error: "CANNOT_SELF_SUSPEND",
          message: "You cannot deactivate your own account",
        });
      }

      const d = parsed.data;
      const shouldRevokeSessions =
        (d.isActive === false && target.isActive) ||
        (d.role !== undefined && d.role !== target.role);

      const updated = await prisma.user.update({
        where: { id },
        data: {
          ...(d.firstName !== undefined ? { firstName: d.firstName } : {}),
          ...(d.lastName !== undefined ? { lastName: d.lastName } : {}),
          ...(d.phoneCountryCode !== undefined
            ? { phoneCountryCode: d.phoneCountryCode }
            : {}),
          ...(d.phoneNumber !== undefined ? { phoneNumber: d.phoneNumber } : {}),
          ...(d.emailVerified !== undefined
            ? { emailVerified: d.emailVerified }
            : {}),
          ...(d.phoneVerified !== undefined
            ? { phoneVerified: d.phoneVerified }
            : {}),
          ...(d.isActive !== undefined ? { isActive: d.isActive } : {}),
          ...(d.role !== undefined ? { role: d.role as UserRole } : {}),
          ...(shouldRevokeSessions ? { tokenVersion: { increment: 1 } } : {}),
        },
        include: { wallet: true },
      });

      await writeAuditLog({
        actorId: actor.id,
        action:
          d.role !== undefined && d.role !== target.role
            ? "ADMIN_ROLE_CHANGED"
            : d.isActive !== undefined && d.isActive !== target.isActive
              ? "USER_STATUS_CHANGED"
              : "USER_PROFILE_UPDATED",
        entityType: "User",
        entityId: target.id,
        metadata: {
          targetEmail: target.email,
          before: {
            role: target.role,
            isActive: target.isActive,
            emailVerified: target.emailVerified,
            phoneVerified: target.phoneVerified,
          },
          after: {
            role: updated.role,
            isActive: updated.isActive,
            emailVerified: updated.emailVerified,
            phoneVerified: updated.phoneVerified,
          },
        },
      });

      return reply.send({
        user: { ...toAuthUserDTO(updated), isActive: updated.isActive },
      });
    }
  );

  // ============================================================
  // ADMIN STAFF MANAGEMENT (STRICTLY SUPER_ADMIN ONLY!)
  // ============================================================

  app.get(
    "/api/admin/staff",
    { preHandler: [requirePermission("staff:list")] },
    async (_request, reply) => {
      const staff = await prisma.user.findMany({
        where: {
          role: { in: [UserRole.ADMIN, UserRole.SUPER_ADMIN] },
        },
        include: { wallet: true },
        orderBy: [{ role: "desc" }, { createdAt: "desc" }],
      });

      return reply.send({
        staff: staff.map((u) => ({
          ...toAuthUserDTO(u),
          isActive: u.isActive,
          createdById: u.createdById,
        })),
      });
    }
  );

  // POST /api/admin/staff — STRICTLY SUPER_ADMIN ONLY creates ADMIN accounts (no SUPPORT role)
  app.post(
    "/api/admin/staff",
    { preHandler: [requireAuth] },
    async (request, reply) => {
      const actor = request.currentUser!;
      if (actor.role !== UserRole.SUPER_ADMIN) {
        return reply.status(403).send({
          error: "FORBIDDEN",
          message: "Only SUPER_ADMIN can create Admin accounts",
        });
      }

      const parsed = createStaffSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.status(400).send({
          error: "VALIDATION_ERROR",
          message: "Invalid admin account payload (role must be ADMIN)",
          details: parsed.error.flatten().fieldErrors,
        });
      }

      const existing = await prisma.user.findUnique({
        where: { email: parsed.data.email },
      });
      if (existing) {
        return reply.status(409).send({
          error: "EMAIL_EXISTS",
          message: "An account with this email already exists",
        });
      }

      const passwordHash = await hashPassword(parsed.data.password);
      const created = await prisma.user.create({
        data: {
          email: parsed.data.email,
          emailVerified: true,
          passwordHash,
          firstName: parsed.data.firstName,
          lastName: parsed.data.lastName,
          role: UserRole.ADMIN,
          createdById: actor.id,
          wallet: { create: { gameCredits: 50 } },
        },
        include: { wallet: true },
      });

      await writeAuditLog({
        actorId: actor.id,
        action: "ADMIN_CREATED",
        entityType: "User",
        entityId: created.id,
        metadata: { email: created.email, role: created.role },
      });

      return reply.status(201).send({
        staff: { ...toAuthUserDTO(created), isActive: created.isActive },
      });
    }
  );

  // POST /api/admin/credits/transfer — Admin/SuperAdmin credit adjustment (logged to AuditLog)
  app.post(
    "/api/admin/credits/transfer",
    { preHandler: [requirePermission("wallet:transfer_credits")] },
    async (request, reply) => {
      const parsed = transferCreditsSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.status(400).send({
          error: "VALIDATION_ERROR",
          message: "Invalid credit transfer data (delta must be between -500 and +500)",
          details: parsed.error.flatten().fieldErrors,
        });
      }

      const { targetUserId, delta, reason } = parsed.data;
      const actor = request.currentUser!;

      if (targetUserId === actor.id && actor.role !== UserRole.SUPER_ADMIN) {
        return reply.status(403).send({
          error: "FORBIDDEN",
          message: "Admins cannot transfer credits to their own account",
        });
      }

      const targetUser = await prisma.user.findUnique({
        where: { id: targetUserId },
        include: { wallet: true },
      });

      if (!targetUser) {
        return reply.status(404).send({
          error: "USER_NOT_FOUND",
          message: "Target user not found",
        });
      }

      const currentBalance = targetUser.wallet?.gameCredits ?? 0;
      const newBalance = Math.max(0, currentBalance + delta);

      const txRecord = await prisma.$transaction(async (tx) => {
        await tx.userWallet.upsert({
          where: { userId: targetUserId },
          update: { gameCredits: newBalance },
          create: { userId: targetUserId, gameCredits: newBalance },
        });

        return tx.creditTransaction.create({
          data: {
            userId: targetUserId,
            type: CreditTxType.SUPPORT_TRANSFER,
            delta,
            balanceAfter: newBalance,
            reason,
            performedById: actor.id,
          },
        });
      });

      await writeAuditLog({
        actorId: actor.id,
        action: "CREDITS_TRANSFERRED",
        entityType: "UserWallet",
        entityId: targetUserId,
        metadata: {
          targetEmail: targetUser.email,
          delta,
          balanceBefore: currentBalance,
          balanceAfter: newBalance,
          reason,
        },
      });

      return reply.send({
        transaction: txRecord,
        balanceAfter: newBalance,
      });
    }
  );

  // GET /api/admin/settings — Admin & Super Admin view masked Gemini settings
  app.get(
    "/api/admin/settings",
    { preHandler: [requirePermission("settings:manage")] },
    async (_request, reply) => {
      const runtime = await getGeminiRuntimeConfig();
      return reply.send({
        settings: {
          geminiConfigured: runtime.apiKey.length > 10,
          geminiApiKeyMasked: maskSecret(runtime.apiKey),
          geminiModel: runtime.model,
          source: runtime.source,
        },
      });
    }
  );

  // PATCH /api/admin/settings — Save Gemini API Key & Model in DB
  app.patch(
    "/api/admin/settings",
    { preHandler: [requirePermission("settings:manage")] },
    async (request, reply) => {
      const body = (request.body || {}) as {
        geminiApiKey?: string;
        geminiModel?: string;
        clearApiKey?: boolean;
      };

      const actor = request.currentUser!;

      if (body.clearApiKey) {
        await prisma.systemSetting.deleteMany({
          where: { key: SETTING_GEMINI_API_KEY },
        });
      } else if (
        typeof body.geminiApiKey === "string" &&
        body.geminiApiKey.trim().length > 0
      ) {
        await prisma.systemSetting.upsert({
          where: { key: SETTING_GEMINI_API_KEY },
          update: {
            value: body.geminiApiKey.trim(),
            isSecret: true,
            updatedById: actor.id,
          },
          create: {
            key: SETTING_GEMINI_API_KEY,
            value: body.geminiApiKey.trim(),
            isSecret: true,
            updatedById: actor.id,
          },
        });
      }

      if (
        typeof body.geminiModel === "string" &&
        body.geminiModel.trim().length > 0
      ) {
        await prisma.systemSetting.upsert({
          where: { key: SETTING_GEMINI_MODEL },
          update: {
            value: body.geminiModel.trim(),
            isSecret: false,
            updatedById: actor.id,
          },
          create: {
            key: SETTING_GEMINI_MODEL,
            value: body.geminiModel.trim(),
            isSecret: false,
            updatedById: actor.id,
          },
        });
      }

      await writeAuditLog({
        actorId: actor.id,
        action: "SYSTEM_SETTINGS_UPDATED",
        entityType: "SystemSetting",
        entityId: SETTING_GEMINI_API_KEY,
        metadata: {
          updatedKey: Boolean(body.geminiApiKey || body.clearApiKey),
          clearedKey: Boolean(body.clearApiKey),
          geminiModel: body.geminiModel || undefined,
        },
      });

      const runtime = await getGeminiRuntimeConfig();
      return reply.send({
        settings: {
          geminiConfigured: runtime.apiKey.length > 10,
          geminiApiKeyMasked: maskSecret(runtime.apiKey),
          geminiModel: runtime.model,
          source: runtime.source,
        },
      });
    }
  );

  // GET /api/admin/audit-logs — STRICTLY SUPER_ADMIN ONLY! Full Accountability Timeline
  app.get(
    "/api/admin/audit-logs",
    { preHandler: [requirePermission("audit:read")] },
    async (request, reply) => {
      const query = request.query as {
        actorId?: string;
        action?: string;
        entityType?: string;
        q?: string;
        limit?: string;
      };
      const limit = Math.min(200, Math.max(10, Number(query.limit) || 100));
      const search = query.q?.trim();

      const logs = await prisma.auditLog.findMany({
        where: {
          ...(query.actorId ? { actorId: query.actorId } : {}),
          ...(query.action ? { action: query.action } : {}),
          ...(query.entityType ? { entityType: query.entityType } : {}),
          ...(search
            ? {
                OR: [
                  { action: { contains: search, mode: "insensitive" } },
                  { entityType: { contains: search, mode: "insensitive" } },
                  { entityId: { contains: search, mode: "insensitive" } },
                  {
                    actor: {
                      OR: [
                        { firstName: { contains: search, mode: "insensitive" } },
                        { lastName: { contains: search, mode: "insensitive" } },
                        { email: { contains: search, mode: "insensitive" } },
                      ],
                    },
                  },
                ],
              }
            : {}),
        },
        take: limit,
        orderBy: { createdAt: "desc" },
        include: {
          actor: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
              email: true,
              role: true,
            },
          },
        },
      });
      return reply.send({ logs });
    }
  );
}
