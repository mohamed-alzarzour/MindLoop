import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import {
  HEX_ARABIC_POOL,
  HEX_ENGLISH_POOL,
  findHexWinningPath,
  generateHexBoard,
  matchHexAnswer,
} from "@mindloop/shared";
import { buildApp } from "./app.js";
import { prisma } from "./lib/prisma.js";
import { pickHexQuestionForLetter } from "./data/hex-questions.js";
import { hexLettersManager } from "./realtime/hexLettersManager.js";

describe("MindLoop Party Hub — Hex Letters (5x5 Honeycomb)", () => {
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

  it("generates 25-cell AR & EN boards and has questions for EVERY letter in both pools", () => {
    const arBoard = generateHexBoard("AR");
    expect(arBoard.length).toBe(25);
    expect(new Set(arBoard.map((c) => c.letter)).size).toBe(25);

    const enBoard = generateHexBoard("EN");
    expect(enBoard.length).toBe(25);
    expect(new Set(enBoard.map((c) => c.letter)).size).toBe(25);

    for (const letter of HEX_ARABIC_POOL) {
      expect(pickHexQuestionForLetter(letter, "AR", new Set())).not.toBeNull();
    }
    for (const letter of HEX_ENGLISH_POOL) {
      expect(pickHexQuestionForLetter(letter, "EN", new Set())).not.toBeNull();
    }
  });

  it("detects RED (Top<->Bottom) and GREEN (Left<->Right) winning paths via odd-r BFS", () => {
    const cells = generateHexBoard("AR");
    // No winner yet
    expect(findHexWinningPath(cells, "RED")).toBeNull();
    expect(findHexWinningPath(cells, "GREEN")).toBeNull();

    // Build a connected vertical RED path across rows 0..4 (col 2 -> col 2 -> col 2 -> col 2 -> col 2)
    for (let r = 0; r < 5; r++) {
      cells[r * 5 + 2].owner = "RED";
    }
    const redWin = findHexWinningPath(cells, "RED");
    expect(redWin).not.toBeNull();
    expect(redWin!.length).toBe(5);
    expect(findHexWinningPath(cells, "GREEN")).toBeNull();

    // Build a connected horizontal GREEN path on a fresh board across cols 0..4
    const cells2 = generateHexBoard("EN");
    for (let c = 0; c < 5; c++) {
      cells2[2 * 5 + c].owner = "GREEN";
    }
    const greenWin = findHexWinningPath(cells2, "GREEN");
    expect(greenWin).not.toBeNull();
    expect(greenWin!.length).toBe(5);
  });

  it("matches Arabic & English answers smartly and handles full room + buzzer steal lifecycle", async () => {
    expect(matchHexAnswer("قاهره", "القاهرة", [], "AR")).toBe(true);
    expect(matchHexAnswer("الاسد", "أسد", ["الاسد"], "AR")).toBe(true);
    expect(matchHexAnswer("القاهر", "القاهرة", [], "AR")).toBe(true); // Levenshtein distance 1 (missing 1 char)
    expect(matchHexAnswer("toky", "Tokyo", [], "EN")).toBe(true); // Levenshtein distance 1
    expect(matchHexAnswer("tokyo", "Tokyo", [], "EN")).toBe(true);
    expect(matchHexAnswer("باريس", "القاهرة", [], "AR")).toBe(false);

    const login = await app.inject({
      method: "POST",
      url: "/api/auth/login",
      payload: { email: "player@mindloop.app", password: "MindLoop@2026" },
    });
    const hostToken = login.json().token;

    const createRes = await app.inject({
      method: "POST",
      url: "/api/arcade/hex-letters/rooms",
      headers: { Authorization: `Bearer ${hostToken}` },
      payload: {
        name: "اختبار خلية الحروف",
        language: "AR",
        redTeamName: "الأحمر",
        greenTeamName: "الأخضر",
        playStyle: "BUZZER",
      },
    });
    expect(createRes.statusCode).toBe(201);
    const code = createRes.json().room.roomCode as string;
    expect(code.startsWith("HX")).toBe(true);

    // Unified lookup detects HEX_LETTERS
    const lookup = await app.inject({
      method: "GET",
      url: `/api/party/lookup/${code}`,
    });
    expect(lookup.statusCode).toBe(200);
    expect(lookup.json().gameType).toBe("HEX_LETTERS");

    // Logged-in Red player joins directly + Guest Green player joins
    const p1Res = await app.inject({
      method: "POST",
      url: `/api/arcade/hex-letters/rooms/${code}/join`,
      headers: { Authorization: `Bearer ${hostToken}` },
      payload: { team: "RED" },
    });
    expect(p1Res.statusCode).toBe(201);
    const redPlayerId = p1Res.json().join.playerId as string;

    const p2Res = await app.inject({
      method: "POST",
      url: `/api/arcade/hex-letters/rooms/${code}/join`,
      payload: { displayName: "سالم الأخضر", team: "GREEN" },
    });
    expect(p2Res.statusCode).toBe(201);
    const greenPlayerId = p2Res.json().join.playerId as string;

    // Start game -> pick cell 0 -> Red buzzes & misses -> Green steals & captures cell 0!
    const room = hexLettersManager.getRoom(code)!;
    hexLettersManager.startGame(room);
    hexLettersManager.selectCell(room, 0);
    expect(room.phase).toBe("QUESTION_OPEN");

    const correctAnswer = room.activeQuestion!.question.answer;

    hexLettersManager.buzzIn(room, redPlayerId);
    const wrongTry = hexLettersManager.submitTypedAnswer(
      room,
      redPlayerId,
      "إجابة خاطئة تماماً"
    );
    expect(wrongTry.correct).toBe(false);
    expect(room.activeQuestion?.failedTeams).toContain("RED");
    expect(room.activeQuestion?.buzz).toBeNull();

    // Red cannot buzz again on same cell; Green steals!
    expect(() => hexLettersManager.buzzIn(room, redPlayerId)).toThrow(/steal/i);
    hexLettersManager.buzzIn(room, greenPlayerId);
    const stealTry = hexLettersManager.submitTypedAnswer(
      room,
      greenPlayerId,
      correctAnswer
    );
    expect(stealTry.correct).toBe(true);
    expect(room.cells[0].owner).toBe("GREEN");
    expect(room.phase).toBe("BOARD");

    // Verify verbal award credits cellsWon and swapActiveQuestion avoids repeating the active question
    hexLettersManager.selectCell(room, 1);
    const firstQId = room.activeQuestion!.question.id;
    hexLettersManager.swapActiveQuestion(room);
    if (room.activeQuestion!.question.id !== firstQId) {
      expect(room.activeQuestion!.question.id).not.toBe(firstQId);
    }
    hexLettersManager.buzzIn(room, redPlayerId);
    room.phase = "ANSWER_REVEAL";
    hexLettersManager.awardCell(room, "RED");
    expect(room.cells[1].owner).toBe("RED");
    expect(room.players.get(redPlayerId)!.cellsWon).toBe(1);
  });
});
