import type { FastifyInstance } from "fastify";
import { CategoryVerificationStatus, Language, QuestionStatus } from "@prisma/client";
import { prisma } from "../lib/prisma.js";
import { config } from "../config.js";

export async function catalogRoutes(app: FastifyInstance): Promise<void> {
  // GET /api/catalog/categories?lang=AR|EN&source=OFFICIAL|COMMUNITY
  // Strictly returns ONLY active & Admin-VERIFIED categories (no unmoderated content!)
  app.get("/api/catalog/categories", async (request, reply) => {
    const query = request.query as { lang?: string; source?: string };
    const langFilter =
      query.lang === "EN"
        ? Language.EN
        : query.lang === "AR"
          ? Language.AR
          : undefined;
    const communityFilter =
      query.source === "OFFICIAL"
        ? false
        : query.source === "COMMUNITY"
          ? true
          : undefined;

    const mainCategories = await prisma.mainCategory.findMany({
      where: { isActive: true },
      orderBy: { sortOrder: "asc" },
      include: {
        subCategories: {
          where: {
            isActive: true,
            verificationStatus: CategoryVerificationStatus.VERIFIED,
            ...(communityFilter !== undefined
              ? { isCommunity: communityFilter }
              : {}),
          },
          orderBy: [{ isCommunity: "asc" }, { sortOrder: "asc" }],
          include: {
            creator: {
              select: { firstName: true, lastName: true },
            },
            _count: {
              select: {
                questions: {
                  where: {
                    status: QuestionStatus.APPROVED,
                    ...(langFilter ? { language: langFilter } : {}),
                  },
                },
              },
            },
          },
        },
      },
    });

    const formatted = mainCategories.map((main) => ({
      id: main.id,
      slug: main.slug,
      nameAr: main.nameAr,
      nameEn: main.nameEn,
      icon: main.icon,
      subCategories: main.subCategories.map((sub) => ({
        id: sub.id,
        slug: sub.slug,
        nameAr: sub.nameAr,
        nameEn: sub.nameEn,
        descriptionAr: sub.descriptionAr,
        descriptionEn: sub.descriptionEn,
        imageUrl: sub.imageUrl,
        isPremium: sub.isPremium,
        isCommunity: sub.isCommunity,
        sourceType: sub.isCommunity ? ("COMMUNITY" as const) : ("OFFICIAL" as const),
        verificationStatus: sub.verificationStatus,
        creatorName: sub.creator
          ? `${sub.creator.firstName} ${sub.creator.lastName}`
          : null,
        questionCount: sub._count.questions,
      })),
    }));

    return reply.send({ categories: formatted });
  });

  // GET /api/catalog/packages
  app.get("/api/catalog/packages", async (_request, reply) => {
    const packages = await prisma.package.findMany({
      where: { isActive: true },
      orderBy: { sortOrder: "asc" },
    });

    return reply.send({
      freeMode: config.freeMode,
      packages,
    });
  });
}
