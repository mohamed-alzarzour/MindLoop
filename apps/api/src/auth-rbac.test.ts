import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { buildApp } from "./app.js";
import { prisma } from "./lib/prisma.js";

describe("MindLoop API — Auth, Profile, Catalog & RBAC", () => {
  let app: FastifyInstance;
  const createdEmails: string[] = [];

  beforeAll(async () => {
    process.env.NODE_ENV = "test";
    app = await buildApp();
    await app.ready();
  });

  afterAll(async () => {
    if (createdEmails.length > 0) {
      await prisma.user.deleteMany({
        where: { email: { in: createdEmails } },
      });
    }
    await app.close();
    await prisma.$disconnect();
  });

  it("returns healthy status from /api/health", async () => {
    const res = await app.inject({ method: "GET", url: "/api/health" });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.status).toBe("ok");
    expect(body.freeMode).toBe(true);
  });

  it("returns seeded categories and credit packages", async () => {
    const catRes = await app.inject({
      method: "GET",
      url: "/api/catalog/categories?lang=AR",
    });
    expect(catRes.statusCode).toBe(200);
    const cats = catRes.json().categories;
    expect(cats.length).toBeGreaterThanOrEqual(5);

    const pkgRes = await app.inject({
      method: "GET",
      url: "/api/catalog/packages",
    });
    expect(pkgRes.statusCode).toBe(200);
    expect(pkgRes.json().packages.length).toBeGreaterThanOrEqual(3);
  });

  it("supports register, login, profile theme persistence, and RBAC denial for players", async () => {
    const email = `test-player-${Date.now()}@mindloop.app`;
    createdEmails.push(email);

    const regRes = await app.inject({
      method: "POST",
      url: "/api/auth/register",
      payload: {
        firstName: "فهد",
        lastName: "العتيبي",
        email,
        password: "Password@123",
        preferredLang: "AR",
      },
    });
    expect(regRes.statusCode).toBe(201);
    const { token, user } = regRes.json();
    expect(user.role).toBe("PLAYER");
    expect(user.gameCredits).toBe(3);

    // Update theme preference AND birthDate (regression test for profile save)
    const patchRes = await app.inject({
      method: "PATCH",
      url: "/api/auth/profile",
      headers: { Authorization: `Bearer ${token}` },
      payload: {
        birthDate: "1998-06-15",
        preferredTheme: "royal-oasis",
        preferredMode: "light",
        preferredLang: "EN",
      },
    });
    expect(patchRes.statusCode).toBe(200);
    expect(patchRes.json().user.birthDate).toBe("1998-06-15");
    expect(patchRes.json().user.preferredTheme).toBe("royal-oasis");
    expect(patchRes.json().user.preferredMode).toBe("light");
    expect(patchRes.json().user.preferredLang).toBe("EN");

    // Verify CORS preflight explicitly allows PATCH
    const corsRes = await app.inject({
      method: "OPTIONS",
      url: "/api/auth/profile",
      headers: {
        Origin: "http://localhost:3000",
        "Access-Control-Request-Method": "PATCH",
        "Access-Control-Request-Headers": "content-type",
      },
    });
    expect(corsRes.statusCode).toBe(204);
    expect(String(corsRes.headers["access-control-allow-methods"])).toContain("PATCH");

    // Player must be blocked from admin endpoints
    const adminAttempt = await app.inject({
      method: "GET",
      url: "/api/admin/overview",
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(adminAttempt.statusCode).toBe(403);
  });

  it("enforces strict community moderation (no user cover images, pending until Admin verifies), user question submissions, and Admin report resolution", async () => {
    const playerLogin = await app.inject({
      method: "POST",
      url: "/api/auth/login",
      payload: { email: "player@mindloop.app", password: "MindLoop@2026" },
    });
    const playerToken = playerLogin.json().token;
    const startingCredits = playerLogin.json().user.gameCredits;

    const catsRes = await app.inject({ method: "GET", url: "/api/catalog/categories" });
    const mainCategoryId = catsRes.json().categories[0].id;
    const existingVerifiedSubId = catsRes.json().categories[0].subCategories[0].id;

    // 1. Create 12-question community category -> MUST stay PENDING_VERIFICATION with NO user cover!
    const createComm = await app.inject({
      method: "POST",
      url: "/api/community/categories",
      headers: { Authorization: `Bearer ${playerToken}` },
      payload: {
        mainCategoryId,
        nameAr: "تحدي اختبار المجتمع",
        nameEn: "Community Test Pack",
        language: "AR",
        imageUrl: "https://evil.example/nsfw.png", // Must be stripped/ignored!
        questions: [100, 100, 200, 200, 400, 400, 600, 600, 800, 800, 200, 400].map((tier, idx) => ({
          pointsTier: tier,
          questionText: `سؤال تجريبي رقم ${idx + 1} للفئة المجتمعية؟`,
          answerText: `إجابة ${idx + 1}`,
        })),
      },
    });
    expect(createComm.statusCode).toBe(201);
    const createdCatId = createComm.json().category.id;
    expect(createComm.json().category.verificationStatus).toBe("PENDING_VERIFICATION");
    expect(createComm.json().category.imageUrl).toBeNull();

    // Pending category MUST NOT appear in public catalog before Admin approval!
    const catalogBefore = await app.inject({ method: "GET", url: "/api/catalog/categories?lang=AR" });
    const allIdsBefore = catalogBefore
      .json()
      .categories.flatMap((c: { subCategories: Array<{ id: string }> }) => c.subCategories.map((s) => s.id));
    expect(allIdsBefore).not.toContain(createdCatId);

    // 2. User submits new question to an EXISTING verified category -> stays PENDING_REVIEW
    const submitQRes = await app.inject({
      method: "POST",
      url: "/api/community/questions",
      headers: { Authorization: `Bearer ${playerToken}` },
      payload: {
        subCategoryId: existingVerifiedSubId,
        language: "AR",
        questions: [
          {
            pointsTier: 400,
            questionText: `سؤال مجتمعي مضاف لفئة حالية ${Date.now()}؟`,
            answerText: "إجابة مقترحة",
          },
        ],
      },
    });
    expect(submitQRes.statusCode).toBe(201);
    expect(submitQRes.json().questions.length).toBe(1);
    const submittedQId = submitQRes.json().questions[0].id;
    expect(submitQRes.json().questions[0].status).toBe("PENDING_REVIEW");

    // 3. Admin verifies community category AND assigns official cover image -> player gets +1 credit!
    const adminLogin = await app.inject({
      method: "POST",
      url: "/api/auth/login",
      payload: { email: "admin@mindloop.app", password: "MindLoop@2026" },
    });
    const adminToken = adminLogin.json().token;

    const pendingList = await app.inject({
      method: "GET",
      url: "/api/admin/community/categories",
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    expect(pendingList.statusCode).toBe(200);
    expect(
      pendingList.json().pendingCommunityQuestions.some((q: { id: string }) => q.id === submittedQId)
    ).toBe(true);

    const verifyRes = await app.inject({
      method: "POST",
      url: `/api/admin/community/categories/${createdCatId}/verify`,
      headers: { Authorization: `Bearer ${adminToken}` },
      payload: {
        decision: "VERIFIED",
        grantReward: true,
        imageUrl: "/images/categories/general-knowledge.jpg",
      },
    });
    expect(verifyRes.statusCode).toBe(200);
    expect(verifyRes.json().rewardedCredits).toBe(1);
    expect(verifyRes.json().updatedCat.imageUrl).toBe("/images/categories/general-knowledge.jpg");

    // Now verified -> appears in public catalog tagged as COMMUNITY!
    const catalogAfter = await app.inject({ method: "GET", url: "/api/catalog/categories?lang=AR" });
    const verifiedSub = catalogAfter
      .json()
      .categories.flatMap((c: { subCategories: Array<{ id: string; sourceType: string }> }) => c.subCategories)
      .find((s: { id: string }) => s.id === createdCatId);
    expect(verifiedSub).toBeDefined();
    expect(verifiedSub.sourceType).toBe("COMMUNITY");

    // 4. Player reports a question (duplicate open report blocked!) -> Admin fixes + refunds +1 credit
    const qRecord = await prisma.question.findFirstOrThrow({
      where: { subCategoryId: createdCatId },
    });
    const reportRes = await app.inject({
      method: "POST",
      url: "/api/reports",
      headers: { Authorization: `Bearer ${playerToken}` },
      payload: {
        questionId: qRecord.id,
        reason: "إجابة غير دقيقة",
        suggestedAnswer: "الإجابة المصححة النهائية",
      },
    });
    expect(reportRes.statusCode).toBe(201);
    const reportId = reportRes.json().report.id;

    // Duplicate open report on same question by same player -> 409
    const dupReport = await app.inject({
      method: "POST",
      url: "/api/reports",
      headers: { Authorization: `Bearer ${playerToken}` },
      payload: {
        questionId: qRecord.id,
        reason: "بلاغ مكرر لنفس السؤال",
      },
    });
    expect(dupReport.statusCode).toBe(409);

    const resolveRes = await app.inject({
      method: "POST",
      url: `/api/admin/reports/${reportId}/resolve`,
      headers: { Authorization: `Bearer ${adminToken}` },
      payload: {
        decision: "RESOLVED",
        resolutionNote: "تم التحقق والتصحيح واسترداد الرصيد",
        updatedAnswerText: "الإجابة المصححة النهائية",
        issueRefund: true,
        refundCredits: 1,
      },
    });
    expect(resolveRes.statusCode).toBe(200);
    expect(resolveRes.json().refundIssued).toBe(true);

    // Confirm updated answer & total credits (+1 reward +1 refund = +2), then clean up
    const fixedQ = await prisma.question.findUniqueOrThrow({ where: { id: qRecord.id } });
    expect(fixedQ.answerText).toBe("الإجابة المصححة النهائية");

    const meAfter = await app.inject({
      method: "GET",
      url: "/api/auth/me",
      headers: { Authorization: `Bearer ${playerToken}` },
    });
    expect(meAfter.json().user.gameCredits).toBe(startingCredits + 2);

    // Cleanup test records and revert player wallet balance
    await prisma.question.delete({ where: { id: submittedQId } });
    await prisma.subCategory.delete({ where: { id: createdCatId } });
    await prisma.userWallet.update({
      where: { userId: playerLogin.json().user.id },
      data: { gameCredits: startingCredits },
    });
  });

  it("enforces 3-role RBAC (PLAYER/ADMIN/SUPER_ADMIN), Users Inspector, session revocation, and SUPER_ADMIN-only Audit Logs", async () => {
    // Login seeded ADMIN -> MUST be blocked from creating ADMIN and reading audit logs!
    const adminLogin = await app.inject({
      method: "POST",
      url: "/api/auth/login",
      payload: { email: "admin@mindloop.app", password: "MindLoop@2026" },
    });
    expect(adminLogin.statusCode).toBe(200);
    const adminToken = adminLogin.json().token;
    const adminUserId = adminLogin.json().user.id;

    const blockedCreateAdmin = await app.inject({
      method: "POST",
      url: "/api/admin/staff",
      headers: { Authorization: `Bearer ${adminToken}` },
      payload: {
        firstName: "Blocked",
        lastName: "Admin",
        email: `blocked-adm-${Date.now()}@mindloop.app`,
        password: "Password@123",
        role: "ADMIN",
      },
    });
    expect(blockedCreateAdmin.statusCode).toBe(403);

    // ADMIN MUST get 403 on Audit Logs (STRICTLY SUPER_ADMIN ONLY!)
    const adminAuditAttempt = await app.inject({
      method: "GET",
      url: "/api/admin/audit-logs",
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    expect(adminAuditAttempt.statusCode).toBe(403);

    // ADMIN cannot transfer credits to themselves!
    const selfCreditAttempt = await app.inject({
      method: "POST",
      url: "/api/admin/credits/transfer",
      headers: { Authorization: `Bearer ${adminToken}` },
      payload: {
        targetUserId: adminUserId,
        delta: 10,
        reason: "Self top-up attempt",
      },
    });
    expect(selfCreditAttempt.statusCode).toBe(403);

    // Login SUPER_ADMIN -> SUPPORT role is rejected (400), ADMIN creation succeeds (201)
    const superLogin = await app.inject({
      method: "POST",
      url: "/api/auth/login",
      payload: { email: "superadmin@mindloop.app", password: "MindLoop@2026" },
    });
    expect(superLogin.statusCode).toBe(200);
    const superToken = superLogin.json().token;

    const invalidSupportRole = await app.inject({
      method: "POST",
      url: "/api/admin/staff",
      headers: { Authorization: `Bearer ${superToken}` },
      payload: {
        firstName: "Old",
        lastName: "Support",
        email: `old-sup-${Date.now()}@mindloop.app`,
        password: "Password@123",
        role: "SUPPORT",
      },
    });
    expect(invalidSupportRole.statusCode).toBe(400);

    const newAdminEmail = `new-admin-${Date.now()}@mindloop.app`;
    createdEmails.push(newAdminEmail);
    const createAdminRes = await app.inject({
      method: "POST",
      url: "/api/admin/staff",
      headers: { Authorization: `Bearer ${superToken}` },
      payload: {
        firstName: "نورة",
        lastName: "أدمن",
        email: newAdminEmail,
        password: "Password@123",
        role: "ADMIN",
      },
    });
    expect(createAdminRes.statusCode).toBe(201);
    expect(createAdminRes.json().staff.role).toBe("ADMIN");

    // Create a fresh player to test Admin Users Inspector + Verification + Suspension JWT revocation
    const inspectEmail = `inspect-player-${Date.now()}@mindloop.app`;
    createdEmails.push(inspectEmail);
    const regPlayer = await app.inject({
      method: "POST",
      url: "/api/auth/register",
      payload: {
        firstName: "طارق",
        lastName: "الشمري",
        email: inspectEmail,
        phoneCountryCode: "+966",
        phoneNumber: "501112233",
        password: "Password@123",
      },
    });
    expect(regPlayer.statusCode).toBe(201);
    const inspectedUserId = regPlayer.json().user.id;
    const inspectedToken = regPlayer.json().token;

    // Newly created ADMIN logs in & inspects users list + full user profile!
    const newAdminLogin = await app.inject({
      method: "POST",
      url: "/api/auth/login",
      payload: { email: newAdminEmail, password: "Password@123" },
    });
    const newAdminToken = newAdminLogin.json().token;

    const listUsersRes = await app.inject({
      method: "GET",
      url: `/api/admin/users?q=${encodeURIComponent(inspectEmail)}`,
      headers: { Authorization: `Bearer ${newAdminToken}` },
    });
    expect(listUsersRes.statusCode).toBe(200);
    expect(listUsersRes.json().users.length).toBe(1);
    expect(listUsersRes.json().users[0].emailVerified).toBe(false);

    const detailRes = await app.inject({
      method: "GET",
      url: `/api/admin/users/${inspectedUserId}`,
      headers: { Authorization: `Bearer ${newAdminToken}` },
    });
    expect(detailRes.statusCode).toBe(200);
    expect(detailRes.json().user.phoneNumber).toBe("501112233");

    // ADMIN verifies player's email/phone & suspends them -> player's existing JWT is immediately revoked!
    const patchUserRes = await app.inject({
      method: "PATCH",
      url: `/api/admin/users/${inspectedUserId}`,
      headers: { Authorization: `Bearer ${newAdminToken}` },
      payload: { emailVerified: true, phoneVerified: true, isActive: false },
    });
    expect(patchUserRes.statusCode).toBe(200);
    expect(patchUserRes.json().user.emailVerified).toBe(true);
    expect(patchUserRes.json().user.phoneVerified).toBe(true);
    expect(patchUserRes.json().user.isActive).toBe(false);

    // Suspended player's previously issued JWT MUST now fail with 401!
    const revokedMe = await app.inject({
      method: "GET",
      url: "/api/auth/me",
      headers: { Authorization: `Bearer ${inspectedToken}` },
    });
    expect(revokedMe.statusCode).toBe(401);

    // ADMIN cannot modify SUPER_ADMIN or another ADMIN!
    const adminModifySuper = await app.inject({
      method: "PATCH",
      url: `/api/admin/users/${superLogin.json().user.id}`,
      headers: { Authorization: `Bearer ${newAdminToken}` },
      payload: { isActive: false },
    });
    expect(adminModifySuper.statusCode).toBe(403);

    // Admin saves & reads masked Gemini API key in DB SystemSetting
    const saveKeyRes = await app.inject({
      method: "PATCH",
      url: "/api/admin/settings",
      headers: { Authorization: `Bearer ${newAdminToken}` },
      payload: {
        geminiApiKey: "AIzaSyTestDummyKeyForMindLoop1234",
        geminiModel: "gemini-2.5-flash",
      },
    });
    expect(saveKeyRes.statusCode).toBe(200);
    expect(saveKeyRes.json().settings.geminiConfigured).toBe(true);
    expect(saveKeyRes.json().settings.geminiApiKeyMasked).toBe("AIza••••••••1234");
    await app.inject({
      method: "PATCH",
      url: "/api/admin/settings",
      headers: { Authorization: `Bearer ${newAdminToken}` },
      payload: { clearApiKey: true },
    });

    // SUPER_ADMIN inspects Audit Logs and sees the newly created Admin's recorded USER_STATUS_CHANGED action!
    const auditLogsRes = await app.inject({
      method: "GET",
      url: "/api/admin/audit-logs?action=USER_STATUS_CHANGED",
      headers: { Authorization: `Bearer ${superToken}` },
    });
    expect(auditLogsRes.statusCode).toBe(200);
    expect(
      auditLogsRes.json().logs.some(
        (l: { entityId: string; actor: { email: string } }) =>
          l.entityId === inspectedUserId && l.actor.email === newAdminEmail
      )
    ).toBe(true);

    // Newly created ADMIN transfers credits to demo player and reverts
    const demoPlayer = await prisma.user.findUniqueOrThrow({
      where: { email: "player@mindloop.app" },
      include: { wallet: true },
    });
    const beforeCredits = demoPlayer.wallet?.gameCredits ?? 0;

    const transferRes = await app.inject({
      method: "POST",
      url: "/api/admin/credits/transfer",
      headers: { Authorization: `Bearer ${newAdminToken}` },
      payload: {
        targetUserId: demoPlayer.id,
        delta: 2,
        reason: "Unit test manual package grant",
      },
    });
    expect(transferRes.statusCode).toBe(200);
    expect(transferRes.json().balanceAfter).toBe(beforeCredits + 2);

    await app.inject({
      method: "POST",
      url: "/api/admin/credits/transfer",
      headers: { Authorization: `Bearer ${newAdminToken}` },
      payload: {
        targetUserId: demoPlayer.id,
        delta: -2,
        reason: "Unit test cleanup revert",
      },
    });
  });

  it("enforces Resend email verification gating for Online/QR rooms & community while allowing Shared Screen immediately", async () => {
    const email = `verify-flow-${Date.now()}@mindloop.app`;
    createdEmails.push(email);

    const regRes = await app.inject({
      method: "POST",
      url: "/api/auth/register",
      payload: {
        firstName: "طارق",
        lastName: "المتحقق",
        email,
        password: "Password@123",
        preferredLang: "AR",
      },
    });
    expect(regRes.statusCode).toBe(201);
    const { token, user } = regRes.json();
    expect(user.emailVerified).toBe(false);

    // Fetch two verified categories
    const catsRes = await app.inject({ method: "GET", url: "/api/catalog/categories?lang=AR" });
    const subs = catsRes
      .json()
      .categories.flatMap((m: { subCategories: Array<{ id: string }> }) => m.subCategories);
    const catA = subs[0].id;
    const catB = subs[1].id;

    // 1. Unverified user CAN play SHARED_SCREEN immediately!
    const sharedRes = await app.inject({
      method: "POST",
      url: "/api/games",
      headers: { Authorization: `Bearer ${token}` },
      payload: {
        name: "سهرة تجريبية بدون تفعيل",
        settings: { mode: "SHARED_SCREEN", language: "AR" },
        teams: [
          { name: "أ", color: "#F97316", selectedCategoryIds: [catA], lifelines: ["THE_PIT"] },
          { name: "ب", color: "#10B981", selectedCategoryIds: [catB], lifelines: ["SHIELD"] },
        ],
      },
    });
    expect(sharedRes.statusCode).toBe(201);
    const sharedGameId = sharedRes.json().game.id;
    await prisma.gameSession.delete({ where: { id: sharedGameId } });

    // 2. Unverified user is BLOCKED from hosting ONLINE / TV_CONTROLLER / Arcade rooms & Community
    const onlineBlocked = await app.inject({
      method: "POST",
      url: "/api/games",
      headers: { Authorization: `Bearer ${token}` },
      payload: {
        name: "غرفة أونلاين محظورة",
        settings: { mode: "ONLINE", language: "AR" },
        teams: [
          { name: "أ", color: "#F97316", selectedCategoryIds: [catA], lifelines: ["THE_PIT"] },
          { name: "ب", color: "#10B981", selectedCategoryIds: [catB], lifelines: ["SHIELD"] },
        ],
      },
    });
    expect(onlineBlocked.statusCode).toBe(403);
    expect(onlineBlocked.json().error).toBe("EMAIL_NOT_VERIFIED");

    const arcadeBlocked = await app.inject({
      method: "POST",
      url: "/api/arcade/spy-loop/rooms",
      headers: { Authorization: `Bearer ${token}` },
      payload: { name: "جاسوس", language: "AR" },
    });
    expect(arcadeBlocked.statusCode).toBe(403);
    expect(arcadeBlocked.json().error).toBe("EMAIL_NOT_VERIFIED");

    // 3. Immediate resend hits 60s cooldown (429)
    const cooldownRes = await app.inject({
      method: "POST",
      url: "/api/auth/resend-verification",
      headers: { Authorization: `Bearer ${token}` },
      payload: {},
    });
    expect(cooldownRes.statusCode).toBe(429);

    // 4. Invalid token is rejected (400)
    const badVerify = await app.inject({
      method: "POST",
      url: "/api/auth/verify-email",
      payload: { token: "00000000000000000000000000000000" },
    });
    expect(badVerify.statusCode).toBe(400);

    // 5. Valid token confirms emailVerified=true and unlocks Online/TV hosting!
    const { generateEmailVerificationToken } = await import("./services/email.js");
    const fresh = generateEmailVerificationToken();
    await prisma.user.update({
      where: { id: user.id },
      data: {
        emailVerificationTokenHash: fresh.tokenHash,
        emailVerificationExpiresAt: fresh.expiresAt,
      },
    });

    const okVerify = await app.inject({
      method: "POST",
      url: "/api/auth/verify-email",
      payload: { token: fresh.rawToken },
    });
    expect(okVerify.statusCode).toBe(200);
    expect(okVerify.json().user.emailVerified).toBe(true);

    // 6. Now ONLINE room creation succeeds!
    const onlineAllowed = await app.inject({
      method: "POST",
      url: "/api/games",
      headers: { Authorization: `Bearer ${token}` },
      payload: {
        name: "غرفة أونلاين بعد التفعيل",
        settings: { mode: "ONLINE", language: "AR" },
        teams: [
          { name: "أ", color: "#F97316", selectedCategoryIds: [catA], lifelines: ["THE_PIT"] },
          { name: "ب", color: "#10B981", selectedCategoryIds: [catB], lifelines: ["SHIELD"] },
        ],
      },
    });
    expect(onlineAllowed.statusCode).toBe(201);
    await prisma.gameSession.delete({ where: { id: onlineAllowed.json().game.id } });
  });
});
