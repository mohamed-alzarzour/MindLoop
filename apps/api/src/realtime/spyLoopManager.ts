import crypto from "crypto";
import type { Server as SocketIOServer } from "socket.io";
import {
  buildDiscussionPairs,
  scoreSpyRound,
  tallySpyVotes,
  type CreateSpyLoopRoomInput,
  type SpyRoundScoreSummary,
  type SpyVoteTally,
} from "@mindloop/shared";
import {
  pickSpyRoundWord,
  type PickedSpyRoundWord,
} from "../data/spy-words.js";
import { persistArcadeSession } from "../services/arcadeHistory.js";
import {
  ensureLiveController,
  isVerifiedHostSocket,
  startRoomGarbageCollector,
} from "./socketAuth.js";

export type SpyLoopPhase =
  | "LOBBY"
  | "SECRET_ROLES"
  | "DISCUSSION"
  | "VOTING"
  | "SPY_GUESS"
  | "ROUND_REVEAL"
  | "GAME_OVER";

export interface SpyLoopPlayer {
  id: string;
  token: string;
  userId: string | null;
  displayName: string;
  avatarUrl: string;
  color: string;
  isController: boolean;
  isConnected: boolean;
  totalScore: number;
  lastRoundDelta: number;
  timesCaughtSpy: number;
  timesWonAsSpy: number;
}

export interface SpyLoopRoom {
  roomCode: string;
  hostUserId: string;
  settings: CreateSpyLoopRoomInput;
  phase: SpyLoopPhase;
  currentRound: number;
  usedWords: Set<string>;
  lastSpyIds: Set<string>;
  currentWord: PickedSpyRoundWord | null;
  roundParticipantIds: Set<string>;
  spyIds: string[];
  readyPlayerIds: Set<string>;
  discussionPairs: Array<{ askerId: string; targetId: string }>;
  discussionPairIndex: number;
  votes: Record<string, string>; // voterId -> suspectedPlayerId
  voteTally: SpyVoteTally | null;
  spyGuesses: Record<string, string>; // spyId -> guessedWord (supports 1 or 2 spies!)
  spyGuessedWord: string | null;
  spyGuessedById: string | null;
  revealSummary: SpyRoundScoreSummary | null;
  players: Map<string, SpyLoopPlayer>;
  socketToPlayer: Map<string, { roomCode: string; playerId: string }>;
  tvSockets: Set<string>;
  timerEndsAt: number | null;
  timerHandle: ReturnType<typeof setTimeout> | null;
  createdAt: number;
}

const PLAYER_COLORS = [
  "#EF4444",
  "#8B5CF6",
  "#0EA5E9",
  "#10B981",
  "#F59E0B",
  "#EC4899",
  "#14B8A6",
  "#6366F1",
  "#F97316",
  "#84CC16",
  "#06B6D4",
  "#D946EF",
];

const DEFAULT_AVATARS = [
  "/images/avatars/cat.svg",
  "/images/avatars/fox.svg",
  "/images/avatars/owl.svg",
  "/images/avatars/panda.svg",
  "/images/avatars/falcon.svg",
  "/images/avatars/lion.svg",
  "/images/avatars/astronaut.svg",
  "/images/avatars/robot.svg",
];

function generateSpyCode(existing: Map<string, SpyLoopRoom>): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  for (let i = 0; i < 20; i++) {
    let suffix = "";
    for (let j = 0; j < 4; j++) {
      suffix += alphabet[Math.floor(Math.random() * alphabet.length)];
    }
    const code = `SP${suffix}`;
    if (!existing.has(code)) return code;
  }
  return `SP${Date.now().toString(36).slice(-4).toUpperCase()}`;
}

export class SpyLoopManager {
  private rooms = new Map<string, SpyLoopRoom>();
  private io: SocketIOServer | null = null;

  attachIO(io: SocketIOServer): void {
    this.io = io;
    this.registerSocketHandlers(io);
  }

