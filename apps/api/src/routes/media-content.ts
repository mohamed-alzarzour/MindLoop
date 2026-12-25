import crypto from "crypto";
import fs from "fs/promises";
import path from "path";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import {
  CategoryVerificationStatus,
  Language,
  MediaType,
  QuestionSource,
  QuestionStatus,
} from "@prisma/client";
import { safeHttpUrlSchema, safeImageRefSchema } from "@mindloop/shared";
import { prisma } from "../lib/prisma.js";
import { config } from "../config.js";
import {
  requireAuth,
  requirePermission,
  writeAuditLog,
} from "../middleware/auth.js";

const USER_IMAGE_MIME_MAP: Record<string, string> = {
  "image/png": ".png",
  "image/jpeg": ".jpg",
  "image/webp": ".webp",
  "image/gif": ".gif",
};

const ALLOWED_MIME_MAP: Record<string, { ext: string; mediaType: MediaType }> = {
  "image/png": { ext: ".png", mediaType: MediaType.IMAGE },
  "image/jpeg": { ext: ".jpg", mediaType: MediaType.IMAGE },
  "image/webp": { ext: ".webp", mediaType: MediaType.IMAGE },
  "image/gif": { ext: ".gif", mediaType: MediaType.IMAGE },
  "audio/mpeg": { ext: ".mp3", mediaType: MediaType.AUDIO },
  "audio/mp3": { ext: ".mp3", mediaType: MediaType.AUDIO },
  "audio/wav": { ext: ".wav", mediaType: MediaType.AUDIO },
  "audio/ogg": { ext: ".ogg", mediaType: MediaType.AUDIO },
  "audio/mp4": { ext: ".m4a", mediaType: MediaType.AUDIO },
  "video/mp4": { ext: ".mp4", mediaType: MediaType.VIDEO },
  "video/webm": { ext: ".webm", mediaType: MediaType.VIDEO },
};

/**
 * Verifies real magic bytes for raster images so spoofed MIME headers (e.g. HTML/SVG disguised as PNG) are rejected.
 */
function hasValidImageMagicBytes(buf: Buffer, ext: string): boolean {
  if (buf.length < 12) return false;
  if (ext === ".png") {
    return (
      buf[0] === 0x89 &&
      buf[1] === 0x50 &&
      buf[2] === 0x4e &&
      buf[3] === 0x47
    );
  }
  if (ext === ".jpg") {
    return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  }
  if (ext === ".gif") {
    const hdr = buf.subarray(0, 6).toString("ascii");
    return hdr === "GIF87a" || hdr === "GIF89a";
  }
  if (ext === ".webp") {
    return (
      buf.subarray(0, 4).toString("ascii") === "RIFF" &&
      buf.subarray(8, 12).toString("ascii") === "WEBP"
    );
  }
  return false;
}

const manualQuestionSchema = z.object({
  subCategoryId: z.string().uuid(),
  language: z.enum(["AR", "EN"]).default("AR"),
  pointsTier: z.union([
    z.literal(100),
    z.literal(200),
    z.literal(400),
    z.literal(600),
    z.literal(800),
  ]),
  questionText: z.string().trim().min(4).max(600),
  questionMediaType: z.enum(["NONE", "IMAGE", "AUDIO", "VIDEO"]).default("NONE"),
  questionMediaUrl: safeImageRefSchema.nullable().optional(),
  answerText: z.string().trim().min(1).max(300),
  answerExplanation: z.string().trim().max(600).nullable().optional(),
  answerMediaType: z.enum(["NONE", "IMAGE", "AUDIO", "VIDEO"]).default("NONE"),
  answerMediaUrl: safeImageRefSchema.nullable().optional(),
  choices: z
    .array(z.string().trim().min(1).max(200))
    .refine((c) => c.length === 0 || c.length === 4, "Provide either 0 or 4 choices")
    .default([]),
  correctChoiceIndex: z.number().int().min(0).max(3).nullable().optional(),
  acceptedAnswers: z.array(z.string().trim().min(1).max(200)).default([]),
  hint: z.string().trim().max(250).nullable().optional(),
  sourceUrl: safeHttpUrlSchema.nullable().optional(),
  autoApprove: z.boolean().default(true),
});

