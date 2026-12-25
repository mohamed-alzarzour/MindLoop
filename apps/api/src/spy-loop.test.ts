import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import {
  SPY_ESCAPE_VOTE_POINTS,
  SPY_INSIDER_CATCH_POINTS,
  SPY_WORD_GUESS_POINTS,
  buildDiscussionPairs,
  scoreSpyRound,
} from "@mindloop/shared";
import { buildApp } from "./app.js";
import { prisma } from "./lib/prisma.js";
import { spyLoopManager } from "./realtime/spyLoopManager.js";

describe("MindLoop Party Hub — Spy / Imposter Loop (برا السالفة / الجاسوس)", () => {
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

  it("scores caught-spy, escaped-spy, and final word guess accurately and builds balanced Q&A pairs", () => {
    const pairs = buildDiscussionPairs(["p1", "p2", "p3", "p4"]);
    expect(pairs.length).toBe(4);
    expect(pairs.every((p) => p.askerId !== p.targetId)).toBe(true);

    // Scenario A: Spy escapes vote AND guesses the secret word -> +250 pts!
    const escapedAndGuessed = scoreSpyRound({
      playerIds: ["p1", "p2", "p3", "p4"],
      spyIds: ["p4"],
      votes: {
        p1: "p2",
        p2: "p3",
        p3: "p4", // p3 spotted spy -> +100
        p4: "p2",
      },
      secretWord: "شاورما",
      spyGuessedWord: "شاورما",
    });

    expect(escapedAndGuessed.voteTally.spyCaughtByMajority).toBe(false);
    expect(escapedAndGuessed.spyGuessedCorrectly).toBe(true);
    expect(escapedAndGuessed.playerRoundDeltas.p3).toBe(
      SPY_INSIDER_CATCH_POINTS
    );
    expect(escapedAndGuessed.playerRoundDeltas.p1).toBe(0);
    expect(escapedAndGuessed.playerRoundDeltas.p4).toBe(
      SPY_ESCAPE_VOTE_POINTS + SPY_WORD_GUESS_POINTS
    );

    // Scenario B: Spy caught by majority AND misses final word -> 0 pts for spy, +100 per detective
    const caughtAndMissed = scoreSpyRound({
      playerIds: ["p1", "p2", "p3", "p4"],
      spyIds: ["p4"],
      votes: {
        p1: "p4",
        p2: "p4",
        p3: "p4",
        p4: "p1",
      },
      secretWord: "شاورما",
      spyGuessedWord: "بيتزا",
    });
    expect(caughtAndMissed.voteTally.spyCaughtByMajority).toBe(true);
    expect(caughtAndMissed.playerRoundDeltas.p4).toBe(0);
    expect(caughtAndMissed.playerRoundDeltas.p1).toBe(100);
    expect(caughtAndMissed.playerRoundDeltas.p2).toBe(100);
    // Scenario C: 2-Spy mode scores each spy's escape & word guess independently!
    const twoSpyResult = scoreSpyRound({
      playerIds: ["p1", "p2", "p3", "p4", "p5"],
      spyIds: ["p4", "p5"],
      votes: {
        p1: "p4",
        p2: "p4",
        p3: "p4", // p4 caught (3 votes), p5 escaped (0 votes)!
        p4: "p1",
        p5: "p2",
      },
      secretWord: "شاورما",
      spyGuessedWord: "بيتزا",
      spyGuesses: { p4: "بيتزا", p5: "شاورما" },
    });
    expect(twoSpyResult.playerRoundDeltas.p4).toBe(0);
    expect(twoSpyResult.playerRoundDeltas.p5).toBe(
      SPY_ESCAPE_VOTE_POINTS + SPY_WORD_GUESS_POINTS
    );
  });

  it("enforces strict secret-word anti-cheat on TV & Spy phones and runs full round lifecycle", async () => {
    const login = await app.inject({
      method: "POST",
      url: "/api/auth/login",
      payload: { email: "player@mindloop.app", password: "MindLoop@2026" },
    });
    const hostToken = login.json().token as string;

    const createRes = await app.inject({
      method: "POST",
      url: "/api/arcade/spy-loop/rooms",
      headers: { Authorization: `Bearer ${hostToken}` },
      payload: {
        name: "اختبار برا السالفة",
        language: "AR",
        categoryId: "food",
        totalRounds: 1,
        spyCount: 1,
        discussionSeconds: 120,
        voteSeconds: 35,
        spyGuessSeconds: 25,
        showCategoryToSpy: true,
      },
    });
    expect(createRes.statusCode).toBe(201);
    const code = createRes.json().room.roomCode as string;
    expect(code.startsWith("SP")).toBe(true);

    // Unified party lookup detects SPY_LOOP
    const lookup = await app.inject({
      method: "GET",
      url: `/api/party/lookup/${code}`,
    });
    expect(lookup.statusCode).toBe(200);
    expect(lookup.json().gameType).toBe("SPY_LOOP");

    // Join 4 players (1 authenticated + 3 guests)
    const p1Res = await app.inject({
      method: "POST",
      url: `/api/arcade/spy-loop/rooms/${code}/join`,
      headers: { Authorization: `Bearer ${hostToken}` },
      payload: {},
    });
    const p2Res = await app.inject({
      method: "POST",
      url: `/api/arcade/spy-loop/rooms/${code}/join`,
      payload: { displayName: "رامي" },
    });

    const room = spyLoopManager.getRoom(code)!;
    // Must require at least 3 players!
    expect(() => spyLoopManager.startNextRound(room)).toThrow(/3/);

    const p3Res = await app.inject({
      method: "POST",
      url: `/api/arcade/spy-loop/rooms/${code}/join`,
      payload: { displayName: "نور" },
    });
    const p4Res = await app.inject({
      method: "POST",
      url: `/api/arcade/spy-loop/rooms/${code}/join`,
      payload: { displayName: "طارق" },
    });

    const ids = [
      p1Res.json().join.playerId as string,
      p2Res.json().join.playerId as string,
      p3Res.json().join.playerId as string,
      p4Res.json().join.playerId as string,
    ];

    // Start Round 1 -> SECRET_ROLES
    spyLoopManager.startNextRound(room);
    expect(room.phase).toBe("SECRET_ROLES");
    expect(room.spyIds.length).toBe(1);
    const spyId = room.spyIds[0];
    const insiderIds = ids.filter((id) => id !== spyId);
    const realSecretWord = room.currentWord!.secretWord;

    // STRICT ANTI-CHEAT CHECKS
    const tvView = spyLoopManager.serializeRoom(room);
    const spyView = spyLoopManager.serializeRoom(room, spyId);
    const insiderView = spyLoopManager.serializeRoom(room, insiderIds[0]);

    expect(tvView.secretWord).toBe("");
    expect(tvView.guessChoices.length).toBe(0);
    expect(tvView.mySecretCard).toBeNull();
    expect(tvView.players.every((p) => p.isSpy === false)).toBe(true);

    expect(spyView.mySecretCard?.role).toBe("SPY");
    expect(spyView.mySecretCard?.word).toBeNull(); // Spy NEVER sees the secret word!
    expect(spyView.mySecretCard?.categoryHint).toContain("أكلات");

    expect(insiderView.mySecretCard?.role).toBe("INSIDER");
    expect(insiderView.mySecretCard?.word).toBe(realSecretWord);

    // ANTI-CHEAT: Mid-round late joiner MUST NOT receive secretWord or spy card!
    const spectator = spyLoopManager.joinPlayer({
      roomCode: code,
      userId: null,
      displayName: "متأخر",
    });
    const lateView = spyLoopManager.serializeRoom(room, spectator.id);
    expect(lateView.mySecretCard).toBeNull();
    expect(lateView.secretWord).toBe("");
    room.players.delete(spectator.id);

    // ANTI-CHEAT: showCategoryToSpy=false MUST hide top-level category from Spy!
    room.settings.showCategoryToSpy = false;
    expect(spyLoopManager.serializeRoom(room, spyId).category).toBeNull();
    expect(spyLoopManager.serializeRoom(room, insiderIds[0]).category).not.toBeNull();
    room.settings.showCategoryToSpy = true;

    // All 4 players mark role ready -> auto-transitions to DISCUSSION
    for (const id of ids) {
      spyLoopManager.markRoleReady(room, id);
    }
    expect(room.phase).toBe("DISCUSSION");

    // Advance pair & open voting
    spyLoopManager.nextDiscussionPair(room);
    spyLoopManager.openVoting(room);
    expect(room.phase).toBe("VOTING");

    // Self-voting is rejected
    expect(() => spyLoopManager.submitVote(room, spyId, spyId)).toThrow(
      /نفسك|yourself/i
    );

    // All 3 insiders vote for the spy; spy votes for an insider -> auto-transitions to SPY_GUESS
    for (const iid of insiderIds) {
      spyLoopManager.submitVote(room, iid, spyId);
    }
    spyLoopManager.submitVote(room, spyId, insiderIds[0]);
    expect(room.phase).toBe("SPY_GUESS");

    // During SPY_GUESS: 8 choices visible, secretWord STILL hidden, insiders blocked from guessing
    const guessTvView = spyLoopManager.serializeRoom(room);
    expect(guessTvView.guessChoices.length).toBe(8);
    expect(guessTvView.guessChoices.includes(realSecretWord)).toBe(true);
    expect(guessTvView.secretWord).toBe("");
    expect(() =>
      spyLoopManager.submitSpyGuess(room, insiderIds[0], realSecretWord)
    ).toThrow(/Only the Spy/i);

    // Spy clutches the exact secret word -> ROUND_REVEAL
    spyLoopManager.submitSpyGuess(room, spyId, realSecretWord);
    expect(room.phase).toBe("ROUND_REVEAL");
    expect(spyLoopManager.serializeRoom(room).secretWord).toBe(realSecretWord);
    expect(room.players.get(spyId)!.totalScore).toBe(SPY_WORD_GUESS_POINTS);
    for (const iid of insiderIds) {
      expect(room.players.get(iid)!.totalScore).toBe(SPY_INSIDER_CATCH_POINTS);
      expect(room.players.get(iid)!.timesCaughtSpy).toBe(1);
    }

    // Advancing past final round finishes at GAME_OVER
    spyLoopManager.startNextRound(room);
    expect(room.phase).toBe("GAME_OVER");
  });
});
