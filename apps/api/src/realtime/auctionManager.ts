import crypto from "crypto";
import type { Server as SocketIOServer } from "socket.io";
import {
  matchesAuctionExample,
  scoreAuctionRound,
  type AuctionRoundResult,
  type CreateAuctionRoomInput,
} from "@mindloop/shared";
import {
  pickAuctionTopic,
  type AuctionTopicItem,
} from "../data/auction-topics.js";
import { persistArcadeSession } from "../services/arcadeHistory.js";
import {
  ensureLiveController,
  isVerifiedHostSocket,
  startRoomGarbageCollector,
} from "./socketAuth.js";

export type AuctionPhase =
  | "LOBBY"
  | "BIDDING"
  | "NAMING"
  | "ROUND_REVEAL"
  | "GAME_OVER";

export interface AuctionTeam {
  id: string;
  name: string;
  color: string;
  emoji: string;
  score: number;
  lastRoundDelta: number;
  successfulBids: number;
  highestSuccessfulBid: number;
}

export interface AuctionPlayer {
  id: string;
  token: string;
  userId: string | null;
  displayName: string;
  avatarUrl: string;
  teamId: string;
  isController: boolean;
  isConnected: boolean;
}

export interface AuctionNamedEntry {
  id: string;
  text: string;
  status: "ACCEPTED" | "PENDING";
  submittedByName: string;
}

export interface AuctionRoom {
  roomCode: string;
  hostUserId: string;
  settings: CreateAuctionRoomInput;
  phase: AuctionPhase;
  currentRound: number;
  usedTopicIds: Set<string>;
  currentTopic: AuctionTopicItem | null;
  teams: AuctionTeam[];
  players: Map<string, AuctionPlayer>;
  roundTeamSnapshot: Map<string, string>; // playerId -> teamId locked at round start (anti-cheat!)
  socketToPlayer: Map<string, { roomCode: string; playerId: string }>;
  tvSockets: Set<string>;
  // Bidding state
  currentTurnTeamIndex: number;
  highestBid: number;
  highestBidderTeamId: string | null;
  passedTeamIds: Set<string>;
  bidHistory: Array<{
    teamId: string;
    teamName: string;
    action: "BID" | "PASS";
    amount?: number;
  }>;
  // Naming state
  acceptedCount: number;
  namedEntries: AuctionNamedEntry[];
  roundResult: AuctionRoundResult | null;
  timerEndsAt: number | null;
  timerHandle: ReturnType<typeof setTimeout> | null;
  createdAt: number;
}

const TEAM_DEFAULTS_AR = [
  { name: "فريق الصقور", color: "#3B82F6", emoji: "🦅" },
  { name: "فريق النمور", color: "#EF4444", emoji: "🐯" },
  { name: "فريق الذئاب", color: "#10B981", emoji: "🐺" },
  { name: "فريق الأسود", color: "#F59E0B", emoji: "🦁" },
];

const TEAM_DEFAULTS_EN = [
  { name: "Falcons", color: "#3B82F6", emoji: "🦅" },
  { name: "Tigers", color: "#EF4444", emoji: "🐯" },
  { name: "Wolves", color: "#10B981", emoji: "🐺" },
  { name: "Lions", color: "#F59E0B", emoji: "🦁" },
];

const DEFAULT_AVATARS = [
  "/images/avatars/falcon.svg",
  "/images/avatars/lion.svg",
  "/images/avatars/fox.svg",
  "/images/avatars/owl.svg",
  "/images/avatars/panda.svg",
  "/images/avatars/cat.svg",
  "/images/avatars/astronaut.svg",
  "/images/avatars/robot.svg",
];

function generateAuctionCode(existing: Map<string, AuctionRoom>): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  for (let i = 0; i < 20; i++) {
    let suffix = "";
    for (let j = 0; j < 4; j++) {
      suffix += alphabet[Math.floor(Math.random() * alphabet.length)];
    }
    const code = `AU${suffix}`;
    if (!existing.has(code)) return code;
  }
  return `AU${Date.now().toString(36).slice(-4).toUpperCase()}`;
}

