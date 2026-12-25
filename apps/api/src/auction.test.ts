import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import {
  AUCTION_POINTS_PER_ITEM,
  matchesAuctionExample,
  scoreAuctionRound,
} from "@mindloop/shared";
import { buildApp } from "./app.js";
import { prisma } from "./lib/prisma.js";
import { auctionManager } from "./realtime/auctionManager.js";

describe("MindLoop Party Hub — Top 10 Auction (تحدي المزايدة / عدّد لي)", () => {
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

  it("scores delivered bids vs busted bids fairly and auto-matches normalized examples while blocking duplicates", () => {
    const win = scoreAuctionRound({
      teamIds: ["team-1", "team-2"],
      bidderTeamId: "team-1",
      targetBid: 7,
      acceptedCount: 7,
    });
    expect(win.succeeded).toBe(true);
    expect(win.teamDeltas["team-1"]).toBe(7 * AUCTION_POINTS_PER_ITEM);
    expect(win.teamDeltas["team-2"]).toBe(0);

    const bust3Teams = scoreAuctionRound({
      teamIds: ["team-1", "team-2", "team-3"],
      bidderTeamId: "team-1",
      targetBid: 8,
      acceptedCount: 5,
    });
    expect(bust3Teams.succeeded).toBe(false);
    expect(bust3Teams.teamDeltas["team-1"]).toBe(0);
    expect(bust3Teams.teamDeltas["team-2"]).toBe(400);
    expect(bust3Teams.teamDeltas["team-3"]).toBe(400);

    // Normalized matching + duplicate prevention
    expect(
      matchesAuctionExample({
        text: "مغرب",
        examples: ["مصر", "المغرب", "تونس"],
        alreadyNamed: [],
        language: "AR",
      })
    ).toEqual({ isDuplicate: false, autoMatched: true });

    expect(
      matchesAuctionExample({
        text: "المغرب",
        examples: ["مصر", "المغرب", "تونس"],
        alreadyNamed: ["مغرب"],
        language: "AR",
      })
    ).toEqual({ isDuplicate: true, autoMatched: false });
  });

  it("runs full Bidding -> Naming (auto-match, referee review, cheat-sheet anti-cheat) -> Round Reveal -> Bust -> Game Over flow", async () => {
    const login = await app.inject({
      method: "POST",
      url: "/api/auth/login",
      payload: { email: "player@mindloop.app", password: "MindLoop@2026" },
    });
    const hostToken = login.json().token as string;

    const createRes = await app.inject({
      method: "POST",
      url: "/api/arcade/auction/rooms",
      headers: { Authorization: `Bearer ${hostToken}` },
      payload: {
        name: "اختبار المزايدة",
        language: "AR",
        teamCount: 2,
        teamNames: ["الصقور", "النمور"],
        totalRounds: 2,
        namingSeconds: 30,
        minBid: 3,
        maxBid: 15,
      },
    });
    expect(createRes.statusCode).toBe(201);
    const code = createRes.json().room.roomCode as string;
    expect(code.startsWith("AU")).toBe(true);

    // Unified party lookup detects TOP_TEN_AUCTION
    const lookup = await app.inject({
      method: "GET",
      url: `/api/party/lookup/${code}`,
    });
    expect(lookup.statusCode).toBe(200);
    expect(lookup.json().gameType).toBe("TOP_TEN_AUCTION");

    // Join 1 player on team-1 (authenticated) and 1 player on team-2 (guest)
    const p1Res = await app.inject({
      method: "POST",
      url: `/api/arcade/auction/rooms/${code}/join`,
      headers: { Authorization: `Bearer ${hostToken}` },
      payload: { teamId: "team-1" },
    });
    const p2Res = await app.inject({
      method: "POST",
      url: `/api/arcade/auction/rooms/${code}/join`,
      payload: { displayName: "رامي", teamId: "team-2" },
    });

    const p1Id = p1Res.json().join.playerId as string;
    const p2Id = p2Res.json().join.playerId as string;
    const room = auctionManager.getRoom(code)!;

    // ROUND 1: BIDDING
    auctionManager.startNextRound(room);
    expect(room.phase).toBe("BIDDING");
    expect(room.teams[room.currentTurnTeamIndex].id).toBe("team-1");

    // Passing before opening bid MUST fail
    expect(() => auctionManager.passBid(room, "team-1")).toThrow(
      /لا يمكن الانسحاب|opening team/i
    );

    // Team 1 bids 3 -> Team 2 raises to 4 -> Team 1 passes -> enters NAMING!
    auctionManager.placeBid(room, "team-1", 3);
    auctionManager.placeBid(room, "team-2", 4);
    auctionManager.passBid(room, "team-1");

    expect(room.phase).toBe("NAMING");
    expect(room.highestBidderTeamId).toBe("team-2");
    expect(room.highestBid).toBe(4);

    // Anti-cheat: cheat-sheet examples visible ONLY on opposing referee phone (p1), hidden on TV & bidder (p2)!
    const tvNaming = auctionManager.serializeRoom(room);
    const bidderNaming = auctionManager.serializeRoom(room, p2Id);
    const refereeNaming = auctionManager.serializeRoom(room, p1Id);

    expect(tvNaming.topic?.examples.length).toBe(0);
    expect(bidderNaming.topic?.examples.length).toBe(0);
    expect((refereeNaming.topic?.examples.length || 0)).toBeGreaterThan(5);

    // ANTI-CHEAT: Mid-game team switch is blocked & late joiner does NOT get referee cheat-sheet!
    auctionManager.switchTeam(room, p2Id, "team-1");
    expect(room.players.get(p2Id)!.teamId).toBe("team-2");
    const lateSpy = auctionManager.joinPlayer({
      roomCode: code,
      userId: null,
      displayName: "جاسوس",
      teamId: "team-1",
    });
    expect(auctionManager.serializeRoom(room, lateSpy.id).topic?.examples.length).toBe(0);
    room.players.delete(lateSpy.id);

    // Team 2 submits an example word -> auto-accepted (1/4)!
    const firstExample = room.currentTopic!.examples[0];
    const autoRes = auctionManager.submitTypedItem(room, p2Id, firstExample);
    expect(autoRes.status).toBe("ACCEPTED");
    expect(room.acceptedCount).toBe(1);

    // Submitting duplicate throws
    expect(() =>
      auctionManager.submitTypedItem(room, p2Id, firstExample)
    ).toThrow(/مسبقاً|Already named/i);

    // Custom entry goes PENDING, then referee approves -> 2/4
    const customRes = auctionManager.submitTypedItem(room, p2Id, "إجابة إضافية صحيحة");
    expect(customRes.status).toBe("PENDING");
    const pendingEntry = room.namedEntries.find((e) => e.status === "PENDING")!;
    auctionManager.reviewPendingItem(room, pendingEntry.id, true);
    expect(room.acceptedCount).toBe(2);

    // Verbal +1 then -1 undo keeps acceptedCount & namedEntries in sync!
    auctionManager.incrementAccepted(room);
    expect(room.acceptedCount).toBe(3);
    auctionManager.decrementAccepted(room);
    expect(room.acceptedCount).toBe(2);

    // Verbal +1 twice reaches 4/4 -> instant ROUND_REVEAL! Team 2 earns +400!
    auctionManager.incrementAccepted(room);
    auctionManager.incrementAccepted(room);
    expect(room.phase).toBe("ROUND_REVEAL");
    expect(room.roundResult?.succeeded).toBe(true);
    expect(room.teams.find((t) => t.id === "team-2")!.score).toBe(400);

    // ROUND 2: Team 2 starts bidding 5, Team 1 passes -> Team 2 busts with only 2 -> Team 1 takes +500!
    auctionManager.startNextRound(room);
    expect(room.phase).toBe("BIDDING");
    auctionManager.placeBid(room, "team-2", 5);
    auctionManager.passBid(room, "team-1");
    expect(room.phase).toBe("NAMING");

    auctionManager.incrementAccepted(room);
    auctionManager.incrementAccepted(room);
    auctionManager.finalizeRound(room);
    expect(room.phase).toBe("ROUND_REVEAL");
    expect(room.roundResult?.succeeded).toBe(false);
    expect(room.teams.find((t) => t.id === "team-1")!.score).toBe(500);
    expect(room.teams.find((t) => t.id === "team-2")!.score).toBe(400);

    // Advancing past final round ends the match at GAME_OVER (Team 1 champion!)
    auctionManager.startNextRound(room);
    expect(room.phase).toBe("GAME_OVER");
    expect(auctionManager.serializeRoom(room).standings[0].id).toBe("team-1");
  });
});
