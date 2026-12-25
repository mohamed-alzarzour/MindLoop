import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { selectTile, type GameBoardState } from "@mindloop/game-engine";
import { buildApp } from "./app.js";
import { prisma } from "./lib/prisma.js";
import { checkAnswerMatch } from "./realtime/answerMatcher.js";
import { sanitizeBoardForPlayer } from "./realtime/roomManager.js";

describe("MindLoop Online Rooms, Smart Arabic Auto-Grader & Bulk Content API", () => {
  let app: FastifyInstance;
  const createdGameIds: string[] = [];
  const createdQuestionIds: string[] = [];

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
    if (createdQuestionIds.length > 0) {
      await prisma.question.deleteMany({
        where: { id: { in: createdQuestionIds } },
      });
    }
    await app.close();
    await prisma.$disconnect();
  });

  it("matches Arabic & English answers smartly (diacritics, hamza, taa marbuta, digits, articles, typos)", () => {
    expect(
      checkAnswerMatch({
        submittedText: "القاهره",
        answerText: "القاهرة",
        acceptedAnswers: [],
        correctChoiceIndex: null,
      })
    ).toBe(true);

    expect(
      checkAnswerMatch({
        submittedText: "اسيا",
        answerText: "قارة آسيا",
        acceptedAnswers: ["آسيا"],
        correctChoiceIndex: null,
      })
    ).toBe(true);

    expect(
      checkAnswerMatch({
        submittedText: "١٩٤٥",
        answerText: "1945",
        acceptedAnswers: [],
        correctChoiceIndex: null,
      })
    ).toBe(true);

    expect(
      checkAnswerMatch({
        submittedText: "nile",
        answerText: "The Nile",
        acceptedAnswers: [],
        correctChoiceIndex: null,
      })
    ).toBe(true);

    expect(
      checkAnswerMatch({
        submittedChoiceIndex: 2,
        answerText: "Tokyo",
        acceptedAnswers: [],
        correctChoiceIndex: 2,
      })
    ).toBe(true);

    expect(
      checkAnswerMatch({
        submittedText: "الرياض",
        answerText: "باريس",
        acceptedAnswers: [],
        correctChoiceIndex: null,
      })
    ).toBe(false);
  });

  it("creates an ONLINE room, lets a Guest join without login, and strips answers from player views", async () => {
    const login = await app.inject({
      method: "POST",
      url: "/api/auth/login",
      payload: { email: "player@mindloop.app", password: "MindLoop@2026" },
    });
    const hostToken = login.json().token;

    const catsRes = await app.inject({
      method: "GET",
      url: "/api/catalog/categories?lang=AR",
    });
    const subs = catsRes
      .json()
      .categories.flatMap((c: { subCategories: Array<{ id: string; questionCount: number }> }) => c.subCategories)
      .filter((s: { questionCount: number }) => s.questionCount >= 12);

    const createRes = await app.inject({
      method: "POST",
      url: "/api/games",
      headers: { Authorization: `Bearer ${hostToken}` },
      payload: {
        name: "سهرة ديسكورد أونلاين",
        settings: {
          mode: "ONLINE",
          gradingMode: "AUTO_JUDGED",
          language: "AR",
          categoriesPerTeam: 1,
          pointTiers: [100, 200, 400, 600, 800],
          questionsPerTierPerCategory: 2,
          backupQuestionsPerCategory: 2,
        },
        teams: [
          { name: "فريق السحاب", color: "#3B82F6", selectedCategoryIds: [subs[0].id], lifelines: [] },
          { name: "فريق البرق", color: "#F97316", selectedCategoryIds: [subs[1].id], lifelines: [] },
        ],
      },
    });

    expect(createRes.statusCode).toBe(201);
    const game = createRes.json().game;
    createdGameIds.push(game.id);
    expect(game.roomCode).toBeTruthy();

    // Verify Guest can join WITHOUT any Authorization cookie/header!
    const joinRes = await app.inject({
      method: "POST",
      url: "/api/online/join",
      payload: {
        roomCode: game.roomCode,
        displayName: "بدر الضيف",
      },
    });
    expect(joinRes.statusCode).toBe(201);
    expect(joinRes.json().join.guestToken).toBeTruthy();
    expect(joinRes.json().join.displayName).toBe("بدر الضيف");

    // Verify public room info works
    const infoRes = await app.inject({
      method: "GET",
      url: `/api/online/rooms/${game.roomCode}`,
    });
    expect(infoRes.statusCode).toBe(200);
    expect(infoRes.json().room.participants.length).toBeGreaterThanOrEqual(2);

    // Verify anti-cheat sanitization hides active answers AND unopened board spoilers
    const board = game.boardState as GameBoardState;
    const opened = selectTile(board, board.categories[0].tiles[0].tileId);
    const sanitized = sanitizeBoardForPlayer(opened);
    expect(sanitized.activeQuestion?.question.answerText).toBe("");
    expect(sanitized.activeQuestion?.question.correctChoiceIndex).toBeNull();
    expect(sanitized.activeQuestion?.question.choices.length).toBe(0);
    expect(sanitized.categories[0].tiles[1].question.questionText).toBe("");
    expect(sanitized.categories[0].tiles[1].question.answerText).toBe("");
    expect(sanitized.categories[0].backupQuestions.length).toBe(0);
  });

  it("supports admin manual rich-media question creation and bulk deduplicated import", async () => {
    const adminLogin = await app.inject({
      method: "POST",
      url: "/api/auth/login",
      payload: { email: "admin@mindloop.app", password: "MindLoop@2026" },
    });
    const adminToken = adminLogin.json().token;

    const catsRes = await app.inject({ method: "GET", url: "/api/catalog/categories" });
    const subCategoryId = catsRes.json().categories[0].subCategories[0].id;

    const uniqueText = `سؤال ميديا تجريبي فريد ${Date.now()}؟`;
    const createQ = await app.inject({
      method: "POST",
      url: "/api/admin/questions",
      headers: { Authorization: `Bearer ${adminToken}` },
      payload: {
        subCategoryId,
        language: "AR",
        pointsTier: 800,
        questionText: uniqueText,
        questionMediaType: "AUDIO",
        questionMediaUrl: "http://localhost:4100/uploads/demo-intro.mp3",
        answerText: "موسيقى اختبارية",
        choices: ["موسيقى اختبارية", "خيار 2", "خيار 3", "خيار 4"],
        correctChoiceIndex: 0,
        hint: "تلميح صوتي",
        autoApprove: true,
      },
    });
    expect(createQ.statusCode).toBe(201);
    createdQuestionIds.push(createQ.json().question.id);

    // Bulk import with 1 duplicate (uniqueText) and 1 new question
    const freshText = `سؤال استيراد جماعي ${Date.now()}؟`;
    const bulkRes = await app.inject({
      method: "POST",
      url: "/api/admin/questions/import",
      headers: { Authorization: `Bearer ${adminToken}` },
      payload: {
        subCategoryId,
        language: "AR",
        autoApprove: false,
        questions: [
          { pointsTier: 800, questionText: uniqueText, answerText: "موسيقى اختبارية" },
          { pointsTier: 400, questionText: freshText, answerText: "إجابة جديدة" },
        ],
      },
    });
    expect(bulkRes.statusCode).toBe(201);
    expect(bulkRes.json().importedCount).toBe(1);
    expect(bulkRes.json().skippedDuplicates).toBe(1);

    const createdImported = await prisma.question.findFirst({
      where: { questionText: freshText },
    });
    if (createdImported) createdQuestionIds.push(createdImported.id);
  });

  it("creates a TV_CONTROLLER game, pairs dedicated team phones without login, and detects LAN network info", async () => {
    const netRes = await app.inject({ method: "GET", url: "/api/network-info" });
    expect(netRes.statusCode).toBe(200);
    expect("lanIp" in netRes.json()).toBe(true);
    expect("suggestedWebOrigin" in netRes.json()).toBe(true);

    const login = await app.inject({
      method: "POST",
      url: "/api/auth/login",
      payload: { email: "player@mindloop.app", password: "MindLoop@2026" },
    });
    const hostToken = login.json().token;

    const catsRes = await app.inject({
      method: "GET",
      url: "/api/catalog/categories?lang=AR",
    });
    const subs = catsRes
      .json()
      .categories.flatMap(
        (c: { subCategories: Array<{ id: string; questionCount: number }> }) =>
          c.subCategories
      )
      .filter((s: { questionCount: number }) => s.questionCount >= 12);

    const createRes = await app.inject({
      method: "POST",
      url: "/api/games",
      headers: { Authorization: `Bearer ${hostToken}` },
      payload: {
        name: "سهرة تلفزيون QR",
        settings: {
          mode: "TV_CONTROLLER",
          gradingMode: "AUTO_JUDGED",
          language: "AR",
          categoriesPerTeam: 1,
          pointTiers: [100, 200, 400, 600, 800],
          questionsPerTierPerCategory: 2,
          backupQuestionsPerCategory: 2,
        },
        teams: [
          { name: "فريق الجوال ١", color: "#E11D48", selectedCategoryIds: [subs[0].id], lifelines: ["SHIELD", "DOUBLE_POINTS"] },
          { name: "فريق الجوال ٢", color: "#0EA5E9", selectedCategoryIds: [subs[1].id], lifelines: ["SHIELD", "THE_PIT"] },
        ],
      },
    });

    expect(createRes.statusCode).toBe(201);
    const game = createRes.json().game;
    createdGameIds.push(game.id);
    expect(game.mode).toBe("TV_CONTROLLER");
    expect(game.roomCode).toBeTruthy();

    const board = game.boardState as GameBoardState;
    const team1 = board.teams[0];
    const team2 = board.teams[1];

    // Pair Team 1 phone via QR (no auth header!)
    const pair1 = await app.inject({
      method: "POST",
      url: "/api/online/pair-team",
      payload: { roomCode: game.roomCode, teamId: team1.id },
    });
    expect(pair1.statusCode).toBe(201);
    expect(pair1.json().controller.teamId).toBe(team1.id);
    expect(pair1.json().controller.guestToken).toBeTruthy();

    // Pair Team 2 phone via QR (no auth header!)
    const pair2 = await app.inject({
      method: "POST",
      url: "/api/online/pair-team",
      payload: { roomCode: game.roomCode, teamId: team2.id },
    });
    expect(pair2.statusCode).toBe(201);
    expect(pair2.json().controller.teamId).toBe(team2.id);

    // Invalid teamId returns 404
    const badPair = await app.inject({
      method: "POST",
      url: "/api/online/pair-team",
      payload: { roomCode: game.roomCode, teamId: "00000000-0000-0000-0000-000000000000" },
    });
    expect(badPair.statusCode).toBe(404);
  });

  it("gives ADMIN full CRUD over questions (search, filter, edit all fields, delete) and sub-categories", async () => {
    const adminLogin = await app.inject({
      method: "POST",
      url: "/api/auth/login",
      payload: { email: "admin@mindloop.app", password: "MindLoop@2026" },
    });
    const adminToken = adminLogin.json().token;

    // 1. List all admin categories
    const adminCatsRes = await app.inject({
      method: "GET",
      url: "/api/admin/categories",
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    expect(adminCatsRes.statusCode).toBe(200);
    const mainCatId = adminCatsRes.json().categories[0].id;

    // 2. Create, edit, toggle inactive, and delete a SubCategory
    const createSub = await app.inject({
      method: "POST",
      url: "/api/admin/categories/sub",
      headers: { Authorization: `Bearer ${adminToken}` },
      payload: {
        mainCategoryId: mainCatId,
        nameAr: "فئة اختبارية مؤقتة",
        nameEn: "Temp Test SubCat",
      },
    });
    expect(createSub.statusCode).toBe(201);
    const subId = createSub.json().subCategory.id;

    const patchSub = await app.inject({
      method: "PATCH",
      url: `/api/admin/categories/sub/${subId}`,
      headers: { Authorization: `Bearer ${adminToken}` },
      payload: {
        nameAr: "فئة اختبارية معدلة",
        isActive: false,
      },
    });
    expect(patchSub.statusCode).toBe(200);
    expect(patchSub.json().subCategory.nameAr).toBe("فئة اختبارية معدلة");
    expect(patchSub.json().subCategory.isActive).toBe(false);

    // 3. Create a question, fully PATCH all fields, filter/search it, then DELETE it
    const tag = `EDIT_TEST_${Date.now()}`;
    const createQ = await app.inject({
      method: "POST",
      url: "/api/admin/questions",
      headers: { Authorization: `Bearer ${adminToken}` },
      payload: {
        subCategoryId: subId,
        language: "AR",
        pointsTier: 200,
        questionText: `سؤال أولي ${tag}؟`,
        answerText: "إجابة أولية",
        autoApprove: false,
      },
    });
    expect(createQ.statusCode).toBe(201);
    const qId = createQ.json().question.id;

    const editQ = await app.inject({
      method: "PATCH",
      url: `/api/admin/questions/${qId}`,
      headers: { Authorization: `Bearer ${adminToken}` },
      payload: {
        pointsTier: 800,
        questionText: `سؤال معدل بالكامل ${tag}؟`,
        answerText: "الإجابة المعدلة",
        answerExplanation: "شرح معدل",
        choices: ["الإجابة المعدلة", "خطأ 1", "خطأ 2", "خطأ 3"],
        correctChoiceIndex: 0,
        acceptedAnswers: ["الإجابة المعدلة", "بديل"],
        hint: "تلميح جديد",
        status: "APPROVED",
      },
    });
    expect(editQ.statusCode).toBe(200);
    expect(editQ.json().question.pointsTier).toBe(800);
    expect(editQ.json().question.status).toBe("APPROVED");
    expect(editQ.json().question.choices.length).toBe(4);

    // Search & filter in admin question bank
    const searchRes = await app.inject({
      method: "GET",
      url: `/api/admin/questions?q=${encodeURIComponent(tag)}&pointsTier=800&status=APPROVED`,
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    expect(searchRes.statusCode).toBe(200);
    expect(searchRes.json().questions.some((q: { id: string }) => q.id === qId)).toBe(true);

    // Delete question & clean up temp subcategory
    const delQ = await app.inject({
      method: "DELETE",
      url: `/api/admin/questions/${qId}`,
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    expect(delQ.statusCode).toBe(200);

    const delSub = await app.inject({
      method: "DELETE",
      url: `/api/admin/categories/sub/${subId}`,
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    expect(delSub.statusCode).toBe(200);
  });

  it("assigns artwork covers to official categories, allows preset avatar selection, and auto-joins logged-in users directly into another host's room", async () => {
    // 1. Verify official seeded categories have imageUrl covers
    const catsRes = await app.inject({ method: "GET", url: "/api/catalog/categories" });
    expect(catsRes.statusCode).toBe(200);
    const officialSubs = catsRes
      .json()
      .categories.flatMap(
        (c: { subCategories: Array<{ id: string; isCommunity: boolean; imageUrl: string | null; questionCount: number }> }) =>
          c.subCategories
      )
      .filter((s: { isCommunity: boolean }) => !s.isCommunity);
    expect(officialSubs.length).toBeGreaterThanOrEqual(9);
    for (const s of officialSubs) {
      expect(s.imageUrl).toBeTruthy();
    }

    // 2. Logged-in user (admin@mindloop.app) saves a preset built-in avatar path
    const guestUserLogin = await app.inject({
      method: "POST",
      url: "/api/auth/login",
      payload: { email: "admin@mindloop.app", password: "MindLoop@2026" },
    });
    const otherUserToken = guestUserLogin.json().token;

    const patchAvatar = await app.inject({
      method: "PATCH",
      url: "/api/auth/profile",
      headers: { Authorization: `Bearer ${otherUserToken}` },
      payload: { avatarUrl: "/images/avatars/astronaut.svg" },
    });
    expect(patchAvatar.statusCode).toBe(200);
    expect(patchAvatar.json().user.avatarUrl).toBe("/images/avatars/astronaut.svg");

    // 3. Host (player@mindloop.app) creates an ONLINE room
    const hostLogin = await app.inject({
      method: "POST",
      url: "/api/auth/login",
      payload: { email: "player@mindloop.app", password: "MindLoop@2026" },
    });
    const hostToken = hostLogin.json().token;

    const playableSubs = officialSubs.filter((s: { questionCount: number }) => s.questionCount >= 12);
    const createRes = await app.inject({
      method: "POST",
      url: "/api/games",
      headers: { Authorization: `Bearer ${hostToken}` },
      payload: {
        name: "اختبار دخول مباشر بالحساب",
        settings: {
          mode: "ONLINE",
          gradingMode: "AUTO_JUDGED",
          language: "AR",
          categoriesPerTeam: 1,
          pointTiers: [100, 200, 400, 600, 800],
          questionsPerTierPerCategory: 2,
          backupQuestionsPerCategory: 2,
        },
        teams: [
          { name: "أ", color: "#E11D48", selectedCategoryIds: [playableSubs[0].id], lifelines: [] },
          { name: "ب", color: "#0EA5E9", selectedCategoryIds: [playableSubs[1].id], lifelines: [] },
        ],
      },
    });
    expect(createRes.statusCode).toBe(201);
    const game = createRes.json().game;
    createdGameIds.push(game.id);

    // 4. Another logged-in user joins DIRECTLY via roomCode ONLY (no displayName needed!)
    const directJoin1 = await app.inject({
      method: "POST",
      url: "/api/online/join",
      headers: { Authorization: `Bearer ${otherUserToken}` },
      payload: { roomCode: game.roomCode },
    });
    expect(directJoin1.statusCode).toBe(201);
    expect(directJoin1.json().join.isAuthenticated).toBe(true);
    expect(directJoin1.json().join.avatarUrl).toBe("/images/avatars/astronaut.svg");
    const firstParticipantId = directJoin1.json().join.participantId;

    // 5. Re-opening the same invite link reuses the same participant record (no duplicates)
    const directJoin2 = await app.inject({
      method: "POST",
      url: "/api/online/join",
      headers: { Authorization: `Bearer ${otherUserToken}` },
      payload: { roomCode: game.roomCode },
    });
    expect(directJoin2.statusCode).toBe(201);
    expect(directJoin2.json().join.participantId).toBe(firstParticipantId);
  });
});