export class AuctionManager {
  private rooms = new Map<string, AuctionRoom>();
  private io: SocketIOServer | null = null;

  attachIO(io: SocketIOServer): void {
    this.io = io;
    this.registerSocketHandlers(io);
  }

  getRoom(code: string): AuctionRoom | undefined {
    return this.rooms.get(code.trim().toUpperCase());
  }

  createRoom(
    hostUserId: string,
    settings: CreateAuctionRoomInput
  ): AuctionRoom {
    const roomCode = generateAuctionCode(this.rooms);
    const defaults =
      settings.language === "AR" ? TEAM_DEFAULTS_AR : TEAM_DEFAULTS_EN;

    const teams: AuctionTeam[] = Array.from(
      { length: settings.teamCount },
      (_, idx) => ({
        id: `team-${idx + 1}`,
        name: settings.teamNames?.[idx]?.trim() || defaults[idx].name,
        color: defaults[idx].color,
        emoji: defaults[idx].emoji,
        score: 0,
        lastRoundDelta: 0,
        successfulBids: 0,
        highestSuccessfulBid: 0,
      })
    );

    const room: AuctionRoom = {
      roomCode,
      hostUserId,
      settings,
      phase: "LOBBY",
      currentRound: 0,
      usedTopicIds: new Set(),
      currentTopic: null,
      teams,
      players: new Map(),
      roundTeamSnapshot: new Map(),
      socketToPlayer: new Map(),
      tvSockets: new Set(),
      currentTurnTeamIndex: 0,
      highestBid: 0,
      highestBidderTeamId: null,
      passedTeamIds: new Set(),
      bidHistory: [],
      acceptedCount: 0,
      namedEntries: [],
      roundResult: null,
      timerEndsAt: null,
      timerHandle: null,
      createdAt: Date.now(),
    };
    this.rooms.set(roomCode, room);
    this.persistHistory(room);
    return room;
  }

  private persistHistory(room: AuctionRoom): void {
    const sorted = [...room.teams].sort((a, b) => b.score - a.score);
    const isFinished = room.phase === "GAME_OVER";
    const winnerName =
      isFinished && sorted.length > 0 ? sorted[0].name : null;

    persistArcadeSession({
      roomCode: room.roomCode,
      gameType: "AUCTION",
      hostUserId: room.hostUserId,
      name: room.settings.name,
      language: room.settings.language,
      status: isFinished ? "FINISHED" : "IN_PROGRESS",
      currentRound: room.currentRound,
      totalRounds: room.settings.totalRounds,
      winnerName,
      scoreboard: sorted.map((t) => ({
        name: t.name,
        score: t.score,
        color: t.color,
      })),
    });
  }

  private pickBalancedTeamId(room: AuctionRoom): string {
    const counts = new Map<string, number>();
    for (const t of room.teams) counts.set(t.id, 0);
    for (const p of room.players.values()) {
      counts.set(p.teamId, (counts.get(p.teamId) || 0) + 1);
    }
    let bestTeamId = room.teams[0].id;
    let minCount = Infinity;
    for (const t of room.teams) {
      const c = counts.get(t.id) || 0;
      if (c < minCount) {
        minCount = c;
        bestTeamId = t.id;
      }
    }
    return bestTeamId;
  }