const bulkImportSchema = z.object({
  subCategoryId: z.string().uuid(),
  language: z.enum(["AR", "EN"]).default("AR"),
  autoApprove: z.boolean().default(false),
  questions: z
    .array(
      z.object({
        pointsTier: z.union([
          z.literal(100),
          z.literal(200),
          z.literal(400),
          z.literal(600),
          z.literal(800),
        ]),
        questionText: z.string().trim().min(4).max(600),
        answerText: z.string().trim().min(1).max(300),
        answerExplanation: z.string().trim().max(600).optional(),
        choices: z.array(z.string().trim()).optional(),
        correctChoiceIndex: z.number().int().min(0).max(3).optional(),
        acceptedAnswers: z.array(z.string().trim()).optional(),
        hint: z.string().trim().max(250).optional(),
        sourceUrl: safeHttpUrlSchema.optional().or(z.literal("")),
      })
    )
    .min(1)
    .max(200),
});

const createSubCategorySchema = z.object({
  mainCategoryId: z.string().uuid(),
  nameAr: z.string().trim().min(2).max(80),
  nameEn: z.string().trim().min(2).max(80),
  descriptionAr: z.string().trim().max(300).optional(),
  descriptionEn: z.string().trim().max(300).optional(),
  imageUrl: safeImageRefSchema.nullable().optional(),
});

const updateSubCategorySchema = z.object({
  nameAr: z.string().trim().min(2).max(80).optional(),
  nameEn: z.string().trim().min(2).max(80).optional(),
  descriptionAr: z.string().trim().max(300).nullable().optional(),
  descriptionEn: z.string().trim().max(300).nullable().optional(),
  imageUrl: safeImageRefSchema.nullable().optional(),
  isActive: z.boolean().optional(),
});

function hashQ(lang: string, subId: string, text: string): string {
  return crypto
    .createHash("sha256")
    .update(`${lang}:${subId}:${text.trim().toLowerCase()}`)
    .digest("hex");
}

