import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import {
  BLUFF_FOOL_BASE_POINTS,
  BLUFF_TRUTH_BASE_POINTS,
  buildBluffOptions,
  lieMatchesRealTruth,
  scoreBluffRound,
} from "@mindloop/shared";
import { buildApp } from "./app.js";
import { prisma } from "./lib/prisma.js";
import { bluffLoopManager } from "./realtime/bluffLoopManager.js";

describe("MindLoop Party Hub — Bluff Loop (الفخ / الكذّاب)", () => {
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

  it("detects accidental truth matches, merges duplicate lies, and scores normal + 2x final rounds", () => {
    // 1. Arabic & English truth-collision detection
    expect(
      lieMatchesRealTruth({
        lieText: "الأسد",
        truthText: "أسد",
        acceptedTruths: ["اسد"],
        language: "AR",
      })
    ).toBe(true);

    expect(
      lieMatchesRealTruth({
        lieText: "القمر",
        truthText: "الشمس",
        acceptedTruths: ["شمس"],
        language: "AR",
      })
    ).toBe(false);

    expect(
      lieMatchesRealTruth({
        lieText: "The Octopus!",
        truthText: "octopus",
        acceptedTruths: [],
        language: "EN",
      })
    ).toBe(true);

    // 2. Option builder: merges normalized duplicate player lies & adds fallback decoys up to 4
    const options = buildBluffOptions({
      truthText: "قلب الأخطبوط",
      language: "AR",
      playerLies: {
        p1: "الأسد",
        p2: "اسد", // Duplicate after Arabic normalization!
      },
      fallbackDecoys: ["الحوت الأزرق", "الدلفين", "النمر"],
    });

    expect(options.length).toBe(4);
    const truthOpt = options.find((o) => o.isTruth);
    expect(truthOpt?.id).toBe("opt-truth");

    const mergedLie = options.find((o) => o.authorPlayerIds.includes("p1"));
    expect(mergedLie).toBeDefined();
    expect(mergedLie!.authorPlayerIds).toEqual(["p1", "p2"]);
    expect(options.filter((o) => o.isDecoyBot).length).toBe(2);

    // 3. Normal round scoring (+500 truth, +250 per fooled victim shared by merged authors)
    const normalScore = scoreBluffRound({
      options,
      votes: {
        p1: truthOpt!.id, // spots truth -> +500
        p3: mergedLie!.id, // fooled by p1+p2 -> p1 & p2 each get +250
      },
      playerNames: { p1: "أحمد", p2: "سارة", p3: "خالد" },
      isFinalDouble: false,
    });

    expect(normalScore.multiplier).toBe(1);
    expect(normalScore.playerRoundDeltas.p1).toBe(
      BLUFF_TRUTH_BASE_POINTS + BLUFF_FOOL_BASE_POINTS
    );
    expect(normalScore.playerRoundDeltas.p2).toBe(BLUFF_FOOL_BASE_POINTS);
    expect(normalScore.playerRoundDeltas.p3).toBe(0);
    expect(normalScore.fooledCountDelta.p1).toBe(1);
    expect(normalScore.fooledCountDelta.p2).toBe(1);
    expect(normalScore.foundTruthIds).toEqual(["p1"]);
    // Real truth is placed last in reveal order for maximum suspense
    expect(normalScore.options[normalScore.options.length - 1].isTruth).toBe(
      true
    );

    // 4. Final round 2x multiplier (+1000 truth, +500 per fooled victim)
    const doubleScore = scoreBluffRound({
      options,
      votes: {
        p1: truthOpt!.id,
        p3: mergedLie!.id,
      },
      playerNames: { p1: "أحمد", p2: "سارة", p3: "خالد" },
      isFinalDouble: true,
    });

    expect(doubleScore.multiplier).toBe(2);
    expect(doubleScore.truthPoints).toBe(1000);
    expect(doubleScore.foolPointsPerVictim).toBe(500);
    expect(doubleScore.playerRoundDeltas.p1).toBe(1500);
    expect(doubleScore.playerRoundDeltas.p2).toBe(500);
  });

  it("runs full Bluff Loop REST + Manager lifecycle with anti-cheat truth hiding, MATCHED_TRUTH guard, own-lie vote block, and 2x final round", async () => {
    const login = await app.inject({
      method: "POST",
      url: "/api/auth/login",
      payload: { email: "player@mindloop.app", password: "MindLoop@2026" },
    });
    const hostToken = login.json().token as string;

    const createRes = await app.inject({
      method: "POST",
      url: "/api/arcade/bluff-loop/rooms",
      headers: { Authorization: `Bearer ${hostToken}` },
      payload: {
        name: "سهرة اختبار الفخ",
        language: "AR",
        totalRounds: 2,
        writeSeconds: 45,
        voteSeconds: 30,
        doubleFinalRound: true,
      },
    });
    expect(createRes.statusCode).toBe(201);
    const code = createRes.json().room.roomCode as string;
    expect(code.startsWith("BF")).toBe(true);

    // Unified party lookup detects BLUFF_LOOP
    const lookup = await app.inject({
      method: "GET",
      url: `/api/party/lookup/${code}`,
    });
    expect(lookup.statusCode).toBe(200);
    expect(lookup.json().gameType).toBe("BLUFF_LOOP");

    // 1 logged-in player joins directly (empty payload uses account profile) + 2 guests
    const p1Res = await app.inject({
      method: "POST",
      url: `/api/arcade/bluff-loop/rooms/${code}/join`,
      headers: { Authorization: `Bearer ${hostToken}` },
      payload: {},
    });
    expect(p1Res.statusCode).toBe(201);
    expect(p1Res.json().join.isAuthenticated).toBe(true);

    const p2Res = await app.inject({
      method: "POST",
      url: `/api/arcade/bluff-loop/rooms/${code}/join`,
      payload: { displayName: "رامي" },
    });
    expect(p2Res.statusCode).toBe(201);

    const p3Res = await app.inject({
      method: "POST",
      url: `/api/arcade/bluff-loop/rooms/${code}/join`,
      payload: { displayName: "ليلى" },
    });
    expect(p3Res.statusCode).toBe(201);

    const p1Id = p1Res.json().join.playerId as string;
    const p2Id = p2Res.json().join.playerId as string;
    const p3Id = p3Res.json().join.playerId as string;

    const room = bluffLoopManager.getRoom(code)!;
    expect(room.players.size).toBe(3);

    // Start Round 1 (WRITING_LIES)
    bluffLoopManager.startNextRound(room);
    expect(room.phase).toBe("WRITING_LIES");
    expect(room.currentRound).toBe(1);
    expect(room.currentPrompt).not.toBeNull();

    // Anti-cheat during WRITING_LIES: serialized truth & funFact MUST be empty
    const tvWritingView = bluffLoopManager.serializeRoom(room);
    expect(tvWritingView.prompt?.truth).toBe("");
    expect(tvWritingView.prompt?.funFact).toBe("");
    expect(tvWritingView.revealSummary).toBeNull();

    // Typing the real truth must throw MATCHED_TRUTH; punctuation-only lie rejected
    const realTruth = room.currentPrompt!.truth;
    expect(() => bluffLoopManager.submitLie(room, p1Id, realTruth)).toThrow(
      "MATCHED_TRUTH"
    );
    expect(() => bluffLoopManager.submitLie(room, p1Id, "!!!")).toThrow();

    // Decoy helper suggests a non-empty decoy
    const decoy = bluffLoopManager.getSuggestedDecoy(room, p1Id);
    expect(decoy.length).toBeGreaterThan(1);

    // All 3 players submit unique lies -> auto-transitions to VOTING
    bluffLoopManager.submitLie(room, p1Id, "كذبة أولى مقنعة جداً");
    expect(room.phase).toBe("WRITING_LIES");
    bluffLoopManager.submitLie(room, p2Id, "كذبة ثانية غريبة");
    expect(room.phase).toBe("WRITING_LIES");
    bluffLoopManager.submitLie(room, p3Id, "كذبة ثالثة مستحيلة");
    expect(room.phase).toBe("VOTING");

    // Anti-cheat during VOTING: truth stays hidden, isMine ONLY marks each player's own lie
    const tvVoteView = bluffLoopManager.serializeRoom(room);
    const p1VoteView = bluffLoopManager.serializeRoom(room, p1Id);
    const p2VoteView = bluffLoopManager.serializeRoom(room, p2Id);

    expect(tvVoteView.prompt?.truth).toBe("");
    expect(tvVoteView.revealSummary).toBeNull();
    expect(tvVoteView.votingOptions.every((o) => o.isMine === false)).toBe(true);
    expect(p1VoteView.votingOptions.filter((o) => o.isMine).length).toBe(1);
    expect(p2VoteView.votingOptions.filter((o) => o.isMine).length).toBe(1);

    const p1OwnOpt = p1VoteView.votingOptions.find((o) => o.isMine)!;
    const p2OwnOpt = p2VoteView.votingOptions.find((o) => o.isMine)!;
    const truthOption = room.options.find((o) => o.isTruth)!;

    // Voting for own lie MUST be rejected; suggestDecoy returns empty outside WRITING_LIES
    expect(() => bluffLoopManager.submitVote(room, p1Id, p1OwnOpt.id)).toThrow(
      /لا يمكنك التصويت|cannot vote/i
    );
    expect(bluffLoopManager.getSuggestedDecoy(room, p1Id)).toBe("");

    // Anti-cheat: mid-VOTING late joiner CANNOT vote in this running round!
    const lateJoiner = bluffLoopManager.joinPlayer({
      roomCode: code,
      userId: null,
      displayName: "متطفل",
    });
    expect(() =>
      bluffLoopManager.submitVote(room, lateJoiner.id, truthOption.id)
    ).toThrow();
    room.players.delete(lateJoiner.id);

    // p1 votes for truth (+500), p2 votes for p1's lie (p1 gets +250), p3 votes for p2's lie (p2 gets +250)
    bluffLoopManager.submitVote(room, p1Id, truthOption.id);
    bluffLoopManager.submitVote(room, p2Id, p1OwnOpt.id);
    bluffLoopManager.submitVote(room, p3Id, p2OwnOpt.id);

    // Auto-transitions to REVEAL!
    expect(room.phase).toBe("REVEAL");
    expect(room.revealSummary).not.toBeNull();

    const revealView = bluffLoopManager.serializeRoom(room);
    expect(revealView.prompt?.truth).toBe(realTruth);
    expect(revealView.prompt?.funFact.length).toBeGreaterThan(0);

    expect(room.players.get(p1Id)!.totalScore).toBe(750);
    expect(room.players.get(p1Id)!.totalTruthsFound).toBe(1);
    expect(room.players.get(p1Id)!.totalFooledCount).toBe(1);
    expect(room.players.get(p2Id)!.totalScore).toBe(250);
    expect(room.players.get(p2Id)!.totalFooledCount).toBe(1);
    expect(room.players.get(p3Id)!.totalScore).toBe(0);

    // Start Final Round 2 (2x double points!)
    bluffLoopManager.startNextRound(room);
    expect(room.currentRound).toBe(2);
    expect(bluffLoopManager.serializeRoom(room).isFinalDouble).toBe(true);

    bluffLoopManager.submitLie(room, p1Id, "اختراع جولة أخيرة 1");
    bluffLoopManager.submitLie(room, p2Id, "اختراع جولة أخيرة 2");
    bluffLoopManager.submitLie(room, p3Id, "اختراع جولة أخيرة 3");
    expect(room.phase).toBe("VOTING");

    const r2Truth = room.options.find((o) => o.isTruth)!;
    const r2P3Lie = room.options.find((o) => o.authorPlayerIds.includes(p3Id))!;
    bluffLoopManager.submitVote(room, p3Id, r2Truth.id); // +1000
    bluffLoopManager.submitVote(room, p1Id, r2P3Lie.id); // p3 +500
    bluffLoopManager.submitVote(room, p2Id, r2P3Lie.id); // p3 +500

    expect(room.phase).toBe("REVEAL");
    expect(room.players.get(p3Id)!.totalScore).toBe(2000);
    expect(room.players.get(p3Id)!.totalFooledCount).toBe(2);

    // Advancing past final round ends the game (GAME_OVER)
    bluffLoopManager.startNextRound(room);
    expect(room.phase).toBe("GAME_OVER");
  });
});