  joinPlayer(params: {
    roomCode: string;
    userId: string | null;
    displayName: string;
    avatarUrl?: string | null;
    teamId?: string;
  }): AuctionPlayer {
    const room = this.getRoom(params.roomCode);
    if (!room) throw new Error("ROOM_NOT_FOUND");

    const validTeamId =
      params.teamId && room.teams.some((t) => t.id === params.teamId)
        ? params.teamId
        : this.pickBalancedTeamId(room);

    if (params.userId) {
      const existing = Array.from(room.players.values()).find(
        (p) => p.userId === params.userId
      );
      if (existing) {
        existing.displayName = params.displayName;
        if (params.avatarUrl) existing.avatarUrl = params.avatarUrl;
        // STRICT ANTI-CHEAT: Only allow changing teams in LOBBY!
        if (
          room.phase === "LOBBY" &&
          params.teamId &&
          room.teams.some((t) => t.id === params.teamId)
        ) {
          existing.teamId = params.teamId;
        }
        this.broadcastState(room);
        return existing;
      }
    }

    if (room.players.size >= 16) throw new Error("ROOM_FULL");

    const idx = room.players.size;
    const id = crypto.randomUUID();
    const token = crypto.randomBytes(18).toString("hex");
    const player: AuctionPlayer = {
      id,
      token,
      userId: params.userId,
      displayName: params.displayName,
      avatarUrl:
        params.avatarUrl || DEFAULT_AVATARS[idx % DEFAULT_AVATARS.length],
      teamId: validTeamId,
      isController: params.userId === room.hostUserId || room.players.size === 0,
      isConnected: false,
    };

    room.players.set(id, player);
    this.broadcastState(room);
    return player;
  }

  switchTeam(room: AuctionRoom, playerId: string, teamId: string): void {
    // STRICT ANTI-CHEAT: Team switching strictly locked to LOBBY!
    if (room.phase !== "LOBBY") return;
    const player = room.players.get(playerId);
    if (!player) return;
    if (!room.teams.some((t) => t.id === teamId)) return;
    player.teamId = teamId;
    this.broadcastState(room);
  }

  private canControl(room: AuctionRoom, socketId: string): boolean {
    if (room.tvSockets.has(socketId)) return true;
    const link = room.socketToPlayer.get(socketId);
    if (!link) return false;
    return Boolean(room.players.get(link.playerId)?.isController);
  }

  private clearTimer(room: AuctionRoom): void {
    if (room.timerHandle) {
      clearTimeout(room.timerHandle);
      room.timerHandle = null;
    }
    room.timerEndsAt = null;
  }

  private startTimer(
    room: AuctionRoom,
    seconds: number,
    onExpire: () => void
  ): void {
    this.clearTimer(room);
    room.timerEndsAt = Date.now() + seconds * 1000;
    room.timerHandle = setTimeout(() => {
      room.timerHandle = null;
      room.timerEndsAt = null;
      onExpire();
    }, seconds * 1000);
  }

  startNextRound(room: AuctionRoom): void {
    if (room.phase !== "LOBBY" && room.phase !== "ROUND_REVEAL") {
      throw new Error("Cannot start next round during the current phase");
    }
    this.clearTimer(room);

    if (room.currentRound >= room.settings.totalRounds) {
      room.phase = "GAME_OVER";
      this.broadcastState(room);
      return;
    }

    room.currentRound += 1;
    // Snapshot team memberships for this round so mid-round late joiners cannot spy on the referee cheat-sheet!
    room.roundTeamSnapshot = new Map(
      Array.from(room.players.values()).map((p) => [p.id, p.teamId])
    );
    room.currentTopic = pickAuctionTopic(
      room.settings.language,
      room.usedTopicIds
    );
    // Alternate opening team each round
    room.currentTurnTeamIndex = (room.currentRound - 1) % room.teams.length;
    room.highestBid = 0;
    room.highestBidderTeamId = null;
    room.passedTeamIds = new Set();
    room.bidHistory = [];
    room.acceptedCount = 0;
    room.namedEntries = [];
    room.roundResult = null;
    for (const t of room.teams) t.lastRoundDelta = 0;

    room.phase = "BIDDING";
    this.broadcastState(room);
  }

