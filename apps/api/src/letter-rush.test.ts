import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import {
  normalizeLetterRushWord,
  scoreLetterRushRound,
  wordStartsWithTargetLetter,
} from "@mindloop/shared";
import { buildApp } from "./app.js";
import { prisma } from "./lib/prisma.js";

describe("MindLoop Party Hub — Letter Rush (إنسان حيوان نبات جماد بلاد)", () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    process.env.NODE_ENV = "test";
    app = await buildApp();
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
    await prisma.$disconnect();
  });

  it("normalizes Arabic/English words and validates starting letters accurately", () => {
    expect(normalizeLetterRushWord("الأسد", "AR")).toBe("اسد");
    expect(normalizeLetterRushWord("أسد", "AR")).toBe("اسد");
    expect(normalizeLetterRushWord("القاهرة", "AR")).toBe("قاهره");
    expect(normalizeLetterRushWord("القاهره", "AR")).toBe("قاهره");

    expect(wordStartsWithTargetLetter("الأسد", "أ", "AR")).toBe(true);
    expect(wordStartsWithTargetLetter("السعودية", "س", "AR")).toBe(true);
    expect(wordStartsWithTargetLetter("سعود", "س", "AR")).toBe(true);
    expect(wordStartsWithTargetLetter("مصر", "س", "AR")).toBe(false);

    // Regression: words beginning with hamza+lam (ألمانيا / ألعاب / إلهام) MUST keep their starting أ!
    expect(normalizeLetterRushWord("ألمانيا", "AR")).toBe("المانيا");
    expect(wordStartsWithTargetLetter("ألمانيا", "أ", "AR")).toBe(true);
    expect(wordStartsWithTargetLetter("ألمانيا", "م", "AR")).toBe(false);
    expect(wordStartsWithTargetLetter("ألعاب", "أ", "AR")).toBe(true);
    expect(wordStartsWithTargetLetter("إلهام", "أ", "AR")).toBe(true);
    expect(wordStartsWithTargetLetter("«الأسد»!", "أ", "AR")).toBe(true);

    expect(wordStartsWithTargetLetter("The Tiger", "T", "EN")).toBe(true);
    expect(wordStartsWithTargetLetter("Apple", "T", "EN")).toBe(false);
  });

  it("scores unique words at full points (20), duplicates at half (10), and invalid/rejected at 0", () => {
    const result = scoreLetterRushRound({
      letter: "س",
      language: "AR",
      categoryIds: ["person", "animal", "country"],
      playerIds: ["p1", "p2", "p3"],
      answers: {
        p1: { person: "سعد", animal: "سمكة", country: "السعودية" },
        p2: { person: "سارة", animal: "السمكه", country: "سوريا" },
        p3: { person: "محمد", animal: "", country: "سويسرا" },
      },
      rejectedKeys: new Set(["p3:country"]), // Crowd Court rejected p3's country
      uniquePoints: 20,
      duplicatePoints: 10,
    });

    // p1: سعد (UNIQUE 20) + سمكة (DUP with p2 السمكه -> 10) + السعودية (UNIQUE 20) = 50
    expect(result.cells.p1.person.status).toBe("UNIQUE");
    expect(result.cells.p1.animal.status).toBe("DUPLICATE");
    expect(result.cells.p1.animal.points).toBe(10);
    expect(result.cells.p1.country.points).toBe(20);
    expect(result.roundTotals.p1).toBe(50);

    // p2: سارة (UNIQUE 20) + السمكه (DUP 10) + سوريا (UNIQUE 20) = 50
    expect(result.cells.p2.animal.status).toBe("DUPLICATE");
    expect(result.roundTotals.p2).toBe(50);

    // p3: محمد (INVALID_LETTER 0) + "" (EMPTY 0) + سويسرا (REJECTED 0) = 0
    expect(result.cells.p3.person.status).toBe("INVALID_LETTER");
    expect(result.cells.p3.animal.status).toBe("EMPTY");
    expect(result.cells.p3.country.status).toBe("REJECTED");
    expect(result.roundTotals.p3).toBe(0);
  });

  it("creates a Letter Rush room, finds it via unified /api/party/lookup, and lets logged-in & Guest players join via single QR", async () => {
    const hostLogin = await app.inject({
      method: "POST",
      url: "/api/auth/login",
      payload: { email: "player@mindloop.app", password: "MindLoop@2026" },
    });
    const hostToken = hostLogin.json().token;

    const createRes = await app.inject({
      method: "POST",
      url: "/api/arcade/letter-rush/rooms",
      headers: { Authorization: `Bearer ${hostToken}` },
      payload: {
        name: "سهرة إنسان حيوان نبات",
        language: "AR",
        totalRounds: 5,
        roundSeconds: 60,
        uniquePoints: 20,
        duplicatePoints: 10,
        categories: [
          { id: "person", nameAr: "إنسان", nameEn: "Person", emoji: "🧑" },
          { id: "animal", nameAr: "حيوان", nameEn: "Animal", emoji: "🦁" },
          { id: "country", nameAr: "بلاد", nameEn: "Country", emoji: "🌍" },
        ],
      },
    });
    expect(createRes.statusCode).toBe(201);
    const roomCode = createRes.json().room.roomCode as string;
    expect(roomCode.startsWith("LR")).toBe(true);

    // Unified lookup detects LETTER_RUSH automatically
    const lookupRes = await app.inject({
      method: "GET",
      url: `/api/party/lookup/${roomCode}`,
    });
    expect(lookupRes.statusCode).toBe(200);
    expect(lookupRes.json().gameType).toBe("LETTER_RUSH");

    // Authenticated player auto-joins with NO displayName needed (uses account name + avatar)
    const authJoin = await app.inject({
      method: "POST",
      url: `/api/arcade/letter-rush/rooms/${roomCode}/join`,
      headers: { Authorization: `Bearer ${hostToken}` },
      payload: {},
    });
    expect(authJoin.statusCode).toBe(201);
    expect(authJoin.json().join.isAuthenticated).toBe(true);
    expect(authJoin.json().join.avatarUrl).toBeTruthy();

    // Guest joins via same single QR with displayName + chosen preset avatar
    const guestJoin = await app.inject({
      method: "POST",
      url: `/api/arcade/letter-rush/rooms/${roomCode}/join`,
      payload: {
        displayName: "نورة الضيفة",
        avatarUrl: "/images/avatars/cat.svg",
      },
    });
    expect(guestJoin.statusCode).toBe(201);
    expect(guestJoin.json().join.displayName).toBe("نورة الضيفة");
    expect(guestJoin.json().join.avatarUrl).toBe("/images/avatars/cat.svg");
  });
});