  getRoom(code: string): SpyLoopRoom | undefined {
    return this.rooms.get(code.trim().toUpperCase());
  }

  createRoom(
    hostUserId: string,
    settings: CreateSpyLoopRoomInput
  ): SpyLoopRoom {
    const roomCode = generateSpyCode(this.rooms);
    const room: SpyLoopRoom = {
      roomCode,
      hostUserId,
      settings,
      phase: "LOBBY",
      currentRound: 0,
      usedWords: new Set(),
      lastSpyIds: new Set(),
      currentWord: null,
      roundParticipantIds: new Set(),
      spyIds: [],
      readyPlayerIds: new Set(),
      discussionPairs: [],
      discussionPairIndex: 0,
      votes: {},
      voteTally: null,
      spyGuesses: {},
      spyGuessedWord: null,
      spyGuessedById: null,
      revealSummary: null,
      players: new Map(),
      socketToPlayer: new Map(),
      tvSockets: new Set(),
      timerEndsAt: null,
      timerHandle: null,
      createdAt: Date.now(),
    };
    this.rooms.set(roomCode, room);
    this.persistHistory(room);
    return room;
  }

  private persistHistory(room: SpyLoopRoom): void {
    const sorted = Array.from(room.players.values()).sort(
      (a, b) => b.totalScore - a.totalScore
    );
    const isFinished = room.phase === "GAME_OVER";
    const winnerName =
      isFinished && sorted.length > 0 ? sorted[0].displayName : null;

    persistArcadeSession({
      roomCode: room.roomCode,
      gameType: "SPY_LOOP",
      hostUserId: room.hostUserId,
      name: room.settings.name,
      language: room.settings.language,
      status: isFinished ? "FINISHED" : "IN_PROGRESS",
      currentRound: room.currentRound,
      totalRounds: room.settings.totalRounds,
      winnerName,
      scoreboard: sorted.map((p) => ({
        name: p.displayName,
        score: p.totalScore,
        color: p.color,
      })),
    });
  }

  joinPlayer(params: {
    roomCode: string;
    userId: string | null;
    displayName: string;
    avatarUrl?: string | null;
  }): SpyLoopPlayer {
    const room = this.getRoom(params.roomCode);
    if (!room) throw new Error("ROOM_NOT_FOUND");

    if (params.userId) {
      const existing = Array.from(room.players.values()).find(
        (p) => p.userId === params.userId
      );
      if (existing) {
        existing.displayName = params.displayName;
        if (params.avatarUrl) existing.avatarUrl = params.avatarUrl;
        this.broadcastState(room);
        return existing;
      }
    }

    if (room.players.size >= 12) throw new Error("ROOM_FULL");

    const idx = room.players.size;
    const id = crypto.randomUUID();
    const token = crypto.randomBytes(18).toString("hex");
    const player: SpyLoopPlayer = {
      id,
      token,
      userId: params.userId,
      displayName: params.displayName,
      avatarUrl:
        params.avatarUrl || DEFAULT_AVATARS[idx % DEFAULT_AVATARS.length],
      color: PLAYER_COLORS[idx % PLAYER_COLORS.length],
      isController: params.userId === room.hostUserId || room.players.size === 0,
      isConnected: false,
      totalScore: 0,
      lastRoundDelta: 0,
      timesCaughtSpy: 0,
      timesWonAsSpy: 0,
    };

    room.players.set(id, player);
    this.broadcastState(room);
    return player;
  }

  private clearTimer(room: SpyLoopRoom): void {
    if (room.timerHandle) {
      clearTimeout(room.timerHandle);
      room.timerHandle = null;
    }
    room.timerEndsAt = null;
  }