  private advanceBiddingTurn(room: AuctionRoom): void {
    const activeTeams = room.teams.filter(
      (t) => !room.passedTeamIds.has(t.id)
    );
    // If only 1 team remains active and there is a valid highest bid -> start NAMING!
    if (activeTeams.length <= 1 && room.highestBidderTeamId) {
      this.enterNamingPhase(room);
      return;
    }

    for (let step = 1; step <= room.teams.length; step++) {
      const idx = (room.currentTurnTeamIndex + step) % room.teams.length;
      if (!room.passedTeamIds.has(room.teams[idx].id)) {
        room.currentTurnTeamIndex = idx;
        break;
      }
    }
    this.broadcastState(room);
  }

  placeBid(room: AuctionRoom, teamId: string, amount: number): void {
    if (room.phase !== "BIDDING") {
      throw new Error("Bidding is not open right now");
    }
    const turnTeam = room.teams[room.currentTurnTeamIndex];
    if (!turnTeam || turnTeam.id !== teamId) {
      throw new Error("It is not your team's turn to bid");
    }

    const minAllowed =
      room.highestBid === 0 ? room.settings.minBid : room.highestBid + 1;
    if (
      !Number.isInteger(amount) ||
      amount < minAllowed ||
      amount > room.settings.maxBid
    ) {
      throw new Error(
        `Bid must be between ${minAllowed} and ${room.settings.maxBid}`
      );
    }

    room.highestBid = amount;
    room.highestBidderTeamId = teamId;
    room.bidHistory.unshift({
      teamId,
      teamName: turnTeam.name,
      action: "BID",
      amount,
    });

    if (amount >= room.settings.maxBid) {
      this.enterNamingPhase(room);
    } else {
      this.advanceBiddingTurn(room);
    }
  }

  passBid(room: AuctionRoom, teamId: string): void {
    if (room.phase !== "BIDDING") {
      throw new Error("Bidding is not open right now");
    }
    const turnTeam = room.teams[room.currentTurnTeamIndex];
    if (!turnTeam || turnTeam.id !== teamId) {
      throw new Error("It is not your team's turn");
    }
    if (!room.highestBidderTeamId) {
      throw new Error(
        room.settings.language === "AR"
          ? "لا يمكن الانسحاب قبل أول مزايدة!"
          : "Opening team must place at least the minimum bid first!"
      );
    }

    room.passedTeamIds.add(teamId);
    room.bidHistory.unshift({
      teamId,
      teamName: turnTeam.name,
      action: "PASS",
    });

    this.advanceBiddingTurn(room);
  }

  enterNamingPhase(room: AuctionRoom): void {
    if (!room.highestBidderTeamId || room.highestBid <= 0) return;
    this.clearTimer(room);
    room.acceptedCount = 0;
    room.namedEntries = [];
    room.phase = "NAMING";
    this.startTimer(room, room.settings.namingSeconds, () => {
      if (room.phase === "NAMING") this.finalizeRound(room);
    });
    this.broadcastState(room);
  }

  /**
   * Verbal quick-tick from TV or Opposing Referee phone (+1 accepted item).
   */
  incrementAccepted(room: AuctionRoom, label?: string): void {
    if (room.phase !== "NAMING") return;
    room.acceptedCount += 1;
    if (label && label.trim() && room.namedEntries.length < 40) {
      room.namedEntries.push({
        id: crypto.randomUUID(),
        text: label.trim().slice(0, 60),
        status: "ACCEPTED",
        submittedByName: "TV",
      });
    }
    if (room.acceptedCount >= room.highestBid) {
      this.finalizeRound(room);
    } else {
      this.broadcastState(room);
    }
  }

  decrementAccepted(room: AuctionRoom): void {
    if (room.phase !== "NAMING") return;
    if (room.acceptedCount > 0) {
      room.acceptedCount -= 1;
      // Keep namedEntries & duplicate detection strictly in sync with acceptedCount!
      for (let i = room.namedEntries.length - 1; i >= 0; i--) {
        if (room.namedEntries[i].status === "ACCEPTED") {
          room.namedEntries.splice(i, 1);
          break;
        }
      }
    }
    this.broadcastState(room);
  }