export async function mediaAndContentRoutes(app: FastifyInstance): Promise<void> {
  // POST /api/media/upload-image — Logged-in user uploads their own Avatar (magic-byte validated!)
  app.post(
    "/api/media/upload-image",
    { preHandler: [requireAuth] },
    async (request, reply) => {
      const file = await request.file({ limits: { fileSize: 5 * 1024 * 1024 } });
      if (!file) {
        return reply.status(400).send({
          error: "NO_FILE",
          message: "No image uploaded",
        });
      }

      const ext = USER_IMAGE_MIME_MAP[file.mimetype];
      if (!ext) {
        return reply.status(400).send({
          error: "UNSUPPORTED_IMAGE",
          message: "Only PNG, JPG, WebP, or GIF images are allowed",
        });
      }

      const buffer = await file.toBuffer();
      if (buffer.length > 5 * 1024 * 1024) {
        return reply.status(400).send({
          error: "FILE_TOO_LARGE",
          message: "Maximum image size is 5 MB",
        });
      }

      if (!hasValidImageMagicBytes(buffer, ext)) {
        return reply.status(400).send({
          error: "INVALID_IMAGE_SIGNATURE",
          message: "File contents do not match a valid PNG, JPG, WebP, or GIF image",
        });
      }

      const filename = `user-${Date.now()}-${crypto.randomBytes(6).toString("hex")}${ext}`;
      const uploadsDir = path.resolve(process.cwd(), "uploads");
      await fs.mkdir(uploadsDir, { recursive: true });
      await fs.writeFile(path.join(uploadsDir, filename), buffer);

      return reply.status(201).send({
        url: `/uploads/${filename}`,
        filename,
        size: buffer.length,
      });
    }
  );

  // POST /api/admin/media/upload — Admin uploads image, audio (songs/intros), or video clips
  app.post(
    "/api/admin/media/upload",
    { preHandler: [requirePermission("question:edit")] },
    async (request, reply) => {
      const file = await request.file();
      if (!file) {
        return reply.status(400).send({
          error: "NO_FILE",
          message: "No file uploaded",
        });
      }

      const spec = ALLOWED_MIME_MAP[file.mimetype];
      if (!spec) {
        return reply.status(400).send({
          error: "UNSUPPORTED_MEDIA",
          message: `Unsupported file type: ${file.mimetype}. Supported: PNG, JPG, WebP, GIF, MP3, WAV, OGG, M4A, MP4, WebM.`,
        });
      }

      const buffer = await file.toBuffer();
      if (
        spec.mediaType === MediaType.IMAGE &&
        !hasValidImageMagicBytes(buffer, spec.ext)
      ) {
        return reply.status(400).send({
          error: "INVALID_IMAGE_SIGNATURE",
          message: "Uploaded file bytes do not match image format",
        });
      }

      const filename = `${Date.now()}-${crypto.randomBytes(6).toString("hex")}${spec.ext}`;
      const uploadsDir = path.resolve(process.cwd(), "uploads");
      await fs.mkdir(uploadsDir, { recursive: true });
      await fs.writeFile(path.join(uploadsDir, filename), buffer);

      const url = `${config.mediaBaseUrl}/${filename}`;

      await writeAuditLog({
        actorId: request.currentUser!.id,
        action: "MEDIA_UPLOADED",
        entityType: "Media",
        entityId: filename,
        metadata: {
          mimetype: file.mimetype,
          mediaType: spec.mediaType,
          bytes: buffer.length,
        },
      });

      return reply.status(201).send({
        url,
        filename,
        mediaType: spec.mediaType,
        size: buffer.length,
      });
    }
  );

  // GET /api/admin/categories — List ALL main & sub categories (including inactive & community)
  app.get(
    "/api/admin/categories",
    { preHandler: [requirePermission("question:read_admin")] },
    async (_request, reply) => {
      const mainCategories = await prisma.mainCategory.findMany({
        orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
        include: {
          subCategories: {
            orderBy: [{ sortOrder: "asc" }, { createdAt: "desc" }],
            include: {
              _count: { select: { questions: true } },
            },
          },
        },
      });
      return reply.send({ categories: mainCategories });
    }
  );

  // POST /api/admin/categories/sub — Create a new official SubCategory
  app.post(
    "/api/admin/categories/sub",
    { preHandler: [requirePermission("category:manage")] },
    async (request, reply) => {
      const parsed = createSubCategorySchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.status(400).send({
          error: "VALIDATION_ERROR",
          message: "Invalid sub-category data",
          details: parsed.error.flatten().fieldErrors,
        });
      }

      const data = parsed.data;
      const mainCat = await prisma.mainCategory.findUnique({
        where: { id: data.mainCategoryId },
      });
      if (!mainCat) {
        return reply.status(404).send({
          error: "MAIN_CATEGORY_NOT_FOUND",
          message: "Main category not found",
        });
      }

      const slug = `${data.nameEn
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "")}-${Date.now().toString(36)}`;

      const created = await prisma.subCategory.create({
        data: {
          mainCategoryId: data.mainCategoryId,
          slug,
          nameAr: data.nameAr,
          nameEn: data.nameEn,
          descriptionAr: data.descriptionAr || null,
          descriptionEn: data.descriptionEn || null,
          imageUrl: data.imageUrl || null,
          isCommunity: false,
          verificationStatus: CategoryVerificationStatus.VERIFIED,
          verifiedById: request.currentUser!.id,
          verifiedAt: new Date(),
        },
      });

      await writeAuditLog({
        actorId: request.currentUser!.id,
        action: "SUBCATEGORY_CREATED",
        entityType: "SubCategory",
        entityId: created.id,
        metadata: { nameAr: created.nameAr, nameEn: created.nameEn },
      });

      return reply.status(201).send({ subCategory: created });
    }
  );

  // POST /api/admin/categories/main — Create a new Main Category
  app.post(
    "/api/admin/categories/main",
    { preHandler: [requirePermission("category:manage")] },
    async (request, reply) => {
      const mainSchema = z.object({
        nameAr: z.string().trim().min(2).max(80),
        nameEn: z.string().trim().min(2).max(80),
        icon: z.string().trim().max(40).optional(),
      });
      const parsed = mainSchema.safeParse(request.body || {});
      if (!parsed.success) {
        return reply.status(400).send({
          error: "VALIDATION_ERROR",
          message: "nameAr and nameEn are required",
          details: parsed.error.flatten().fieldErrors,
        });
      }
      const body = parsed.data;
      const slug = `${body.nameEn
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "")}-${Date.now().toString(36)}`;

      const created = await prisma.mainCategory.create({
        data: {
          slug,
          nameAr: body.nameAr,
          nameEn: body.nameEn,
          icon: body.icon || "Sparkles",
        },
      });

      await writeAuditLog({
        actorId: request.currentUser!.id,
        action: "MAIN_CATEGORY_CREATED",
        entityType: "MainCategory",
        entityId: created.id,
        metadata: { nameAr: created.nameAr, nameEn: created.nameEn },
      });

      return reply.status(201).send({ mainCategory: created });
    }
  );

  // PATCH /api/admin/categories/sub/:id — Edit SubCategory details, cover image, or active status
  app.patch(
    "/api/admin/categories/sub/:id",
    { preHandler: [requirePermission("category:manage")] },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const parsed = updateSubCategorySchema.safeParse(request.body || {});
      if (!parsed.success) {
        return reply.status(400).send({
          error: "VALIDATION_ERROR",
          message: "Invalid sub-category update data",
          details: parsed.error.flatten().fieldErrors,
        });
      }

      const existing = await prisma.subCategory.findUnique({ where: { id } });
      if (!existing) {
        return reply.status(404).send({
          error: "CATEGORY_NOT_FOUND",
          message: "Sub-category not found",
        });
      }

      const body = parsed.data;
      const updated = await prisma.subCategory.update({
        where: { id },
        data: {
          ...(body.nameAr !== undefined ? { nameAr: body.nameAr } : {}),
          ...(body.nameEn !== undefined ? { nameEn: body.nameEn } : {}),
          ...(body.descriptionAr !== undefined
            ? { descriptionAr: body.descriptionAr }
            : {}),
          ...(body.descriptionEn !== undefined
            ? { descriptionEn: body.descriptionEn }
            : {}),
          ...(body.imageUrl !== undefined ? { imageUrl: body.imageUrl } : {}),
          ...(body.isActive !== undefined ? { isActive: body.isActive } : {}),
        },
      });

      await writeAuditLog({
        actorId: request.currentUser!.id,
        action: "SUBCATEGORY_UPDATED",
        entityType: "SubCategory",
        entityId: id,
        metadata: {
          nameAr: updated.nameAr,
          isActive: updated.isActive,
          imageChanged: body.imageUrl !== undefined,
        },
      });

      return reply.send({ subCategory: updated });
    }
  );

  // DELETE /api/admin/categories/sub/:id — Delete a SubCategory
  app.delete(
    "/api/admin/categories/sub/:id",
    { preHandler: [requirePermission("category:manage")] },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const existing = await prisma.subCategory.findUnique({ where: { id } });
      if (!existing) {
        return reply.status(404).send({
          error: "CATEGORY_NOT_FOUND",
          message: "Sub-category not found",
        });
      }
      await prisma.subCategory.delete({ where: { id } });
      await writeAuditLog({
        actorId: request.currentUser!.id,
        action: "SUBCATEGORY_DELETED",
        entityType: "SubCategory",
        entityId: id,
        metadata: { nameAr: existing.nameAr, nameEn: existing.nameEn },
      });
      return reply.send({ ok: true });
    }
  );

  // PATCH /api/admin/questions/:id — Full question editor
  app.patch(
    "/api/admin/questions/:id",
    { preHandler: [requirePermission("question:approve")] },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const updateSchema = manualQuestionSchema.partial().extend({
        status: z
          .enum([
            "DRAFT",
            "AI_VERIFIED",
            "PENDING_REVIEW",
            "APPROVED",
            "FLAGGED",
            "REJECTED",
          ])
          .optional(),
      });

      const parsed = updateSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.status(400).send({
          error: "VALIDATION_ERROR",
          message: "Invalid question update payload",
          details: parsed.error.flatten().fieldErrors,
        });
      }

      const d = parsed.data;
      const existing = await prisma.question.findUnique({ where: { id } });
      if (!existing) {
        return reply.status(404).send({
          error: "QUESTION_NOT_FOUND",
          message: "Question not found",
        });
      }

      const nextLang = (d.language ?? existing.language) as Language;
      const nextSub = d.subCategoryId ?? existing.subCategoryId;
      const nextText = d.questionText ?? existing.questionText;
      const nextHash = hashQ(nextLang, nextSub, nextText);

      const dup = await prisma.question.findFirst({
        where: { contentHash: nextHash, id: { not: id } },
      });
      if (dup) {
        return reply.status(409).send({
          error: "DUPLICATE_QUESTION",
          message: "Another question with the exact same text already exists in this category",
        });
      }

      const updated = await prisma.question.update({
        where: { id },
        data: {
          ...(d.subCategoryId !== undefined ? { subCategoryId: d.subCategoryId } : {}),
          ...(d.language !== undefined ? { language: d.language as Language } : {}),
          ...(d.pointsTier !== undefined ? { pointsTier: d.pointsTier } : {}),
          ...(d.questionText !== undefined ? { questionText: d.questionText } : {}),
          ...(d.questionMediaType !== undefined
            ? { questionMediaType: d.questionMediaType as MediaType }
            : {}),
          ...(d.questionMediaUrl !== undefined
            ? { questionMediaUrl: d.questionMediaUrl }
            : {}),
          ...(d.answerText !== undefined ? { answerText: d.answerText } : {}),
          ...(d.answerExplanation !== undefined
            ? { answerExplanation: d.answerExplanation }
            : {}),
          ...(d.answerMediaType !== undefined
            ? { answerMediaType: d.answerMediaType as MediaType }
            : {}),
          ...(d.answerMediaUrl !== undefined
            ? { answerMediaUrl: d.answerMediaUrl }
            : {}),
          ...(d.choices !== undefined ? { choices: d.choices } : {}),
          ...(d.correctChoiceIndex !== undefined
            ? { correctChoiceIndex: d.correctChoiceIndex }
            : {}),
          ...(d.acceptedAnswers !== undefined
            ? { acceptedAnswers: d.acceptedAnswers }
            : {}),
          ...(d.hint !== undefined ? { hint: d.hint } : {}),
          ...(d.sourceUrl !== undefined ? { sourceUrl: d.sourceUrl } : {}),
          ...(d.status !== undefined
            ? {
                status: d.status as QuestionStatus,
                ...(d.status === "APPROVED"
                  ? { verifiedById: request.currentUser!.id, verifiedAt: new Date() }
                  : {}),
              }
            : {}),
          contentHash: nextHash,
        },
        include: {
          subCategory: {
            select: { id: true, nameAr: true, nameEn: true, isCommunity: true },
          },
        },
      });

      await writeAuditLog({
        actorId: request.currentUser!.id,
        action: "QUESTION_EDITED",
        entityType: "Question",
        entityId: id,
        metadata: {
          status: updated.status,
          pointsTier: updated.pointsTier,
          questionText: updated.questionText.slice(0, 100),
        },
      });

      return reply.send({ question: updated });
    }
  );

  // DELETE /api/admin/questions/:id — Permanently delete a question
  app.delete(
    "/api/admin/questions/:id",
    { preHandler: [requirePermission("question:approve")] },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const existing = await prisma.question.findUnique({ where: { id } });
      if (!existing) {
        return reply.status(404).send({
          error: "QUESTION_NOT_FOUND",
          message: "Question not found",
        });
      }
      await prisma.question.delete({ where: { id } });
      await writeAuditLog({
        actorId: request.currentUser!.id,
        action: "QUESTION_DELETED",
        entityType: "Question",
        entityId: id,
        metadata: { questionText: existing.questionText.slice(0, 100) },
      });
      return reply.send({ ok: true });
    }
  );

  // POST /api/admin/questions — Create a single rich-media question manually
  app.post(
    "/api/admin/questions",
    { preHandler: [requirePermission("question:create")] },
    async (request, reply) => {
      const parsed = manualQuestionSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.status(400).send({
          error: "VALIDATION_ERROR",
          message: "Invalid question payload",
          details: parsed.error.flatten().fieldErrors,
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

      const contentHash = hashQ(
        data.language,
        data.subCategoryId,
        data.questionText
      );
      const dup = await prisma.question.findFirst({ where: { contentHash } });
      if (dup) {
        return reply.status(409).send({
          error: "DUPLICATE_QUESTION",
          message: "This question already exists in this category",
        });
      }

      const status = data.autoApprove
        ? QuestionStatus.APPROVED
        : QuestionStatus.PENDING_REVIEW;

      const created = await prisma.question.create({
        data: {
          subCategoryId: data.subCategoryId,
          language: data.language as Language,
          pointsTier: data.pointsTier,
          questionText: data.questionText,
          questionMediaType: data.questionMediaType as MediaType,
          questionMediaUrl: data.questionMediaUrl || null,
          answerText: data.answerText,
          answerExplanation: data.answerExplanation || null,
          answerMediaType: data.answerMediaType as MediaType,
          answerMediaUrl: data.answerMediaUrl || null,
          choices: data.choices,
          correctChoiceIndex:
            data.choices.length === 4 ? (data.correctChoiceIndex ?? 0) : null,
          acceptedAnswers:
            data.acceptedAnswers.length > 0
              ? data.acceptedAnswers
              : [data.answerText],
          hint: data.hint || null,
          sourceUrl: data.sourceUrl || null,
          source: QuestionSource.MANUAL,
          status,
          contentHash,
          createdById: request.currentUser!.id,
          ...(data.autoApprove
            ? {
                verifiedById: request.currentUser!.id,
                verifiedAt: new Date(),
              }
            : {}),
        },
      });

      await writeAuditLog({
        actorId: request.currentUser!.id,
        action: "QUESTION_CREATED",
        entityType: "Question",
        entityId: created.id,
        metadata: {
          subCategoryId: created.subCategoryId,
          pointsTier: created.pointsTier,
          questionText: created.questionText.slice(0, 100),
        },
      });

      return reply.status(201).send({ question: created });
    }
  );

  // POST /api/admin/questions/import — Bulk JSON/CSV question import with deduplication
  app.post(
    "/api/admin/questions/import",
    { preHandler: [requirePermission("question:create")] },
    async (request, reply) => {
      const parsed = bulkImportSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.status(400).send({
          error: "VALIDATION_ERROR",
          message: "Invalid bulk import payload",
          details: parsed.error.flatten().fieldErrors,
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

      const status = data.autoApprove
        ? QuestionStatus.APPROVED
        : QuestionStatus.PENDING_REVIEW;

      let importedCount = 0;
      let skippedDuplicates = 0;

      for (const item of data.questions) {
        const contentHash = hashQ(
          data.language,
          data.subCategoryId,
          item.questionText
        );
        const exists = await prisma.question.findFirst({ where: { contentHash } });
        if (exists) {
          skippedDuplicates++;
          continue;
        }

        const choices = (item.choices || []).filter(Boolean).slice(0, 4);
        await prisma.question.create({
          data: {
            subCategoryId: data.subCategoryId,
            language: data.language as Language,
            pointsTier: item.pointsTier,
            questionText: item.questionText,
            questionMediaType: MediaType.NONE,
            answerText: item.answerText,
            answerExplanation: item.answerExplanation || null,
            answerMediaType: MediaType.NONE,
            choices: choices.length === 4 ? choices : [],
            correctChoiceIndex:
              choices.length === 4 ? (item.correctChoiceIndex ?? 0) : null,
            acceptedAnswers:
              item.acceptedAnswers && item.acceptedAnswers.length > 0
                ? item.acceptedAnswers
                : [item.answerText],
            hint: item.hint || null,
            sourceUrl: item.sourceUrl || null,
            source: QuestionSource.IMPORT,
            status,
            contentHash,
            createdById: request.currentUser!.id,
            ...(data.autoApprove
              ? {
                  verifiedById: request.currentUser!.id,
                  verifiedAt: new Date(),
                }
              : {}),
          },
        });
        importedCount++;
      }

      await writeAuditLog({
        actorId: request.currentUser!.id,
        action: "QUESTIONS_BULK_IMPORTED",
        entityType: "SubCategory",
        entityId: data.subCategoryId,
        metadata: { importedCount, skippedDuplicates, language: data.language },
      });

      return reply.status(201).send({ importedCount, skippedDuplicates });
    }
  );
}
