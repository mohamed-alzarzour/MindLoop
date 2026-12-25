import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import {
  generateCodenamesBoard,
  validateCodenamesClue,
} from "@mindloop/shared";
import { buildApp } from "./app.js";
import { prisma } from "./lib/prisma.js";
import {
  CODENAMES_WORDS_AR,
  CODENAMES_WORDS_EN,
} from "./data/codenames-words.js";
import { codenamesManager } from "./realtime/codenamesManager.js";

describe("MindLoop Party Hub — Codenames Live (الأسماء السرية)", () => {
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

  it("deals exact 9/8/7/1 agent distribution and blocks illegal board-word clues", () => {
    const { cards, startingTeam } = generateCodenamesBoard(
      CODENAMES_WORDS_AR,
      "RED"
    );
    expect(cards.length).toBe(25);
    expect(new Set(cards.map((c) => c.word)).size).toBe(25);
    expect(startingTeam).toBe("RED");
    expect(cards.filter((c) => c.role === "RED").length).toBe(9);
    expect(cards.filter((c) => c.role === "BLUE").length).toBe(8);
    expect(cards.filter((c) => c.role === "NEUTRAL").length).toBe(7);
    expect(cards.filter((c) => c.role === "ASSASSIN").length).toBe(1);

    // Block multi-word clue
    expect(
      validateCodenamesClue({ clueWord: "كلمتان هنا", cards, language: "AR" }).ok
    ).toBe(false);

    // Block exact unrevealed board word
    const firstWord = cards[0].word;
    expect(
      validateCodenamesClue({ clueWord: firstWord, cards, language: "AR" }).ok
    ).toBe(false);

    // Block cross-language Arabic clue inside an English game!
    const enCards = generateCodenamesBoard(CODENAMES_WORDS_EN, "BLUE").cards;
    expect(
      validateCodenamesClue({
        clueWord: "مغامر",
        cards: enCards,
        language: "EN",
      }).ok
    ).toBe(false);

    // Allow clean unrelated clue word in matching language
    expect(
      validateCodenamesClue({
        clueWord: "Adventure",
        cards: enCards,
        language: "EN",
      }).ok
    ).toBe(true);
  });

  it("enforces strict anti-cheat (HIDDEN on TV & Operatives, true secret map ONLY for Spymasters) and Assassin instant loss", async () => {
    const login = await app.inject({
      method: "POST",
      url: "/api/auth/login",
      payload: { email: "player@mindloop.app", password: "MindLoop@2026" },
    });
    const hostToken = login.json().token;

    const createRes = await app.inject({
      method: "POST",
      url: "/api/arcade/codenames/rooms",
      headers: { Authorization: `Bearer ${hostToken}` },
      payload: {
        name: "اختبار كود نيمز",
        language: "AR",
        redTeamName: "الأحمر",
        blueTeamName: "الأزرق",
        turnSeconds: 90,
      },
    });
    expect(createRes.statusCode).toBe(201);
    const code = createRes.json().room.roomCode as string;
    expect(code.startsWith("CN")).toBe(true);

    // Public create response must NEVER leak card colors!
    expect(
      createRes.json().room.cards.every((c: { role: string }) => c.role === "HIDDEN")
    ).toBe(true);

    // Unified lookup detects CODENAMES
    const lookup = await app.inject({
      method: "GET",
      url: `/api/party/lookup/${code}`,
    });
    expect(lookup.statusCode).toBe(200);
    expect(lookup.json().gameType).toBe("CODENAMES");

    // Join 4 players: Red Spymaster, Red Operative, Blue Spymaster, Blue Operative
    const redSpyRes = await app.inject({
      method: "POST",
      url: `/api/arcade/codenames/rooms/${code}/join`,
      headers: { Authorization: `Bearer ${hostToken}` },
      payload: { team: "RED", role: "SPYMASTER" },
    });
    const redOpRes = await app.inject({
      method: "POST",
      url: `/api/arcade/codenames/rooms/${code}/join`,
      payload: { displayName: "عميل أحمر", team: "RED", role: "OPERATIVE" },
    });
    const blueSpyRes = await app.inject({
      method: "POST",
      url: `/api/arcade/codenames/rooms/${code}/join`,
      payload: { displayName: "قائد أزرق", team: "BLUE", role: "SPYMASTER" },
    });
    const blueOpRes = await app.inject({
      method: "POST",
      url: `/api/arcade/codenames/rooms/${code}/join`,
      payload: { displayName: "عميل أزرق", team: "BLUE", role: "OPERATIVE" },
    });

    const room = codenamesManager.getRoom(code)!;
    const redSpy = room.players.get(redSpyRes.json().join.playerId)!;
    const redOp = room.players.get(redOpRes.json().join.playerId)!;
    const blueSpy = room.players.get(blueSpyRes.json().join.playerId)!;
    const blueOp = room.players.get(blueOpRes.json().join.playerId)!;

    // ANTI-CHEAT IN LOBBY: Even Spymasters MUST NOT see card roles before startGame!
    const lobbySpyView = codenamesManager.serializeRoom(room, redSpy);
    expect(lobbySpyView.canSeeSecretMap).toBe(false);
    expect(lobbySpyView.cards.every((c) => c.role === "HIDDEN")).toBe(true);

    room.startingTeam = "RED";
    codenamesManager.startGame(room);

    // Anti-cheat projection verification!
    const tvView = codenamesManager.serializeRoom(room, null);
    const opView = codenamesManager.serializeRoom(room, redOp);
    const spyView = codenamesManager.serializeRoom(room, redSpy);

    expect(tvView.canSeeSecretMap).toBe(false);
    expect(tvView.cards.every((c) => c.role === "HIDDEN")).toBe(true);
    expect(opView.canSeeSecretMap).toBe(false);
    expect(opView.cards.every((c) => c.role === "HIDDEN")).toBe(true);
    expect(spyView.canSeeSecretMap).toBe(true);
    expect(spyView.cards.some((c) => c.role === "ASSASSIN")).toBe(true);

    // Operative cannot give clues; Red Spymaster gives valid clue
    expect(() =>
      codenamesManager.giveClue(room, redOp.id, "اختبار", 2)
    ).toThrow(/Spymaster/i);
    codenamesManager.giveClue(room, redSpy.id, "إشارة", 2);
    expect(room.phase).toBe("GUESSING");
    expect(room.guessesRemaining).toBe(3); // 2 + 1 bonus!

    // Red Operative reveals a RED card -> stays RED's turn
    const redCard = room.cards.find((c) => c.role === "RED")!;
    codenamesManager.revealCard(room, redOp.id, redCard.index);
    expect(room.phase).toBe("GUESSING");
    expect(room.currentTurnTeam).toBe("RED");
    expect(room.guessesRemaining).toBe(2);

    // Red Operative reveals a NEUTRAL card -> turn flips to BLUE
    const neutralCard = room.cards.find((c) => c.role === "NEUTRAL")!;
    codenamesManager.revealCard(room, redOp.id, neutralCard.index);
    expect(room.phase).toBe("CLUE");
    expect(room.currentTurnTeam).toBe("BLUE");

    // Emergency Spymaster handoff when Spymaster is offline
    blueSpy.isConnected = false;
    blueOp.isConnected = true;
    codenamesManager.claimDisconnectedSpymaster(room, blueOp.id);
    expect(blueOp.role).toBe("SPYMASTER");
    expect(blueSpy.role).toBe("OPERATIVE");

    // Blue (now blueOp as sole Spymaster with blueSpy offline) gives clue -> hits ASSASSIN -> RED wins immediately!
    codenamesManager.giveClue(room, blueOp.id, "مهمة", 1);
    const assassinCard = room.cards.find((c) => c.role === "ASSASSIN")!;
    codenamesManager.revealCard(room, blueOp.id, assassinCard.index);
    expect(room.phase).toBe("GAME_OVER");
    expect(room.winnerTeam).toBe("RED");
    expect(room.winReason).toBe("ASSASSIN_HIT");
  });
});