  /**
   * Typed item submitted by a player on the bidding team (remote/hybrid mode):
   * Auto-accepts immediately if it matches the topic's verified examples list,
   * otherwise queues as PENDING for 1-tap Referee/TV approval!
   */
  submitTypedItem(
    room: AuctionRoom,
    playerId: string,
    rawText: string
  ): { status: "ACCEPTED" | "PENDING" } {
    if (room.phase !== "NAMING" || !room.currentTopic) {
      throw new Error("Naming phase is not active");
    }
    const player = room.players.get(playerId);
    if (!player) throw new Error("Player not found");
    if (player.teamId !== room.highestBidderTeamId) {
      throw new Error("Only the winning bidding team can submit answers");
    }
    if (room.namedEntries.length >= 40) {
      throw new Error("Maximum entries reached for this round");
    }

    const trimmed = rawText.trim().slice(0, 60);
    if (trimmed.length < 2) {
      throw new Error("Answer is too short");
    }

    const check = matchesAuctionExample({
      text: trimmed,
      examples: room.currentTopic.examples,
      alreadyNamed: room.namedEntries.map((e) => e.text),
      language: room.settings.language,
    });

    if (check.isDuplicate) {
      throw new Error(
        room.settings.language === "AR"
          ? "تم ذكر هذه الإجابة مسبقاً!"
          : "Already named!"
      );
    }

    const status = check.autoMatched ? "ACCEPTED" : "PENDING";
    room.namedEntries.push({
      id: crypto.randomUUID(),
      text: trimmed,
      status,
      submittedByName: player.displayName,
    });

    if (status === "ACCEPTED") {
      room.acceptedCount += 1;
      if (room.acceptedCount >= room.highestBid) {
        this.finalizeRound(room);
        return { status };
      }
    }

    this.broadcastState(room);
    return { status };
  }

  reviewPendingItem(
    room: AuctionRoom,
    entryId: string,
    approved: boolean
  ): void {
    if (room.phase !== "NAMING") return;
    const idx = room.namedEntries.findIndex((e) => e.id === entryId);
    if (idx === -1) return;
    const entry = room.namedEntries[idx];
    if (entry.status !== "PENDING") return;

    if (approved) {
      entry.status = "ACCEPTED";
      room.acceptedCount += 1;
      if (room.acceptedCount >= room.highestBid) {
        this.finalizeRound(room);
        return;
      }
    } else {
      room.namedEntries.splice(idx, 1);
    }
    this.broadcastState(room);
  }

  finalizeRound(room: AuctionRoom): void {
    if (room.phase !== "NAMING" || !room.highestBidderTeamId) return;
    this.clearTimer(room);

    const result = scoreAuctionRound({
      teamIds: room.teams.map((t) => t.id),
      bidderTeamId: room.highestBidderTeamId,
      targetBid: room.highestBid,
      acceptedCount: room.acceptedCount,
    });

    for (const t of room.teams) {
      const delta = result.teamDeltas[t.id] || 0;
      t.lastRoundDelta = delta;
      t.score += delta;
      if (t.id === result.bidderTeamId && result.succeeded) {
        t.successfulBids += 1;
        if (result.targetBid > t.highestSuccessfulBid) {
          t.highestSuccessfulBid = result.targetBid;
        }
      }
    }

    room.roundResult = result;
    room.phase = "ROUND_REVEAL";
    this.broadcastState(room);
  }

  resetForRematch(room: AuctionRoom): void {
    this.clearTimer(room);
    room.phase = "LOBBY";
    room.currentRound = 0;
    room.currentTopic = null;
    room.currentTurnTeamIndex = 0;
    room.highestBid = 0;
    room.highestBidderTeamId = null;
    room.passedTeamIds = new Set();
    room.bidHistory = [];
    room.acceptedCount = 0;
    room.namedEntries = [];
    room.roundResult = null;

    for (const t of room.teams) {
      t.score = 0;
      t.lastRoundDelta = 0;
      t.successfulBids = 0;
      t.highestSuccessfulBid = 0;
    }
    this.broadcastState(room);
  }

