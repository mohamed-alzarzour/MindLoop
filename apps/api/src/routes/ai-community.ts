import crypto from "crypto";
import type { FastifyInstance } from "fastify";
import {
  CategoryVerificationStatus,
  CreditTxType,
  Language,
  MediaType,
  QuestionSource,
  QuestionStatus,
  ReportStatus,
} from "@prisma/client";
import { z } from "zod";
import {
  aiGenerateQuestionsSchema,
  createCommunityCategorySchema,
  createQuestionReportSchema,
  resolveReportSchema,
  safeImageRefSchema,
  submitCommunityQuestionsSchema,
} from "@mindloop/shared";
import { prisma } from "../lib/prisma.js";
import { config } from "../config.js";
import {
  requireAuth,
  requirePermission,
  requireVerifiedEmail,
  writeAuditLog,
} from "../middleware/auth.js";
import {
  factCheckQuestionWithGemini,
  generateTriviaQuestionsWithGemini,
  getGeminiRuntimeConfig,
  isGeminiConfigured,
} from "../services/gemini.js";

function computeContentHash(lang: string, subId: string, text: string): string {
  return crypto
    .createHash("sha256")
    .update(`${lang}:${subId}:${text.trim().toLowerCase()}`)
    .digest("hex");
}

function slugify(input: string): string {
  const base = input
    .toLowerCase()
    .replace(/[^a-z0-9\u0600-\u06ff]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
  return `${base || "cat"}-${Date.now().toString(36)}`;
}

export async function aiAndCommunityRoutes(app: FastifyInstance): Promise<void> {
  // ============================================================
  // GEMINI AI STATUS, GENERATOR & FACT-CHECKER (ADMIN / SUPPORT)
  // ============================================================

  app.get(
    "/api/admin/ai/status",
    { preHandler: [requirePermission("question:read_admin")] },
    async (_request, reply) => {
      const runtime = await getGeminiRuntimeConfig();
      return reply.send({
        configured: runtime.apiKey.length > 10,
        model: runtime.model,
        source: runtime.source,
      });
    }
  );

  // POST /api/admin/ai/generate — Generate source-grounded question drafts via Gemini
  app.post(
    "/api/admin/ai/generate",
    { preHandler: [requirePermission("question:ai_generate")] },
    async (request, reply) => {
      const parsed = aiGenerateQuestionsSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.status(400).send({
          error: "VALIDATION_ERROR",
          message: "Invalid AI generation request",
          details: parsed.error.flatten().fieldErrors,
        });
      }

      if (!(await isGeminiConfigured())) {
        return reply.status(503).send({
          error: "AI_NOT_CONFIGURED",
          message:
            "Gemini API key is not configured yet — add it inside Admin Settings.",
        });
      }

      const data = parsed.data;
      const subCat = await prisma.subCategory.findUnique({
        where: { id: data.subCategoryId },
      });
      if (!subCat) {
        return reply.status(404).send({
          error: "CATEGORY_NOT_FOUND",
          message: "Sub-category not found",
        });
      }

      const existingSamples = await prisma.question.findMany({
        where: { subCategoryId: subCat.id, language: data.language as Language },
        select: { questionText: true },
        take: 15,
        orderBy: { createdAt: "desc" },
      });

      try {
        const drafts = await generateTriviaQuestionsWithGemini({
          categoryNameAr: subCat.nameAr,
          categoryNameEn: subCat.nameEn,
          language: data.language,
          pointsTier: data.pointsTier,
          count: data.count,
          topicFocus: data.topicFocus,
          existingQuestionSamples: existingSamples.map((q) => q.questionText),
          useWebSearch: data.useWebSearch,
        });

        const created = [];
        let skippedDuplicates = 0;

        for (const draft of drafts) {
          if (!draft.questionText || !draft.answerText) continue;
          const contentHash = computeContentHash(
            data.language,
            subCat.id,
            draft.questionText
          );
          const dup = await prisma.question.findFirst({ where: { contentHash } });
          if (dup) {
            skippedDuplicates++;
            continue;
          }

          const saved = await prisma.question.create({
            data: {
              subCategoryId: subCat.id,
              language: data.language as Language,
              pointsTier: data.pointsTier,
              questionText: draft.questionText,
              questionMediaType: MediaType.NONE,
              answerText: draft.answerText,
              answerExplanation: draft.answerExplanation || null,
              answerMediaType: MediaType.NONE,
              choices: draft.choices,
              correctChoiceIndex: draft.correctChoiceIndex,
              acceptedAnswers: draft.acceptedAnswers,
              hint: draft.hint || null,
              sourceUrl: draft.sourceUrl,
              sourceNote: draft.sourceNote,
              source: QuestionSource.AI_GROUNDED,
              status: QuestionStatus.PENDING_REVIEW,
              contentHash,
              createdById: request.currentUser!.id,
            },
          });
          created.push(saved);
        }

        await writeAuditLog({
          actorId: request.currentUser!.id,
          action: "AI_QUESTIONS_GENERATED",
          entityType: "SubCategory",
          entityId: subCat.id,
          metadata: {
            requested: data.count,
            created: created.length,
            skippedDuplicates,
            language: data.language,
            pointsTier: data.pointsTier,
          },
        });

        return reply.status(201).send({
          questions: created,
          skippedDuplicates,
        });
      } catch (err) {
        return reply.status(502).send({
          error: "AI_GENERATION_FAILED",
          message: err instanceof Error ? err.message : "Gemini call failed",
        });
      }
    }
  );

  // POST /api/admin/ai/verify-question/:id — Fact-check a question via Gemini + Web Search
  app.post(
    "/api/admin/ai/verify-question/:id",
    { preHandler: [requirePermission("question:edit")] },
    async (request, reply) => {
      if (!(await isGeminiConfigured())) {
        return reply.status(503).send({
          error: "AI_NOT_CONFIGURED",
          message: "Gemini API key is not configured — add it inside Admin Settings.",
        });
      }

      const { id } = request.params as { id: string };
      const question = await prisma.question.findUnique({ where: { id } });
      if (!question) {
        return reply.status(404).send({
          error: "QUESTION_NOT_FOUND",
          message: "Question not found",
        });
      }

      try {
        const result = await factCheckQuestionWithGemini({
          questionText: question.questionText,
          answerText: question.answerText,
          choices: question.choices,
          language: question.language,
        });

        const nextStatus =
          result.verdict === "ACCURATE" && result.confidence >= 0.8
            ? QuestionStatus.AI_VERIFIED
            : QuestionStatus.FLAGGED;

        const updated = await prisma.question.update({
          where: { id: question.id },
          data: {
            factCheckScore: result.confidence,
            factCheckNotes: `[${result.verdict}] ${result.notes}${
              result.suggestedAnswer
                ? ` | Suggested: ${result.suggestedAnswer}`
                : ""
            }`,
            sourceUrl: question.sourceUrl || result.sourceUrls[0] || null,
            status:
              question.status === QuestionStatus.APPROVED
                ? question.status
                : nextStatus,
          },
        });

        return reply.send({ question: updated, factCheck: result });
      } catch (err) {
        return reply.status(502).send({
          error: "AI_VERIFY_FAILED",
          message: err instanceof Error ? err.message : "Fact-check failed",
        });
      }
    }
  );

  // ============================================================
  // ADMIN QUESTION REVIEW QUEUE
  // ============================================================

  app.get(
    "/api/admin/questions",
    { preHandler: [requirePermission("question:read_admin")] },
    async (request, reply) => {
      const query = request.query as {
        status?: QuestionStatus;
        subCategoryId?: string;
        language?: Language;
        pointsTier?: string;
        q?: string;
      };

      const tierNum = query.pointsTier ? Number(query.pointsTier) : undefined;
      const search = query.q?.trim();

      const questions = await prisma.question.findMany({
        where: {
          ...(query.status ? { status: query.status } : {}),
          ...(query.subCategoryId ? { subCategoryId: query.subCategoryId } : {}),
          ...(query.language ? { language: query.language } : {}),
          ...(tierNum && !Number.isNaN(tierNum) ? { pointsTier: tierNum } : {}),
          ...(search
            ? {
                OR: [
                  { questionText: { contains: search, mode: "insensitive" } },
                  { answerText: { contains: search, mode: "insensitive" } },
                ],
              }
            : {}),
        },
        include: {
          subCategory: {
            select: { id: true, nameAr: true, nameEn: true, isCommunity: true },
          },
        },
        orderBy: { createdAt: "desc" },
        take: 250,
      });

      return reply.send({ questions });
    }
  );

  app.patch(
    "/api/admin/questions/:id/review",
    { preHandler: [requirePermission("question:approve")] },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const reviewSchema = z.object({
        status: z.enum(["APPROVED", "REJECTED", "PENDING_REVIEW"]).optional(),
        questionText: z.string().trim().min(4).max(600).optional(),
        answerText: z.string().trim().min(1).max(300).optional(),
        answerExplanation: z.string().trim().max(600).nullable().optional(),
        hint: z.string().trim().max(250).nullable().optional(),
        sourceUrl: z.string().trim().max(500).nullable().optional(),
      });
      const parsed = reviewSchema.safeParse(request.body || {});
      if (!parsed.success) {
        return reply.status(400).send({
          error: "VALIDATION_ERROR",
          message: "Invalid review payload",
          details: parsed.error.flatten().fieldErrors,
        });
      }

      const existing = await prisma.question.findUnique({ where: { id } });
      if (!existing) {
        return reply.status(404).send({
          error: "QUESTION_NOT_FOUND",
          message: "Question not found",
        });
      }

      const body = parsed.data;
      const nextText = body.questionText ?? existing.questionText;

      const updated = await prisma.question.update({
        where: { id },
        data: {
          ...(body.status ? { status: body.status as QuestionStatus } : {}),
          ...(body.questionText ? { questionText: body.questionText } : {}),
          ...(body.answerText ? { answerText: body.answerText } : {}),
          ...(body.answerExplanation !== undefined
            ? { answerExplanation: body.answerExplanation }
            : {}),
          ...(body.hint !== undefined ? { hint: body.hint } : {}),
          ...(body.sourceUrl !== undefined ? { sourceUrl: body.sourceUrl } : {}),
          contentHash: computeContentHash(
            existing.language,
            existing.subCategoryId,
            nextText
          ),
          ...(body.status === "APPROVED"
            ? {
                verifiedById: request.currentUser!.id,
                verifiedAt: new Date(),
              }
            : {}),
        },
      });

      await writeAuditLog({
        actorId: request.currentUser!.id,
        action: "QUESTION_REVIEWED",
        entityType: "Question",
        entityId: id,
        metadata: {
          beforeStatus: existing.status,
          afterStatus: updated.status,
          questionText: updated.questionText.slice(0, 100),
        },
      });

      return reply.send({ question: updated });
    }
  );

  // ============================================================
  // COMMUNITY CATEGORIES & USER QUESTIONS (STRICT ADMIN MODERATION!)
  // ============================================================

  // POST /api/community/categories — Verified players propose a 12-question category.
  // STRICT SAFETY: Users CANNOT choose cover images (Admin sets cover) and ALL submissions stay PENDING until Admin approves!
  app.post(
    "/api/community/categories",
    { preHandler: [requireAuth, requireVerifiedEmail] },
    async (request, reply) => {
      const parsed = createCommunityCategorySchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.status(400).send({
          error: "VALIDATION_ERROR",
          message:
            "Community category requires at least 12 valid questions (10 board + 2 backups)",
          details: parsed.error.flatten().fieldErrors,
        });
      }

      const data = parsed.data;
      const actor = request.currentUser!;

      const mainCat = await prisma.mainCategory.findUnique({
        where: { id: data.mainCategoryId },
      });
      if (!mainCat) {
        return reply.status(404).send({
          error: "MAIN_CATEGORY_NOT_FOUND",
          message: "Main category not found",
        });
      }

      const created = await prisma.$transaction(async (tx) => {
        const subCat = await tx.subCategory.create({
          data: {
            mainCategoryId: mainCat.id,
            slug: slugify(data.nameEn || data.nameAr),
            nameAr: data.nameAr,
            nameEn: data.nameEn || data.nameAr,
            descriptionAr: data.descriptionAr || null,
            descriptionEn: data.descriptionEn || data.descriptionAr || null,
            imageUrl: null, // Strictly assigned by Admin after moderation!
            isActive: false, // Hidden until Admin reviews & approves!
            isCommunity: true,
            creatorUserId: actor.id,
            verificationStatus: CategoryVerificationStatus.PENDING_VERIFICATION,
            rewardCredits: 1,
            rewardGranted: false,
          },
        });

        await tx.question.createMany({
          data: data.questions.map((q) => ({
            subCategoryId: subCat.id,
            language: data.language as Language,
            pointsTier: q.pointsTier,
            questionText: q.questionText,
            questionMediaType: MediaType.NONE,
            answerText: q.answerText,
            answerExplanation: q.answerExplanation || null,
            answerMediaType: MediaType.NONE,
            choices: q.choices || [],
            correctChoiceIndex:
              q.choices && q.choices.length === 4
                ? (q.correctChoiceIndex ?? 0)
                : null,
            acceptedAnswers: [q.answerText],
            hint: q.hint || null,
            sourceUrl: q.sourceUrl || null,
            source: QuestionSource.COMMUNITY,
            status: QuestionStatus.PENDING_REVIEW,
            contentHash: computeContentHash(
              data.language,
              subCat.id,
              q.questionText
            ),
            createdById: actor.id,
          })),
        });

        return tx.subCategory.findUniqueOrThrow({
          where: { id: subCat.id },
          include: { _count: { select: { questions: true } } },
        });
      });

      return reply.status(201).send({ category: created });
    }
  );

  // POST /api/community/questions — Verified players propose 1-12 new questions to an EXISTING verified category!
  app.post(
    "/api/community/questions",
    { preHandler: [requireAuth, requireVerifiedEmail] },
    async (request, reply) => {
      const parsed = submitCommunityQuestionsSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.status(400).send({
          error: "VALIDATION_ERROR",
          message: "Please provide between 1 and 12 valid questions",
          details: parsed.error.flatten().fieldErrors,
        });
      }

      const data = parsed.data;
      const actor = request.currentUser!;
      const subCat = await prisma.subCategory.findFirst({
        where: {
          id: data.subCategoryId,
          isActive: true,
          verificationStatus: CategoryVerificationStatus.VERIFIED,
        },
      });
      if (!subCat) {
        return reply.status(404).send({
          error: "CATEGORY_NOT_FOUND",
          message: "Target category not found or not available",
        });
      }

      const created = [];
      let skippedDuplicates = 0;

      for (const q of data.questions) {
        const contentHash = computeContentHash(
          data.language,
          subCat.id,
          q.questionText
        );
        const dup = await prisma.question.findFirst({ where: { contentHash } });
        if (dup) {
          skippedDuplicates++;
          continue;
        }
        const saved = await prisma.question.create({
          data: {
            subCategoryId: subCat.id,
            language: data.language as Language,
            pointsTier: q.pointsTier,
            questionText: q.questionText,
            questionMediaType: MediaType.NONE,
            answerText: q.answerText,
            answerExplanation: q.answerExplanation || null,
            answerMediaType: MediaType.NONE,
            choices: q.choices || [],
            correctChoiceIndex:
              q.choices && q.choices.length === 4
                ? (q.correctChoiceIndex ?? 0)
                : null,
            acceptedAnswers: [q.answerText],
            hint: q.hint || null,
            sourceUrl: q.sourceUrl || null,
            source: QuestionSource.COMMUNITY,
            status: QuestionStatus.PENDING_REVIEW, // STRICTLY pending Admin review!
            contentHash,
            createdById: actor.id,
          },
        });
        created.push(saved);
      }

      return reply.status(201).send({
        questions: created,
        skippedDuplicates,
      });
    }
  );

  // GET /api/community/my-questions — Track player's questions submitted to existing categories
  app.get(
    "/api/community/my-questions",
    { preHandler: [requireAuth] },
    async (request, reply) => {
      const questions = await prisma.question.findMany({
        where: {
          createdById: request.currentUser!.id,
          source: QuestionSource.COMMUNITY,
        },
        include: {
          subCategory: {
            select: { id: true, nameAr: true, nameEn: true, isCommunity: true },
          },
        },
        orderBy: { createdAt: "desc" },
        take: 100,
      });
      return reply.send({ questions });
    }
  );

  // GET /api/community/my-categories — Track player's own community categories & earned rewards
  app.get(
    "/api/community/my-categories",
    { preHandler: [requireAuth] },
    async (request, reply) => {
      const categories = await prisma.subCategory.findMany({
        where: { creatorUserId: request.currentUser!.id, isCommunity: true },
        include: {
          mainCategory: { select: { nameAr: true, nameEn: true } },
          _count: { select: { questions: true } },
        },
        orderBy: { createdAt: "desc" },
      });
      return reply.send({ categories });
    }
  );

  // GET /api/admin/community/categories — Admin reviews user-created categories + pending user questions
  app.get(
    "/api/admin/community/categories",
    { preHandler: [requirePermission("question:read_admin")] },
    async (_request, reply) => {
      const [categories, pendingCommunityQuestions] = await Promise.all([
        prisma.subCategory.findMany({
          where: { isCommunity: true },
          include: {
            mainCategory: { select: { nameAr: true, nameEn: true } },
            creator: {
              select: { id: true, firstName: true, lastName: true, email: true },
            },
            questions: {
              select: {
                id: true,
                pointsTier: true,
                questionText: true,
                answerText: true,
                status: true,
                factCheckScore: true,
                factCheckNotes: true,
              },
            },
          },
          orderBy: { createdAt: "desc" },
        }),
        prisma.question.findMany({
          where: {
            source: QuestionSource.COMMUNITY,
            status: QuestionStatus.PENDING_REVIEW,
            subCategory: { verificationStatus: CategoryVerificationStatus.VERIFIED },
          },
          include: {
            subCategory: {
              select: { id: true, nameAr: true, nameEn: true, isCommunity: true },
            },
            createdBy: {
              select: { id: true, firstName: true, lastName: true, email: true },
            },
          },
          orderBy: { createdAt: "desc" },
          take: 100,
        }),
      ]);
      return reply.send({ categories, pendingCommunityQuestions });
    }
  );

  // POST /api/admin/community/categories/:id/verify — Admin assigns cover image, verifies & awards creator!
  app.post(
    "/api/admin/community/categories/:id/verify",
    { preHandler: [requirePermission("question:approve")] },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const verifySchema = z.object({
        decision: z.enum(["VERIFIED", "REJECTED", "SUSPENDED"]),
        grantReward: z.boolean().optional(),
        imageUrl: safeImageRefSchema.nullable().optional(),
      });
      const parsed = verifySchema.safeParse(request.body || {});
      if (!parsed.success) {
        return reply.status(400).send({
          error: "VALIDATION_ERROR",
          message: "Invalid verification decision",
          details: parsed.error.flatten().fieldErrors,
        });
      }
      const body = parsed.data;

      const subCat = await prisma.subCategory.findUnique({
        where: { id },
        include: { creator: { include: { wallet: true } } },
      });
      if (!subCat || !subCat.isCommunity) {
        return reply.status(404).send({
          error: "COMMUNITY_CATEGORY_NOT_FOUND",
          message: "Community category not found",
        });
      }

      const actor = request.currentUser!;
      const shouldGrantReward =
        body.decision === "VERIFIED" &&
        (body.grantReward ?? true) &&
        !subCat.rewardGranted &&
        Boolean(subCat.creatorUserId);

      const result = await prisma.$transaction(async (tx) => {
        const updatedCat = await tx.subCategory.update({
          where: { id: subCat.id },
          data: {
            verificationStatus: body.decision as CategoryVerificationStatus,
            isActive: body.decision === "VERIFIED",
            ...(body.imageUrl !== undefined ? { imageUrl: body.imageUrl } : {}),
            verifiedById: actor.id,
            verifiedAt: new Date(),
            ...(shouldGrantReward ? { rewardGranted: true } : {}),
          },
        });

        if (body.decision === "VERIFIED") {
          // Approve non-rejected questions inside this community category
          await tx.question.updateMany({
            where: {
              subCategoryId: subCat.id,
              status: { not: QuestionStatus.REJECTED },
            },
            data: {
              status: QuestionStatus.APPROVED,
              verifiedById: actor.id,
              verifiedAt: new Date(),
            },
          });
        } else {
          await tx.question.updateMany({
            where: { subCategoryId: subCat.id },
            data: { status: QuestionStatus.REJECTED },
          });
        }

        let rewardedCredits = 0;
        if (shouldGrantReward && subCat.creatorUserId) {
          const currentCredits = subCat.creator?.wallet?.gameCredits ?? 0;
          const nextCredits = currentCredits + subCat.rewardCredits;
          await tx.userWallet.upsert({
            where: { userId: subCat.creatorUserId },
            update: { gameCredits: nextCredits },
            create: { userId: subCat.creatorUserId, gameCredits: nextCredits },
          });
          await tx.creditTransaction.create({
            data: {
              userId: subCat.creatorUserId,
              type: CreditTxType.COMMUNITY_REWARD,
              delta: subCat.rewardCredits,
              balanceAfter: nextCredits,
              reason: `Verified community category reward: ${subCat.nameAr}`,
              referenceId: subCat.id,
              performedById: actor.id,
            },
          });
          rewardedCredits = subCat.rewardCredits;
        }

        return { updatedCat, rewardedCredits };
      });

      await writeAuditLog({
        actorId: actor.id,
        action: "COMMUNITY_CATEGORY_REVIEWED",
        entityType: "SubCategory",
        entityId: subCat.id,
        metadata: {
          nameAr: subCat.nameAr,
          decision: body.decision,
          imageUrl: body.imageUrl,
          rewardedCredits: result.rewardedCredits,
        },
      });

      return reply.send(result);
    }
  );

  // ============================================================
  // QUESTION REPORTS & PLAYER CREDIT REFUND PROTECTION
  // ============================================================

  // POST /api/reports — Player reports wrong question & suggests correct answer
  app.post(
    "/api/reports",
    { preHandler: [requireAuth] },
    async (request, reply) => {
      const parsed = createQuestionReportSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.status(400).send({
          error: "VALIDATION_ERROR",
          message: "Invalid report payload",
          details: parsed.error.flatten().fieldErrors,
        });
      }

      const data = parsed.data;
      const question = await prisma.question.findUnique({
        where: { id: data.questionId },
        include: { subCategory: true },
      });
      if (!question) {
        return reply.status(404).send({
          error: "QUESTION_NOT_FOUND",
          message: "Question not found",
        });
      }

      // Prevent duplicate open reports from the same player for the same question
      const dupReport = await prisma.questionReport.findFirst({
        where: {
          questionId: question.id,
          reportedById: request.currentUser!.id,
          status: { in: [ReportStatus.OPEN, ReportStatus.IN_REVIEW] },
        },
      });
      if (dupReport) {
        return reply.status(409).send({
          error: "ALREADY_REPORTED",
          message: "You already have an open report for this question",
        });
      }

      const report = await prisma.$transaction(async (tx) => {
        const created = await tx.questionReport.create({
          data: {
            questionId: question.id,
            reportedById: request.currentUser!.id,
            gameSessionId: data.gameSessionId || null,
            reason: data.reason,
            details: data.details || null,
            suggestedAnswer: data.suggestedAnswer || null,
            status: ReportStatus.OPEN,
          },
        });

        if (question.subCategory.isCommunity) {
          await tx.subCategory.update({
            where: { id: question.subCategoryId },
            data: { errorReportCount: { increment: 1 } },
          });
        }

        return created;
      });

      return reply.status(201).send({ report });
    }
  );

  // GET /api/admin/reports — Support/Admin view open reports
  app.get(
    "/api/admin/reports",
    { preHandler: [requirePermission("report:view")] },
    async (request, reply) => {
      const query = request.query as { status?: ReportStatus };
      const reports = await prisma.questionReport.findMany({
        where: query.status ? { status: query.status } : undefined,
        include: {
          question: {
            include: {
              subCategory: {
                select: {
                  id: true,
                  nameAr: true,
                  nameEn: true,
                  isCommunity: true,
                  verificationStatus: true,
                  errorReportCount: true,
                },
              },
            },
          },
          reportedBy: {
            select: { id: true, firstName: true, lastName: true, email: true },
          },
        },
        orderBy: { createdAt: "desc" },
        take: 100,
      });

      return reply.send({ reports });
    }
  );

  // POST /api/admin/reports/:id/resolve — Fix answer + optional game credit refund to player!
  app.post(
    "/api/admin/reports/:id/resolve",
    { preHandler: [requirePermission("report:resolve")] },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const parsed = resolveReportSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.status(400).send({
          error: "VALIDATION_ERROR",
          message: "Invalid report resolution payload",
          details: parsed.error.flatten().fieldErrors,
        });
      }

      const data = parsed.data;
      const report = await prisma.questionReport.findUnique({
        where: { id },
        include: {
          question: {
            include: { subCategory: true },
          },
          reportedBy: { include: { wallet: true } },
        },
      });
      if (!report) {
        return reply.status(404).send({
          error: "REPORT_NOT_FOUND",
          message: "Report not found",
        });
      }

      const actor = request.currentUser!;
      const shouldRefund =
        data.decision === "RESOLVED" &&
        data.issueRefund &&
        !report.refundIssued &&
        Boolean(report.reportedById);

      const updated = await prisma.$transaction(async (tx) => {
        if (data.updatedAnswerText || data.updatedQuestionText) {
          const nextQText =
            data.updatedQuestionText ?? report.question.questionText;
          await tx.question.update({
            where: { id: report.questionId },
            data: {
              ...(data.updatedAnswerText
                ? { answerText: data.updatedAnswerText }
                : {}),
              ...(data.updatedQuestionText
                ? { questionText: data.updatedQuestionText }
                : {}),
              contentHash: computeContentHash(
                report.question.language,
                report.question.subCategoryId,
                nextQText
              ),
              verifiedById: actor.id,
              verifiedAt: new Date(),
            },
          });
        }

        // If dismissed, roll back the community errorReportCount increment!
        if (
          data.decision === "DISMISSED" &&
          report.status === ReportStatus.OPEN &&
          report.question.subCategory.isCommunity &&
          report.question.subCategory.errorReportCount > 0
        ) {
          await tx.subCategory.update({
            where: { id: report.question.subCategoryId },
            data: { errorReportCount: { decrement: 1 } },
          });
        }

        if (shouldRefund && report.reportedById) {
          const before = report.reportedBy?.wallet?.gameCredits ?? 0;
          const after = before + data.refundCredits;
          await tx.userWallet.upsert({
            where: { userId: report.reportedById },
            update: { gameCredits: after },
            create: { userId: report.reportedById, gameCredits: after },
          });
          await tx.creditTransaction.create({
            data: {
              userId: report.reportedById,
              type: CreditTxType.REFUND,
              delta: data.refundCredits,
              balanceAfter: after,
              reason: `Refund for flawed community questions (Report ${report.id})`,
              referenceId: report.id,
              performedById: actor.id,
            },
          });
        }

        return tx.questionReport.update({
          where: { id: report.id },
          data: {
            status: data.decision as ReportStatus,
            resolutionNote: data.resolutionNote,
            resolvedById: actor.id,
            resolvedAt: new Date(),
            ...(shouldRefund
              ? { refundIssued: true, refundedCredits: data.refundCredits }
              : {}),
          },
        });
      });

      await writeAuditLog({
        actorId: actor.id,
        action: "QUESTION_REPORT_RESOLVED",
        entityType: "QuestionReport",
        entityId: report.id,
        metadata: {
          decision: data.decision,
          refundIssued: shouldRefund,
          refundCredits: shouldRefund ? data.refundCredits : 0,
        },
      });

      return reply.send({ report: updated, refundIssued: shouldRefund });
    }
  );
}
