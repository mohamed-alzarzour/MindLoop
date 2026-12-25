import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import {
  awardQuestion,
  endGameEarly,
  revealAnswer,
  selectTile,
  type GameBoardState,
} from "@mindloop/game-engine";
import { buildApp } from "./app.js";
import { prisma } from "./lib/prisma.js";

describe("MindLoop Game Session API — 800 Tier, Backups, Persistence & 5-Play Auto-Verify", () => {
  let app: FastifyInstance;
  const createdGameIds: string[] = [];
  const createdSubCatIds: string[] = [];

  beforeAll(async () => {
    process.env.NODE_ENV = "test";
    app = await buildApp();
    await app.ready();
  });

  afterAll(async () => {
    if (createdGameIds.length > 0) {
      await prisma.gameSession.deleteMany({
        where: { id: { in: createdGameIds } },
      });
    }
    if (createdSubCatIds.length > 0) {
      await prisma.subCategory.deleteMany({
        where: { id: { in: createdSubCatIds } },
      });
    }
    await app.close();
    await prisma.$disconnect();
  });

  it("creates a 100..800 game with 2 backups, persists live moves, and lists in My Games", async () => {
    const login = await app.inject({
      method: "POST",
      url: "/api/auth/login",
      payload: { email: "player@mindloop.app", password: "MindLoop@2026" },
    });
    const token = login.json().token;

    const catsRes = await app.inject({
      method: "GET",
      url: "/api/catalog/categories?lang=AR",
    });
    const allSubs = catsRes
      .json()
      .categories.flatMap((c: { subCategories: Array<{ id: string; questionCount: number }> }) => c.subCategories)
      .filter((s: { questionCount: number }) => s.questionCount >= 12);

    expect(allSubs.length).toBeGreaterThanOrEqual(2);

    const createRes = await app.inject({
      method: "POST",
      url: "/api/games",
      headers: { Authorization: `Bearer ${token}` },
      payload: {
        name: "سهرة الخميس",
        settings: {
          mode: "SHARED_SCREEN",
          language: "AR",
          categoriesPerTeam: 1,
          categoryPickRule: "ANY_CATEGORY",
          pointTiers: [100, 200, 400, 600, 800],
          questionsPerTierPerCategory: 2,
          backupQuestionsPerCategory: 2,
          timerEnabled: true,
          timerSeconds: 45,
          lifelinesPerTeam: 3,
        },
        teams: [
          {
            name: "الصقور",
            color: "#F97316",
            players: ["فهد", "خالد"],
            selectedCategoryIds: [allSubs[0].id],
            lifelines: ["THE_PIT", "SWAP_QUESTION", "DOUBLE_POINTS"],
          },
          {
            name: "النجوم",
            color: "#10B981",
            players: ["سعد", "ناصر"],
            selectedCategoryIds: [allSubs[1].id],
            lifelines: ["SHIELD", "MULTIPLE_CHOICE", "HINT"],
          },
        ],
      },
    });

    expect(createRes.statusCode).toBe(201);
    const game = createRes.json().game;
    createdGameIds.push(game.id);

    const board = game.boardState as GameBoardState;
    // 10 tiles (5 tiers * 2 sides) + 2 backup questions per category!
    expect(board.categories[0].tiles.length).toBe(10);
    expect(board.categories[0].backupQuestions.length).toBe(2);

    // Play an 800-point tile and persist state
    const tile800 = board.categories[0].tiles.find((t) => t.points === 800)!;
    let nextState = selectTile(board, tile800.tileId);
    nextState = revealAnswer(nextState);
    nextState = awardQuestion(nextState, board.teams[0].id);

    const saveRes = await app.inject({
      method: "PATCH",
      url: `/api/games/${game.id}/state`,
      headers: { Authorization: `Bearer ${token}` },
      payload: { boardState: nextState, status: "PAUSED" },
    });
    expect(saveRes.statusCode).toBe(200);
    expect(saveRes.json().game.status).toBe("PAUSED");

    // Verify resume & My Games listing
    const listRes = await app.inject({
      method: "GET",
      url: "/api/games",
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(listRes.statusCode).toBe(200);
    const found = listRes.json().games.find((g: { id: string }) => g.id === game.id);
    expect(found).toBeDefined();
    expect(found.status).toBe("PAUSED");
    expect(found.teams[0].score).toBe(800);
  });

  it("blocks unverified community categories from gameplay until Admin approves, and handles tie-safe finishes", async () => {
    const login = await app.inject({
      method: "POST",
      url: "/api/auth/login",
      payload: { email: "player@mindloop.app", password: "MindLoop@2026" },
    });
    const token = login.json().token;
    const playerId = login.json().user.id;
    const initialCredits = login.json().user.gameCredits;

    const catsRes = await app.inject({ method: "GET", url: "/api/catalog/categories?lang=AR" });
    const mainCategoryId = catsRes.json().categories[0].id;
    const otherSubId = catsRes
      .json()
      .categories.flatMap((c: { subCategories: Array<{ id: string; questionCount: number }> }) => c.subCategories)
      .find((s: { questionCount: number }) => s.questionCount >= 12)!.id;

    // Create 12-question community category -> stays PENDING_VERIFICATION
    const commRes = await app.inject({
      method: "POST",
      url: "/api/community/categories",
      headers: { Authorization: `Bearer ${token}` },
      payload: {
        mainCategoryId,
        nameAr: "فئة التحقق الإداري الصارم",
        nameEn: "Strict Admin Verify Pack",
        language: "AR",
        questions: [100, 100, 200, 200, 400, 400, 600, 600, 800, 800, 100, 600].map(
          (tier, i) => ({
            pointsTier: tier,
            questionText: `سؤال تحقق إداري رقم ${i + 1}؟`,
            answerText: `جواب ${i + 1}`,
          })
        ),
      },
    });
    expect(commRes.statusCode).toBe(201);
    const commCatId = commRes.json().category.id;
    createdSubCatIds.push(commCatId);

    // Attempting to start a game with a PENDING_VERIFICATION category MUST be rejected (400)!
    const blockedGameRes = await app.inject({
      method: "POST",
      url: "/api/games",
      headers: { Authorization: `Bearer ${token}` },
      payload: {
        name: "محاولة لعب فئة غير مراجعة",
        settings: {
          mode: "SHARED_SCREEN",
          language: "AR",
          categoriesPerTeam: 1,
          pointTiers: [100, 200, 400, 600, 800],
          questionsPerTierPerCategory: 2,
          backupQuestionsPerCategory: 2,
        },
        teams: [
          { name: "فريق أ", color: "#F97316", selectedCategoryIds: [commCatId], lifelines: [] },
          { name: "فريق ب", color: "#10B981", selectedCategoryIds: [otherSubId], lifelines: [] },
        ],
      },
    });
    expect(blockedGameRes.statusCode).toBe(400);

    // Admin approves & assigns cover -> NOW playable!
    const adminLogin = await app.inject({
      method: "POST",
      url: "/api/auth/login",
      payload: { email: "admin@mindloop.app", password: "MindLoop@2026" },
    });
    const adminToken = adminLogin.json().token;
    const verifyRes = await app.inject({
      method: "POST",
      url: `/api/admin/community/categories/${commCatId}/verify`,
      headers: { Authorization: `Bearer ${adminToken}` },
      payload: {
        decision: "VERIFIED",
        grantReward: true,
        imageUrl: "/images/categories/world-history.jpg",
      },
    });
    expect(verifyRes.statusCode).toBe(200);

    const gameRes = await app.inject({
      method: "POST",
      url: "/api/games",
      headers: { Authorization: `Bearer ${token}` },
      payload: {
        name: "مباراة بعد الاعتماد",
        settings: {
          mode: "SHARED_SCREEN",
          language: "AR",
          categoriesPerTeam: 1,
          pointTiers: [100, 200, 400, 600, 800],
          questionsPerTierPerCategory: 2,
          backupQuestionsPerCategory: 2,
        },
        teams: [
          { name: "فريق أ", color: "#F97316", selectedCategoryIds: [commCatId], lifelines: [] },
          { name: "فريق ب", color: "#10B981", selectedCategoryIds: [otherSubId], lifelines: [] },
        ],
      },
    });
    expect(gameRes.statusCode).toBe(201);
    const game = gameRes.json().game;
    createdGameIds.push(game.id);

    // Finish early at 0-0 tie -> winnerTeamId MUST be null (tie-safe) & playCount stays 0 since 0 questions answered!
    const finishedBoard = endGameEarly(game.boardState as GameBoardState);
    const finishRes = await app.inject({
      method: "PATCH",
      url: `/api/games/${game.id}/state`,
      headers: { Authorization: `Bearer ${token}` },
      payload: { boardState: finishedBoard, status: "FINISHED" },
    });
    expect(finishRes.statusCode).toBe(200);
    expect(finishRes.json().game.winnerTeamId).toBeNull();

    const refreshedCat = await prisma.subCategory.findUniqueOrThrow({
      where: { id: commCatId },
    });
    expect(refreshedCat.verificationStatus).toBe("VERIFIED");
    expect(refreshedCat.playCount).toBe(0);

    // Restore player's initial credit count after test
    await prisma.userWallet.update({
      where: { userId: playerId },
      data: { gameCredits: initialCredits },
    });
  });
});