  serializeRoom(room: AuctionRoom, viewerPlayerId?: string) {
    const viewer = viewerPlayerId ? room.players.get(viewerPlayerId) : null;
    const isRevealOrEnd =
      room.phase === "ROUND_REVEAL" || room.phase === "GAME_OVER";
    // STRICT ANTI-CHEAT: Only players snapshotted onto an OPPOSING team BEFORE round start see referee examples!
    const snapshotTeamId = viewerPlayerId
      ? room.roundTeamSnapshot.get(viewerPlayerId)
      : undefined;
    const isOpponentReferee =
      room.phase === "NAMING" &&
      Boolean(viewer) &&
      Boolean(snapshotTeamId) &&
      snapshotTeamId !== room.highestBidderTeamId;

    const turnTeam = room.teams[room.currentTurnTeamIndex] || null;
    const sortedTeams = [...room.teams].sort((a, b) => b.score - a.score);

    return {
      roomCode: room.roomCode,
      settings: room.settings,
      phase: room.phase,
      currentRound: room.currentRound,
      topic: room.currentTopic
        ? {
            category: room.currentTopic.category,
            prompt: room.currentTopic.prompt,
            // Anti-cheat: sample examples ONLY revealed to opposing referee during NAMING, or publicly in ROUND_REVEAL!
            examples:
              isRevealOrEnd || isOpponentReferee
                ? room.currentTopic.examples
                : [],
          }
        : null,
      teams: room.teams,
      standings: sortedTeams,
      players: Array.from(room.players.values()).map((p) => ({
        id: p.id,
        displayName: p.displayName,
        avatarUrl: p.avatarUrl,
        teamId: p.teamId,
        isController: p.isController,
        isConnected: p.isConnected,
      })),
      currentTurnTeamId: room.phase === "BIDDING" ? turnTeam?.id || null : null,
      highestBid: room.highestBid,
      highestBidderTeamId: room.highestBidderTeamId,
      passedTeamIds: Array.from(room.passedTeamIds),
      bidHistory: room.bidHistory.slice(0, 8),
      acceptedCount: room.acceptedCount,
      namedEntries: room.namedEntries,
      roundResult: isRevealOrEnd ? room.roundResult : null,
      timerEndsAt: room.timerEndsAt,
      serverNow: Date.now(),
    };
  }

  broadcastState(room: AuctionRoom): void {
    this.persistHistory(room);
    if (!this.io) return;
    const channel = `au:${room.roomCode}`;
    const socketIds = this.io.sockets.adapter.rooms.get(channel);
    if (!socketIds) return;

    for (const sid of socketIds) {
      const sock = this.io.sockets.sockets.get(sid);
      if (!sock) continue;
      const isTv = room.tvSockets.has(sid);
      const link = room.socketToPlayer.get(sid);
      sock.emit(
        "au:state",
        this.serializeRoom(room, !isTv ? link?.playerId : undefined)
      );
    }
  }