  private startTimer(
    room: SpyLoopRoom,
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

  private canControl(room: SpyLoopRoom, socketId: string): boolean {
    if (room.tvSockets.has(socketId)) return true;
    const link = room.socketToPlayer.get(socketId);
    if (!link) return false;
    return Boolean(room.players.get(link.playerId)?.isController);
  }

  private getRoundCheckIds(room: SpyLoopRoom): string[] {
    const activeInRound = Array.from(room.players.values()).filter((p) =>
      room.roundParticipantIds.size > 0
        ? room.roundParticipantIds.has(p.id)
        : true
    );
    const connected = activeInRound.filter((p) => p.isConnected);
    return (connected.length > 0 && room.socketToPlayer.size > 0
      ? connected
      : activeInRound
    ).map((p) => p.id);
  }

  private pickSpies(room: SpyLoopRoom, participantIds: string[]): string[] {
    const desiredSpies =
      room.settings.spyCount === 2 && participantIds.length >= 6 ? 2 : 1;

    // Prefer players who were NOT spy in the previous round
    const freshPool = participantIds.filter((id) => !room.lastSpyIds.has(id));
    const source = freshPool.length >= desiredSpies ? freshPool : participantIds;
    const shuffled = [...source];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    return shuffled.slice(0, desiredSpies);
  }

  startNextRound(room: SpyLoopRoom): void {
    if (room.phase !== "LOBBY" && room.phase !== "ROUND_REVEAL") {
      throw new Error("Cannot start a new round during the current phase");
    }
    // Prefer connected players if sockets exist; fall back to all joined players (e.g. REST/unit tests)
    const connectedIds = Array.from(room.players.values())
      .filter((p) => p.isConnected)
      .map((p) => p.id);
    const activeIds =
      room.socketToPlayer.size > 0 && connectedIds.length >= 3
        ? connectedIds
        : Array.from(room.players.keys());

    if (activeIds.length < 3) {
      throw new Error(
        room.settings.language === "AR"
          ? "تحتاج اللعبة إلى 3 لاعبين متصلين على الأقل لتوزيع دور الجاسوس!"
          : "At least 3 connected players are needed to play Spy Loop!"
      );
    }
    this.clearTimer(room);

    if (room.currentRound >= room.settings.totalRounds) {
      room.phase = "GAME_OVER";
      this.broadcastState(room);
      return;
    }

    room.currentRound += 1;
    room.roundParticipantIds = new Set(activeIds);
    room.currentWord = pickSpyRoundWord({
      language: room.settings.language,
      categoryId: room.settings.categoryId,
      usedWords: room.usedWords,
    });
    room.spyIds = this.pickSpies(room, activeIds);
    room.lastSpyIds = new Set(room.spyIds);
    room.readyPlayerIds = new Set();
    room.discussionPairs = buildDiscussionPairs(activeIds);
    room.discussionPairIndex = 0;
    room.votes = {};
    room.voteTally = null;
    room.spyGuesses = {};
    room.spyGuessedWord = null;
    room.spyGuessedById = null;
    room.revealSummary = null;
    for (const p of room.players.values()) p.lastRoundDelta = 0;

    room.phase = "SECRET_ROLES";
    // Fallback timer so SECRET_ROLES can never hang forever if a phone drops!
    this.startTimer(room, 35, () => {
      if (room.phase === "SECRET_ROLES") this.beginDiscussion(room);
    });
    this.broadcastState(room);
  }

  private recheckAutoAdvance(room: SpyLoopRoom): void {
    const ids = this.getRoundCheckIds(room);
    if (ids.length === 0) return;

    if (
      room.phase === "SECRET_ROLES" &&
      ids.every((id) => room.readyPlayerIds.has(id))
    ) {
      this.beginDiscussion(room);
    } else if (
      room.phase === "VOTING" &&
      ids.every((id) => Boolean(room.votes[id]))
    ) {
      this.openSpyGuessPhase(room);
    } else if (room.phase === "SPY_GUESS") {
      const onlineSpies = room.spyIds.filter(
        (id) => room.players.get(id)?.isConnected
      );
      const spiesToCheck =
        room.socketToPlayer.size > 0 ? onlineSpies : room.spyIds;
      if (
        spiesToCheck.length === 0 ||
        spiesToCheck.every((sid) => Boolean(room.spyGuesses[sid]))
      ) {
        this.finalizeRoundReveal(room);
      }
    }
  }

  kickPlayer(room: SpyLoopRoom, playerId: string): void {
    if (!room.players.has(playerId)) return;
    room.players.delete(playerId);
    room.roundParticipantIds.delete(playerId);
    for (const [sid, link] of room.socketToPlayer.entries()) {
      if (link.playerId === playerId) room.socketToPlayer.delete(sid);
    }
    ensureLiveController(room.players, room.hostUserId);
    this.recheckAutoAdvance(room);
    this.broadcastState(room);
  }

  markRoleReady(room: SpyLoopRoom, playerId: string): void {
    if (room.phase !== "SECRET_ROLES") return;
    if (!room.roundParticipantIds.has(playerId)) return;
    room.readyPlayerIds.add(playerId);

    const allIds = this.getRoundCheckIds(room);
    if (allIds.length > 0 && allIds.every((id) => room.readyPlayerIds.has(id))) {
      this.beginDiscussion(room);
    } else {
      this.broadcastState(room);
    }
  }

  beginDiscussion(room: SpyLoopRoom): void {
    if (room.phase !== "SECRET_ROLES") return;
    this.clearTimer(room);
    room.phase = "DISCUSSION";
    this.startTimer(room, room.settings.discussionSeconds, () => {
      if (room.phase === "DISCUSSION") this.openVoting(room);
    });
    this.broadcastState(room);
  }

  nextDiscussionPair(room: SpyLoopRoom): void {
    if (room.phase !== "DISCUSSION" || room.discussionPairs.length === 0) return;
    room.discussionPairIndex =
      (room.discussionPairIndex + 1) % room.discussionPairs.length;
    this.broadcastState(room);
  }

  openVoting(room: SpyLoopRoom): void {
    if (room.phase !== "DISCUSSION" && room.phase !== "SECRET_ROLES") return;
    this.clearTimer(room);
    room.votes = {};
    room.phase = "VOTING";
    this.startTimer(room, room.settings.voteSeconds, () => {
      if (room.phase === "VOTING") this.openSpyGuessPhase(room);
    });
    this.broadcastState(room);
  }

  submitVote(
    room: SpyLoopRoom,
    voterId: string,
    targetPlayerId: string
  ): void {
    if (room.phase !== "VOTING") throw new Error("Voting is not open");
    if (!room.roundParticipantIds.has(voterId)) {
      throw new Error(
        room.settings.language === "AR"
          ? "ستشارك في التصويت بدايةً من الجولة القادمة!"
          : "You joined mid-round — you will play next round!"
      );
    }
    if (!room.roundParticipantIds.has(targetPlayerId)) {
      throw new Error("Target player is not in this round");
    }
    if (voterId === targetPlayerId) {
      throw new Error(
        room.settings.language === "AR"
          ? "لا يمكنك التصويت على نفسك!"
          : "You cannot vote for yourself!"
      );
    }
    if (room.votes[voterId]) {
      throw new Error("Vote already submitted");
    }

    room.votes[voterId] = targetPlayerId;

    const allIds = this.getRoundCheckIds(room);
    if (allIds.length > 0 && allIds.every((id) => Boolean(room.votes[id]))) {
      this.openSpyGuessPhase(room);
    } else {
      this.broadcastState(room);
    }
  }

  openSpyGuessPhase(room: SpyLoopRoom): void {
    if (room.phase !== "VOTING" || !room.currentWord) return;
    this.clearTimer(room);
    room.voteTally = tallySpyVotes({ votes: room.votes, spyIds: room.spyIds });
    room.phase = "SPY_GUESS";
    this.startTimer(room, room.settings.spyGuessSeconds, () => {
      if (room.phase === "SPY_GUESS") this.finalizeRoundReveal(room);
    });
    this.broadcastState(room);
  }

  submitSpyGuess(
    room: SpyLoopRoom,
    playerId: string,
    guessedWord: string
  ): void {
    if (room.phase !== "SPY_GUESS" || !room.currentWord) {
      throw new Error("Spy guess phase is not active");
    }
    if (!room.spyIds.includes(playerId)) {
      throw new Error("Only the Spy can guess the secret word!");
    }
    const trimmed = guessedWord.trim();
    if (!room.currentWord.guessChoices.includes(trimmed)) {
      throw new Error("Invalid word selection");
    }

    room.spyGuesses[playerId] = trimmed;
    room.spyGuessedWord = trimmed;
    room.spyGuessedById = playerId;

    // In 2-spy mode, wait until all connected spies submit their guess (or single spy finalizes immediately!)
    const onlineSpies = room.spyIds.filter(
      (id) => room.players.get(id)?.isConnected
    );
    const spiesToCheck =
      room.socketToPlayer.size > 0 && onlineSpies.length > 0
        ? onlineSpies
        : room.spyIds;

    if (spiesToCheck.every((sid) => Boolean(room.spyGuesses[sid]))) {
      this.finalizeRoundReveal(room);
    } else {
      this.broadcastState(room);
    }
  }

  finalizeRoundReveal(room: SpyLoopRoom): void {
    if (room.phase !== "SPY_GUESS" || !room.currentWord) return;
    this.clearTimer(room);

    const summary = scoreSpyRound({
      playerIds: Array.from(room.players.keys()),
      spyIds: room.spyIds,
      votes: room.votes,
      secretWord: room.currentWord.secretWord,
      spyGuessedWord: room.spyGuessedWord,
      spyGuesses: room.spyGuesses,
    });

    for (const p of room.players.values()) {
      const delta = summary.playerRoundDeltas[p.id] || 0;
      p.lastRoundDelta = delta;
      p.totalScore += delta;
      if (summary.insiderCatchIds.includes(p.id)) {
        p.timesCaughtSpy += 1;
      }
      if (
        room.spyIds.includes(p.id) &&
        (!summary.voteTally.spyCaughtByMajority || summary.spyGuessedCorrectly)
      ) {
        p.timesWonAsSpy += 1;
      }
    }

    room.revealSummary = summary;
    room.phase = "ROUND_REVEAL";
    this.broadcastState(room);
  }

  resetForRematch(room: SpyLoopRoom): void {
    this.clearTimer(room);
    room.phase = "LOBBY";
    room.currentRound = 0;
    room.currentWord = null;
    room.spyIds = [];
    room.readyPlayerIds = new Set();
    room.discussionPairs = [];
    room.discussionPairIndex = 0;
    room.votes = {};
    room.voteTally = null;
    room.spyGuessedWord = null;
    room.spyGuessedById = null;
    room.revealSummary = null;

    for (const p of room.players.values()) {
      p.totalScore = 0;
      p.lastRoundDelta = 0;
      p.timesCaughtSpy = 0;
      p.timesWonAsSpy = 0;
    }
    this.broadcastState(room);
  }

  serializeRoom(room: SpyLoopRoom, viewerPlayerId?: string) {
    const isSpyRevealed =
      room.phase === "SPY_GUESS" ||
      room.phase === "ROUND_REVEAL" ||
      room.phase === "GAME_OVER";
    const isWordRevealed =
      room.phase === "ROUND_REVEAL" || room.phase === "GAME_OVER";

    // STRICT ANTI-CHEAT #1: Late joiners NOT in roundParticipantIds are spectators (NEVER given secretWord!)
    const viewerInRound = Boolean(
      viewerPlayerId && room.roundParticipantIds.has(viewerPlayerId)
    );
    const viewerIsSpy = viewerInRound && room.spyIds.includes(viewerPlayerId!);
    const viewerIsInsider =
      viewerInRound && room.phase !== "LOBBY" && !viewerIsSpy;

    // STRICT ANTI-CHEAT #2: Respect showCategoryToSpy=false on top-level category (hide on TV & Spy until SPY_GUESS!)
    const canSeeCategory =
      Boolean(room.currentWord) &&
      (room.settings.showCategoryToSpy || viewerIsInsider || isSpyRevealed);

    const currentPair =
      room.discussionPairs.length > 0
        ? room.discussionPairs[room.discussionPairIndex % room.discussionPairs.length]
        : null;

    const players = Array.from(room.players.values())
      .map((p) => ({
        id: p.id,
        displayName: p.displayName,
        avatarUrl: p.avatarUrl,
        color: p.color,
        isController: p.isController,
        isConnected: p.isConnected,
        totalScore: p.totalScore,
        lastRoundDelta: p.lastRoundDelta,
        timesCaughtSpy: p.timesCaughtSpy,
        timesWonAsSpy: p.timesWonAsSpy,
        isReady: room.readyPlayerIds.has(p.id),
        hasVoted: Boolean(room.votes[p.id]),
        // Never leak spy identity before SPY_GUESS!
        isSpy: isSpyRevealed ? room.spyIds.includes(p.id) : false,
      }))
      .sort((a, b) => b.totalScore - a.totalScore);

    return {
      roomCode: room.roomCode,
      settings: room.settings,
      phase: room.phase,
      currentRound: room.currentRound,
      category:
        canSeeCategory && room.currentWord
          ? {
              id: room.currentWord.categoryId,
              emoji: room.currentWord.categoryEmoji,
              name: room.currentWord.categoryName,
            }
          : null,
      // Strict anti-cheat: ONLY reveal secretWord publicly after spy guess!
      secretWord: isWordRevealed && room.currentWord ? room.currentWord.secretWord : "",
      // Guess choices visible ONLY once SPY_GUESS starts (so spies can't see options during discussion!)
      guessChoices:
        isSpyRevealed && room.currentWord ? room.currentWord.guessChoices : [],
      currentDiscussionPair: currentPair
        ? {
            askerId: currentPair.askerId,
            askerName: room.players.get(currentPair.askerId)?.displayName || "",
            targetId: currentPair.targetId,
            targetName:
              room.players.get(currentPair.targetId)?.displayName || "",
          }
        : null,
      voteTally: isSpyRevealed ? room.voteTally : null,
      revealSummary: isWordRevealed ? room.revealSummary : null,
      // Strictly PRIVATE role card for participants of THIS round ONLY (null for TV and mid-round late joiners!)
      mySecretCard:
        viewerInRound && room.currentWord && room.phase !== "LOBBY"
          ? {
              role: viewerIsSpy ? ("SPY" as const) : ("INSIDER" as const),
              word: viewerIsInsider ? room.currentWord.secretWord : null,
              categoryHint:
                !viewerIsSpy || room.settings.showCategoryToSpy
                  ? `${room.currentWord.categoryEmoji} ${room.currentWord.categoryName}`
                  : null,
              fellowSpyNames: viewerIsSpy
                ? room.spyIds
                    .filter((id) => id !== viewerPlayerId)
                    .map((id) => room.players.get(id)?.displayName || "")
                : [],
              myVoteTargetId: room.votes[viewerPlayerId!] || null,
            }
          : null,
      players,
      timerEndsAt: room.timerEndsAt,
      serverNow: Date.now(),
    };
  }

  broadcastState(room: SpyLoopRoom): void {
    this.persistHistory(room);
    if (!this.io) return;
    const channel = `sp:${room.roomCode}`;
    const socketIds = this.io.sockets.adapter.rooms.get(channel);
    if (!socketIds) return;

    for (const sid of socketIds) {
      const sock = this.io.sockets.sockets.get(sid);
      if (!sock) continue;
      const isTv = room.tvSockets.has(sid);
      const link = room.socketToPlayer.get(sid);
      sock.emit(
        "sp:state",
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
          socket.leave(`sp:${prev.roomCode}`);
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
            this.recheckAutoAdvance(prev);
          }
          this.broadcastState(prev);
        }
        boundRoomCode = null;
      };

      socket.on(
        "sp:join_tv",
        async (
          payload: { roomCode: string },
          ack?: (res: { ok: boolean; error?: string }) => void
        ) => {
          const room = this.getRoom(payload.roomCode);
          if (!room) {
            return ack?.({ ok: false, error: "Spy Loop room not found" });
          }
          if (!isVerifiedHostSocket(socket, room.hostUserId)) {
            return ack?.({ ok: false, error: "Only the room host can open TV display" });
          }
          if (boundRoomCode && boundRoomCode !== room.roomCode) detachPrevious();
          room.tvSockets.add(socket.id);
          boundRoomCode = room.roomCode;
          await socket.join(`sp:${room.roomCode}`);
          socket.emit("sp:state", this.serializeRoom(room));
          ack?.({ ok: true });
        }
      );

      socket.on(
        "sp:join_player",
        async (
          payload: { roomCode: string; token: string },
          ack?: (res: { ok: boolean; error?: string; playerId?: string }) => void
        ) => {
          const room = this.getRoom(payload.roomCode);
          if (!room) {
            return ack?.({ ok: false, error: "Spy Loop room not found" });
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
          await socket.join(`sp:${room.roomCode}`);
          this.broadcastState(room);
          ack?.({ ok: true, playerId: player.id });
        }
      );

      socket.on(
        "sp:start_round",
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

      socket.on("sp:ready_role", (payload: { roomCode: string }) => {
        const room = this.getRoom(payload.roomCode);
        const link = room?.socketToPlayer.get(socket.id);
        if (!room || !link) return;
        this.markRoleReady(room, link.playerId);
      });

      socket.on("sp:next_pair", (payload: { roomCode: string }) => {
        const room = this.getRoom(payload.roomCode);
        if (!room || !this.canControl(room, socket.id)) return;
        this.nextDiscussionPair(room);
      });

      socket.on(
        "sp:submit_vote",
        (
          payload: { roomCode: string; targetPlayerId: string },
          ack?: (res: { ok: boolean; error?: string }) => void
        ) => {
          try {
            const room = this.getRoom(payload.roomCode);
            if (!room) throw new Error("Room not found");
            const link = room.socketToPlayer.get(socket.id);
            if (!link) throw new Error("Join first");
            this.submitVote(room, link.playerId, payload.targetPlayerId);
            ack?.({ ok: true });
          } catch (err) {
            ack?.({
              ok: false,
              error: err instanceof Error ? err.message : "Vote failed",
            });
          }
        }
      );

      socket.on(
        "sp:spy_guess",
        (
          payload: { roomCode: string; word: string },
          ack?: (res: { ok: boolean; error?: string }) => void
        ) => {
          try {
            const room = this.getRoom(payload.roomCode);
            if (!room) throw new Error("Room not found");
            const link = room.socketToPlayer.get(socket.id);
            if (!link) throw new Error("Join first");
            this.submitSpyGuess(room, link.playerId, payload.word);
            ack?.({ ok: true });
          } catch (err) {
            ack?.({
              ok: false,
              error: err instanceof Error ? err.message : "Guess failed",
            });
          }
        }
      );

      socket.on("sp:force_advance", (payload: { roomCode: string }) => {
        const room = this.getRoom(payload.roomCode);
        if (!room || !this.canControl(room, socket.id)) return;
        try {
          if (room.phase === "SECRET_ROLES") this.beginDiscussion(room);
          else if (room.phase === "DISCUSSION") this.openVoting(room);
          else if (room.phase === "VOTING") this.openSpyGuessPhase(room);
          else if (room.phase === "SPY_GUESS") this.finalizeRoundReveal(room);
          else if (room.phase === "ROUND_REVEAL") this.startNextRound(room);
        } catch {}
      });

      socket.on("sp:kick_player", (payload: { roomCode: string; playerId: string }) => {
        const room = this.getRoom(payload.roomCode);
        if (!room || !this.canControl(room, socket.id)) return;
        this.kickPlayer(room, payload.playerId);
      });

      socket.on("sp:play_again", (payload: { roomCode: string }) => {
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

export const spyLoopManager = new SpyLoopManager();
