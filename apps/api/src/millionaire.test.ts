import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import {
  computeFiftyFiftyRemovals,
  computeMillionaireSpeedBonus,
  generateAudiencePoll,
  getMillionaireLadder,
  getSafeHavenPayout,
} from "@mindloop/shared";
import { buildApp } from "./app.js";
import { prisma } from "./lib/prisma.js";
import { millionaireManager } from "./realtime/millionaireManager.js";

describe("MindLoop Party Hub — Millionaire Arena (من سيربح المليون الجماعي)", () => {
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

  it("builds valid 9/12/15 ladders, Safe Haven payouts, 50:50 removals, audience polls, and speed bonuses", () => {
    const ladder9 = getMillionaireLadder(9);
    const ladder12 = getMillionaireLadder(12);
    const ladder15 = getMillionaireLadder(15);

    expect(ladder9.length).toBe(9);
    expect(ladder12.length).toBe(12);
    expect(ladder15.length).toBe(15);
    expect(ladder12[11].prize).toBe(1000000);
    expect(ladder12.filter((s) => s.isSafeHaven).map((s) => s.stepNumber)).toEqual([
      4, 8,
    ]);

    expect(getSafeHavenPayout(12, 3)).toBe(0);
    expect(getSafeHavenPayout(12, 4)).toBe(5000);
    expect(getSafeHavenPayout(12, 7)).toBe(5000);
    expect(getSafeHavenPayout(12, 8)).toBe(100000);

    // 50:50 never removes the correct answer and always removes 2 distinct wrong choices
    for (let correct = 0; correct < 4; correct++) {
      const removed = computeFiftyFiftyRemovals(correct);
      expect(removed.length).toBe(2);
      expect(new Set(removed).size).toBe(2);
      expect(removed.includes(correct)).toBe(false);

      // Audience poll sums strictly to 100 and leaves removed choices at 0%
      const poll = generateAudiencePoll(correct, "MEDIUM", removed);
      expect(poll.reduce((a, b) => a + b, 0)).toBe(100);
      expect(poll[removed[0]]).toBe(0);
      expect(poll[removed[1]]).toBe(0);
    }

    // Speed bonus rewards faster responses
    const fast = computeMillionaireSpeedBonus(10000, 1500, 25);
    const slow = computeMillionaireSpeedBonus(10000, 22000, 25);
    expect(fast).toBeGreaterThan(slow);
  });

  it("enforces anti-cheat, private per-player lifelines, Walk Away, and Safe Haven payouts in SURVIVAL mode", async () => {
    const login = await app.inject({
      method: "POST",
      url: "/api/auth/login",
      payload: { email: "player@mindloop.app", password: "MindLoop@2026" },
    });
    const hostToken = login.json().token as string;

    // 9-rung ladder: Step 1 = $1,000, Step 2 = $2,000, Step 3 = $5,000 (Safe Haven!), Step 4 = $10,000
    const createRes = await app.inject({
      method: "POST",
      url: "/api/arcade/millionaire/rooms",
      headers: { Authorization: `Bearer ${hostToken}` },
      payload: {
        name: "اختبار المليون",
        language: "AR",
        mode: "SURVIVAL",
        totalQuestions: 9,
        questionSeconds: 25,
      },
    });
    expect(createRes.statusCode).toBe(201);
    const code = createRes.json().room.roomCode as string;
    expect(code.startsWith("ML")).toBe(true);

    // Unified party lookup detects MILLIONAIRE
    const lookup = await app.inject({
      method: "GET",
      url: `/api/party/lookup/${code}`,
    });
    expect(lookup.statusCode).toBe(200);
    expect(lookup.json().gameType).toBe("MILLIONAIRE");

    // 1 logged-in host joins directly + 2 guests
    const p1Res = await app.inject({
      method: "POST",
      url: `/api/arcade/millionaire/rooms/${code}/join`,
      headers: { Authorization: `Bearer ${hostToken}` },
      payload: {},
    });
    expect(p1Res.statusCode).toBe(201);
    expect(p1Res.json().join.isAuthenticated).toBe(true);

    const p2Res = await app.inject({
      method: "POST",
      url: `/api/arcade/millionaire/rooms/${code}/join`,
      payload: { displayName: "سالم" },
    });
    const p3Res = await app.inject({
      method: "POST",
      url: `/api/arcade/millionaire/rooms/${code}/join`,
      payload: { displayName: "منى" },
    });

    const p1Id = p1Res.json().join.playerId as string;
    const p2Id = p2Res.json().join.playerId as string;
    const p3Id = p3Res.json().join.playerId as string;
    const room = millionaireManager.getRoom(code)!;

    // Q1 ($1,000): Anti-cheat check
    millionaireManager.startNextQuestion(room);
    expect(room.phase).toBe("QUESTION_OPEN");

    const tvQ1 = millionaireManager.serializeRoom(room);
    expect(tvQ1.question?.correctIndex).toBeNull();
    expect(tvQ1.question?.explanation).toBe("");
    expect(tvQ1.myLifelineState).toBeNull();

    // p1 uses ASK_AUDIENCE first, THEN FIFTY_FIFTY -> poll MUST re-normalize so eliminated options drop to 0% and sum=100!
    millionaireManager.useLifeline(room, p1Id, "ASK_AUDIENCE");
    millionaireManager.useLifeline(room, p1Id, "FIFTY_FIFTY");
    millionaireManager.useLifeline(room, p1Id, "PHONE_FRIEND");

    const p1View = millionaireManager.serializeRoom(room, p1Id);
    const p2View = millionaireManager.serializeRoom(room, p2Id);
    expect(p1View.myLifelineState?.eliminatedOptions.length).toBe(2);
    expect(p1View.myLifelineState?.audiencePoll?.reduce((a, b) => a + b, 0)).toBe(
      100
    );
    for (const elimIdx of p1View.myLifelineState!.eliminatedOptions) {
      expect(p1View.myLifelineState?.audiencePoll?.[elimIdx]).toBe(0);
    }
    expect((p1View.myLifelineState?.friendTip || "").length).toBeGreaterThan(5);
    expect(p2View.myLifelineState?.eliminatedOptions.length).toBe(0);
    expect(p2View.myLifelineState?.audiencePoll).toBeNull();
    expect(p2View.myLifelineState?.friendTip).toBeNull();

    // Cannot reuse a spent lifeline or pick a 50:50 eliminated choice
    expect(() =>
      millionaireManager.useLifeline(room, p1Id, "FIFTY_FIFTY")
    ).toThrow(/already used/i);
    const removedIdx = p1View.myLifelineState!.eliminatedOptions[0];
    expect(() =>
      millionaireManager.submitAnswer(room, p1Id, removedIdx)
    ).toThrow(/eliminated/i);

    // Q1 answers: p1 & p2 correct ($1,000), p3 wrong (eliminated at $0)
    const q1Correct = room.currentQuestion!.correctIndex;
    const q1Wrong = (q1Correct + 1) % 4;
    millionaireManager.submitAnswer(room, p1Id, q1Correct);
    millionaireManager.submitAnswer(room, p2Id, q1Correct);
    millionaireManager.submitAnswer(room, p3Id, q1Wrong);

    expect(room.phase).toBe("REVEAL");
    expect(room.players.get(p1Id)!.prizeMoney).toBe(1000);
    expect(room.players.get(p2Id)!.prizeMoney).toBe(1000);
    expect(room.players.get(p3Id)!.prizeMoney).toBe(0);
    expect(room.players.get(p3Id)!.status).toBe("ELIMINATED");

    // Q2 ($2,000): p2 Walks Away keeping $1,000, p1 answers right ($2,000)
    millionaireManager.startNextQuestion(room);
    millionaireManager.walkAway(room, p2Id);
    expect(room.players.get(p2Id)!.status).toBe("WALKED_AWAY");
    expect(room.players.get(p2Id)!.prizeMoney).toBe(1000);

    millionaireManager.submitAnswer(room, p1Id, room.currentQuestion!.correctIndex);
    expect(room.phase).toBe("REVEAL");
    expect(room.players.get(p1Id)!.prizeMoney).toBe(2000);

    // Q3 ($5,000 — SAFE HAVEN!): p1 answers right
    millionaireManager.startNextQuestion(room);
    millionaireManager.submitAnswer(room, p1Id, room.currentQuestion!.correctIndex);
    expect(room.players.get(p1Id)!.prizeMoney).toBe(5000);

    // Q4 ($10,000): p1 answers wrong -> drops back to Safe Haven $5,000 & eliminated!
    millionaireManager.startNextQuestion(room);
    const q4Wrong = (room.currentQuestion!.correctIndex + 1) % 4;
    millionaireManager.submitAnswer(room, p1Id, q4Wrong);
    expect(room.phase).toBe("REVEAL");
    expect(room.players.get(p1Id)!.status).toBe("ELIMINATED");
    expect(room.players.get(p1Id)!.prizeMoney).toBe(5000);

    // Next step transitions straight to GAME_OVER because 0 active players remain
    millionaireManager.startNextQuestion(room);
    expect(room.phase).toBe("GAME_OVER");
    const finalState = millionaireManager.serializeRoom(room);
    expect(finalState.players[0].id).toBe(p1Id);
    expect(finalState.players[0].prizeMoney).toBe(5000);
    expect(finalState.players[1].id).toBe(p2Id);
    expect(finalState.players[1].prizeMoney).toBe(1000);
    expect(finalState.players[2].id).toBe(p3Id);
    expect(finalState.players[2].prizeMoney).toBe(0);

    // Joining a finished GAME_OVER room MUST be rejected!
    expect(() =>
      millionaireManager.joinPlayer({
        roomCode: code,
        userId: null,
        displayName: "متأخر",
      })
    ).toThrow("GAME_ALREADY_OVER");
  });

  it("keeps players ACTIVE after wrong answers in PARTY_POINTS mode", () => {
    const room = millionaireManager.createRoom("host-1", {
      name: "سباق الشلة",
      language: "EN",
      mode: "PARTY_POINTS",
      totalQuestions: 9,
      questionSeconds: 20,
    });
    const p1 = millionaireManager.joinPlayer({
      roomCode: room.roomCode,
      userId: "host-1",
      displayName: "Alex",
    });

    millionaireManager.startNextQuestion(room);
    const wrongIdx = (room.currentQuestion!.correctIndex + 1) % 4;
    millionaireManager.submitAnswer(room, p1.id, wrongIdx);

    expect(room.phase).toBe("REVEAL");
    expect(p1.status).toBe("ACTIVE"); // Never eliminated in PARTY_POINTS!
    expect(p1.prizeMoney).toBe(0);

    // Next question opens smoothly and correct answer adds rung cash + speed bonus
    millionaireManager.startNextQuestion(room);
    expect(room.phase).toBe("QUESTION_OPEN");
    millionaireManager.submitAnswer(room, p1.id, room.currentQuestion!.correctIndex);
    expect(p1.prizeMoney).toBeGreaterThanOrEqual(2000);
  });
});