  private registerSocketHandlers(io: SocketIOServer): void {
    startRoomGarbageCollector(this.rooms);

    io.on("connection", (socket) => {
      let boundRoomCode: string | null = null;

      const detachPrevious = () => {
        if (!boundRoomCode) return;
        const prev = this.rooms.get(boundRoomCode);
        if (prev) {
          socket.leave(`au:${prev.roomCode}`);
          prev.tvSockets.delete(socket.id);
          const link = prev.socketToPlayer.get(socket.id);
          prev.socketToPlayer.delete(socket.id);
          if (link) {
            const p = prev.players.get(link.playerId);
            if (p) {
              p.isConnected = Array.from(prev.socketToPlayer.values()).some(
                (l) => l.playerId === p.id
              );
            }
            ensureLiveController(prev.players, prev.hostUserId);
          }
          this.broadcastState(prev);
        }
        boundRoomCode = null;
      };

      socket.on(
        "au:join_tv",
        async (
          payload: { roomCode: string },
          ack?: (res: { ok: boolean; error?: string }) => void
        ) => {
          const room = this.getRoom(payload.roomCode);
          if (!room) {
            return ack?.({ ok: false, error: "Auction room not found" });
          }
          if (!isVerifiedHostSocket(socket, room.hostUserId)) {
            return ack?.({ ok: false, error: "Only the room host can open TV display" });
          }
          if (boundRoomCode && boundRoomCode !== room.roomCode) detachPrevious();
          room.tvSockets.add(socket.id);
          boundRoomCode = room.roomCode;
          await socket.join(`au:${room.roomCode}`);
          socket.emit("au:state", this.serializeRoom(room));
          ack?.({ ok: true });
        }
      );

      socket.on(
        "au:join_player",
        async (
          payload: { roomCode: string; token: string },
          ack?: (res: { ok: boolean; error?: string; playerId?: string }) => void
        ) => {
          const room = this.getRoom(payload.roomCode);
          if (!room) {
            return ack?.({ ok: false, error: "Auction room not found" });
          }
          const player = Array.from(room.players.values()).find(
            (p) => p.token === payload.token
          );
          if (!player) {
            return ack?.({ ok: false, error: "Invalid player token" });
          }

          if (boundRoomCode && boundRoomCode !== room.roomCode) detachPrevious();
          player.isConnected = true;
          room.socketToPlayer.set(socket.id, {
            roomCode: room.roomCode,
            playerId: player.id,
          });
          ensureLiveController(room.players, room.hostUserId);
          boundRoomCode = room.roomCode;
          await socket.join(`au:${room.roomCode}`);
          this.broadcastState(room);
          ack?.({ ok: true, playerId: player.id });
        }
      );

      socket.on(
        "au:switch_team",
        (payload: { roomCode: string; teamId: string }) => {
          const room = this.getRoom(payload.roomCode);
          const link = room?.socketToPlayer.get(socket.id);
          if (!room || !link || room.phase !== "LOBBY") return;
          this.switchTeam(room, link.playerId, payload.teamId);
        }
      );

      socket.on(
        "au:start_round",
        (
          payload: { roomCode: string },
          ack?: (res: { ok: boolean; error?: string }) => void
        ) => {
          try {
            const room = this.getRoom(payload.roomCode);
            if (!room) throw new Error("Room not found");
            if (!this.canControl(room, socket.id)) {
              throw new Error("Only the host TV or controller can start the round");
            }
            this.startNextRound(room);
            ack?.({ ok: true });
          } catch (err) {
            ack?.({
              ok: false,
              error: err instanceof Error ? err.message : "Failed to start",
            });
          }
        }
      );

      socket.on(
        "au:place_bid",
        (
          payload: { roomCode: string; amount: number; teamId?: string },
          ack?: (res: { ok: boolean; error?: string }) => void
        ) => {
          try {
            const room = this.getRoom(payload.roomCode);
            if (!room) throw new Error("Room not found");
            const isTv = room.tvSockets.has(socket.id);
            const link = room.socketToPlayer.get(socket.id);
            const player = link ? room.players.get(link.playerId) : null;
            const actingTeamId = isTv
              ? payload.teamId || room.teams[room.currentTurnTeamIndex]?.id
              : player?.teamId;
            if (!actingTeamId) throw new Error("Join a team first");
            this.placeBid(room, actingTeamId, payload.amount);
            ack?.({ ok: true });
          } catch (err) {
            ack?.({
              ok: false,
              error: err instanceof Error ? err.message : "Bid failed",
            });
          }
        }
      );

      socket.on(
        "au:pass_bid",
        (
          payload: { roomCode: string; teamId?: string },
          ack?: (res: { ok: boolean; error?: string }) => void
        ) => {
          try {
            const room = this.getRoom(payload.roomCode);
            if (!room) throw new Error("Room not found");
            const isTv = room.tvSockets.has(socket.id);
            const link = room.socketToPlayer.get(socket.id);
            const player = link ? room.players.get(link.playerId) : null;
            const actingTeamId = isTv
              ? payload.teamId || room.teams[room.currentTurnTeamIndex]?.id
              : player?.teamId;
            if (!actingTeamId) throw new Error("Join a team first");
            this.passBid(room, actingTeamId);
            ack?.({ ok: true });
          } catch (err) {
            ack?.({
              ok: false,
              error: err instanceof Error ? err.message : "Pass failed",
            });
          }
        }
      );

      socket.on(
        "au:tick_correct",
        (payload: { roomCode: string; label?: string }) => {
          const room = this.getRoom(payload.roomCode);
          if (!room) return;
          const isTv = room.tvSockets.has(socket.id);
          const link = room.socketToPlayer.get(socket.id);
          const snapTeam = link
            ? room.roundTeamSnapshot.get(link.playerId)
            : undefined;
          if (isTv || (snapTeam && snapTeam !== room.highestBidderTeamId)) {
            this.incrementAccepted(room, payload.label);
          }
        }
      );

      socket.on("au:tick_undo", (payload: { roomCode: string }) => {
        const room = this.getRoom(payload.roomCode);
        if (!room) return;
        const isTv = room.tvSockets.has(socket.id);
        const link = room.socketToPlayer.get(socket.id);
        const snapTeam = link
          ? room.roundTeamSnapshot.get(link.playerId)
          : undefined;
        if (isTv || (snapTeam && snapTeam !== room.highestBidderTeamId)) {
          this.decrementAccepted(room);
        }
      });

      socket.on(
        "au:submit_item",
        (
          payload: { roomCode: string; text: string },
          ack?: (res: { ok: boolean; status?: string; error?: string }) => void
        ) => {
          try {
            const room = this.getRoom(payload.roomCode);
            if (!room) throw new Error("Room not found");
            const link = room.socketToPlayer.get(socket.id);
            if (!link) throw new Error("Join first");
            const res = this.submitTypedItem(room, link.playerId, payload.text);
            ack?.({ ok: true, status: res.status });
          } catch (err) {
            ack?.({
              ok: false,
              error: err instanceof Error ? err.message : "Submit failed",
            });
          }
        }
      );

      socket.on(
        "au:review_item",
        (payload: { roomCode: string; entryId: string; approved: boolean }) => {
          const room = this.getRoom(payload.roomCode);
          if (!room) return;
          const isTv = room.tvSockets.has(socket.id);
          const link = room.socketToPlayer.get(socket.id);
          const snapTeam = link
            ? room.roundTeamSnapshot.get(link.playerId)
            : undefined;
          if (isTv || (snapTeam && snapTeam !== room.highestBidderTeamId)) {
            this.reviewPendingItem(room, payload.entryId, payload.approved);
          }
        }
      );

      socket.on("au:give_up", (payload: { roomCode: string }) => {
        const room = this.getRoom(payload.roomCode);
        if (!room || room.phase !== "NAMING") return;
        // STRICT AUTH: Only TV, Controller, or a player on the winning bidding team can end/give up the attempt!
        const isCtrl = this.canControl(room, socket.id);
        const link = room.socketToPlayer.get(socket.id);
        const player = link ? room.players.get(link.playerId) : null;
        if (!isCtrl && player?.teamId !== room.highestBidderTeamId) return;
        this.finalizeRound(room);
      });

      socket.on("au:play_again", (payload: { roomCode: string }) => {
        const room = this.getRoom(payload.roomCode);
        if (!room || !this.canControl(room, socket.id)) return;
        this.resetForRematch(room);
      });

      socket.on("disconnect", () => {
        detachPrevious();
      });
    });
  }
}

export const auctionManager = new AuctionManager();
