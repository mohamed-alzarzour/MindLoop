import crypto from "crypto";
import type { Server as SocketIOServer } from "socket.io";
import {
  ARABIC_LETTERS_ALL,
  ARABIC_LETTERS_EASY,
  ENGLISH_LETTERS_ALL,
  scoreLetterRushRound,
  wordStartsWithTargetLetter,
  type CreateLetterRushRoomInput,
  type LetterRushRoundScoreResult,
} from "@mindloop/shared";
import {
  isGeminiConfigured,
  judgeLetterRushRoundWithGemini,
} from "../services/gemini.js";
import { persistArcadeSession } from "../services/arcadeHistory.js";
import {
  ensureLiveController,
  isVerifiedHostSocket,
  startRoomGarbageCollector,
} from "./socketAuth.js";

export type LetterRushPhase =
  | "LOBBY"
  | "SPINNING"
  | "TYPING"
  | "REVIEW"
  | "ROUND_RESULTS"
  | "GAME_OVER";

export interface LetterRushPlayer {
  id: string;
  token: string;
  userId: string | null;
  displayName: string;
  avatarUrl: string;
  color: string;
  isController: boolean; // Host or first paired player can also control Start/Next from phone!
  isConnected: boolean;
  totalScore: number;
  lastRoundScore: number;
  totalUniqueWords: number;
  stopTriggersCount: number;
  filledCount: number;
  hasSubmittedAll: boolean;
}

export interface LetterRushChallenge {
  key: string; // "playerId:categoryId"
  targetPlayerId: string;
  targetPlayerName: string;
  categoryId: string;
  word: string;
  challengerId: string;
  challengerName: string;
  votes: Record<string, "ACCEPT" | "REJECT">; // keyed by voter playerId
  openedAt: number;
}

export interface LetterRushRoom {
  roomCode: string;
  hostUserId: string;
  settings: CreateLetterRushRoomInput;
  phase: LetterRushPhase;
  currentRound: number;
  currentLetter: string;
  usedLetters: string[];
  players: Map<string, LetterRushPlayer>;
  socketToPlayer: Map<string, { roomCode: string; playerId: string }>;
  tvSockets: Set<string>;
  // Round state
  drafts: Record<string, Record<string, string>>; // [playerId][categoryId] = word
  rejectedKeys: Set<string>;
  acceptedOverrideKeys: Set<string>;
  aiNotes: Record<string, string>;
  aiJudgedThisRound: boolean;
  lastScoring: LetterRushRoundScoreResult | null;
  activeChallenge: LetterRushChallenge | null;
  stoppedByPlayerId: string | null;
  stoppedByPlayerName: string | null;
  // Timer
  timerEndsAt: number | null;
  timerDurationSec: number;
  timerHandle: ReturnType<typeof setTimeout> | null;
  spinHandle: ReturnType<typeof setTimeout> | null;
  createdAt: number;
}

const PLAYER_COLORS = [
  "#E11D48",
  "#0EA5E9",
  "#10B981",
  "#F59E0B",
  "#8B5CF6",
  "#F97316",
  "#EC4899",
  "#14B8A6",
  "#6366F1",
  "#84CC16",
  "#EF4444",
  "#06B6D4",
];

const DEFAULT_AVATARS = [
  "/images/avatars/falcon.svg",
  "/images/avatars/astronaut.svg",
  "/images/avatars/owl.svg",
  "/images/avatars/lion.svg",
  "/images/avatars/fox.svg",
  "/images/avatars/panda.svg",
  "/images/avatars/cat.svg",
  "/images/avatars/robot.svg",
];

function generateLetterRushCode(existing: Map<string, LetterRushRoom>): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  for (let attempt = 0; attempt < 20; attempt++) {
    let suffix = "";
    for (let i = 0; i < 4; i++) {
      suffix += alphabet[Math.floor(Math.random() * alphabet.length)];
    }
    const code = `LR${suffix}`;
    if (!existing.has(code)) return code;
  }
  return `LR${Date.now().toString(36).slice(-4).toUpperCase()}`;
}

export class LetterRushManager {
  private rooms = new Map<string, LetterRushRoom>();
  private io: SocketIOServer | null = null;

  attachIO(io: SocketIOServer): void {
    this.io = io;
    this.registerSocketHandlers(io);
  }

  hasRoom(code: string): boolean {
    return this.rooms.has(code.trim().toUpperCase());
  }

  getRoom(code: string): LetterRushRoom | undefined {
    return this.rooms.get(code.trim().toUpperCase());
  }

  createRoom(
    hostUserId: string,
    settings: CreateLetterRushRoomInput
  ): LetterRushRoom {
    const roomCode = generateLetterRushCode(this.rooms);
    const room: LetterRushRoom = {
      roomCode,
      hostUserId,
      settings,
      phase: "LOBBY",
      currentRound: 0,
      currentLetter: "",
      usedLetters: [],
      players: new Map(),
      socketToPlayer: new Map(),
      tvSockets: new Set(),
      drafts: {},
      rejectedKeys: new Set(),
      acceptedOverrideKeys: new Set(),
      aiNotes: {},
      aiJudgedThisRound: false,
      lastScoring: null,
      activeChallenge: null,
      stoppedByPlayerId: null,
      stoppedByPlayerName: null,
      timerEndsAt: null,
      timerDurationSec: settings.roundSeconds,
      timerHandle: null,
      spinHandle: null,
      createdAt: Date.now(),
    };
    this.rooms.set(roomCode, room);
    this.persistHistory(room);
    return room;
  }

  private persistHistory(room: LetterRushRoom): void {
    const sorted = Array.from(room.players.values()).sort(
      (a, b) => b.totalScore - a.totalScore
    );
    const isFinished = room.phase === "GAME_OVER";
    const winnerName =
      isFinished && sorted.length > 0 ? sorted[0].displayName : null;

    persistArcadeSession({
      roomCode: room.roomCode,
      gameType: "LETTER_RUSH",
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
  }): LetterRushPlayer {
    const room = this.getRoom(params.roomCode);
    if (!room) throw new Error("ROOM_NOT_FOUND");
    if (room.players.size >= 12) {
      // Allow existing logged-in player to reconnect even at 12
      const existingByUser = params.userId
        ? Array.from(room.players.values()).find((p) => p.userId === params.userId)
        : undefined;
      if (!existingByUser) throw new Error("ROOM_FULL");
    }

    // Reuse existing player record if same authenticated user re-joins!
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

    const idx = room.players.size;
    const id = crypto.randomUUID();
    const token = crypto.randomBytes(18).toString("hex");
    const isController =
      params.userId === room.hostUserId || room.players.size === 0;

    const player: LetterRushPlayer = {
      id,
      token,
      userId: params.userId,
      displayName: params.displayName,
      avatarUrl:
        params.avatarUrl || DEFAULT_AVATARS[idx % DEFAULT_AVATARS.length],
      color: PLAYER_COLORS[idx % PLAYER_COLORS.length],
      isController,
      isConnected: false,
      totalScore: 0,
      lastRoundScore: 0,
      totalUniqueWords: 0,
      stopTriggersCount: 0,
      filledCount: 0,
      hasSubmittedAll: false,
    };

    room.players.set(id, player);
    room.drafts[id] = {};
    this.broadcastState(room);
    return player;
  }

  private pickNextLetter(room: LetterRushRoom): string {
    const pool =
      room.settings.language === "EN"
        ? [...ENGLISH_LETTERS_ALL]
        : room.settings.easyLettersOnly
          ? [...ARABIC_LETTERS_EASY]
          : [...ARABIC_LETTERS_ALL];

    const available = pool.filter((l) => !room.usedLetters.includes(l));
    const source = available.length > 0 ? available : pool;
    const chosen = source[Math.floor(Math.random() * source.length)];
    room.usedLetters.push(chosen);
    return chosen;
  }

  private clearTimers(room: LetterRushRoom): void {
    if (room.timerHandle) {
      clearTimeout(room.timerHandle);
      room.timerHandle = null;
    }
    if (room.spinHandle) {
      clearTimeout(room.spinHandle);
      room.spinHandle = null;
    }
  }

  startNextRound(room: LetterRushRoom): void {
    if (room.players.size < 1) {
      throw new Error("At least 1 player must join first");
    }
    this.clearTimers(room);

    room.currentRound += 1;
    room.currentLetter = this.pickNextLetter(room);
    room.phase = "SPINNING";
    room.drafts = {};
    room.rejectedKeys = new Set();
    room.acceptedOverrideKeys = new Set();
    room.aiNotes = {};
    room.aiJudgedThisRound = false;
    room.lastScoring = null;
    room.activeChallenge = null;
    room.stoppedByPlayerId = null;
    room.stoppedByPlayerName = null;
    room.timerEndsAt = null;

    for (const p of room.players.values()) {
      p.filledCount = 0;
      p.hasSubmittedAll = false;
      p.lastRoundScore = 0;
      room.drafts[p.id] = {};
    }

    this.broadcastState(room);

    // 2.6-second dramatic Letter Wheel spin, then open TYPING!
    room.spinHandle = setTimeout(() => {
      room.spinHandle = null;
      room.phase = "TYPING";
      room.timerDurationSec = room.settings.roundSeconds;
      room.timerEndsAt = Date.now() + room.settings.roundSeconds * 1000;
      this.broadcastState(room);

      room.timerHandle = setTimeout(() => {
        this.lockRoundAndScore(room);
      }, room.settings.roundSeconds * 1000);
    }, 2600);
  }

  triggerStop(room: LetterRushRoom, playerId: string): void {
    if (room.phase !== "TYPING") return;
    if (!room.settings.allowStopButton) return;
    if (room.stoppedByPlayerId) return; // Already triggered!

    const player = room.players.get(playerId);
    if (!player) return;

    // Require player to have filled every category with a valid starting-letter word before slamming STOP!
    const playerDraft = room.drafts[playerId] || {};
    const allFilledValid = room.settings.categories.every((cat) =>
      wordStartsWithTargetLetter(
        playerDraft[cat.id] || "",
        room.currentLetter,
        room.settings.language
      )
    );
    if (!allFilledValid) {
      throw new Error(
        room.settings.language === "AR"
          ? `يجب كتابة كلمة صحيحة تبدأ بحرف «${room.currentLetter}» في جميع الخانات قبل الضغط على ستوب!`
          : `Fill every category with a valid word starting with "${room.currentLetter}" before pressing STOP!`
      );
    }

    room.stoppedByPlayerId = player.id;
    room.stoppedByPlayerName = player.displayName;
    player.stopTriggersCount += 1;

    const remainingMs = room.timerEndsAt ? room.timerEndsAt - Date.now() : 0;
    const stopMs = room.settings.stopCountdownSeconds * 1000;
    if (remainingMs > stopMs) {
      if (room.timerHandle) clearTimeout(room.timerHandle);
      room.timerDurationSec = room.settings.stopCountdownSeconds;
      room.timerEndsAt = Date.now() + stopMs;
      room.timerHandle = setTimeout(() => {
        this.lockRoundAndScore(room);
      }, stopMs);
    }

    this.broadcastState(room);
  }

  recalculateReviewScore(room: LetterRushRoom): void {
    room.lastScoring = scoreLetterRushRound({
      letter: room.currentLetter,
      language: room.settings.language,
      categoryIds: room.settings.categories.map((c) => c.id),
      playerIds: Array.from(room.players.keys()),
      answers: room.drafts,
      rejectedKeys: room.rejectedKeys,
      acceptedOverrideKeys: room.acceptedOverrideKeys,
      aiNotes: room.aiNotes,
      uniquePoints: room.settings.uniquePoints,
      duplicatePoints: room.settings.duplicatePoints,
    });
  }

  /**
   * Direct computer/TV host override: mark any non-empty player answer as REJECTED (0 pts)
   * or ACCEPTED (recalculating unique/duplicate points across all players immediately!).
   */
  hostJudgeCell(
    room: LetterRushRoom,
    targetPlayerId: string,
    categoryId: string,
    decision?: "ACCEPT" | "REJECT"
  ): void {
    if (room.phase !== "REVIEW") return;
    if (!room.players.has(targetPlayerId)) return;
    const raw = (room.drafts[targetPlayerId]?.[categoryId] || "").trim();
    if (!raw) return;

    const key = `${targetPlayerId}:${categoryId}`;
    const existingStatus = room.lastScoring?.cells?.[targetPlayerId]?.[categoryId]?.status;

    const nextDecision: "ACCEPT" | "REJECT" =
      decision ??
      (existingStatus === "REJECTED" || existingStatus === "INVALID_LETTER"
        ? "ACCEPT"
        : "REJECT");

    if (nextDecision === "REJECT") {
      room.rejectedKeys.add(key);
      room.acceptedOverrideKeys.delete(key);
    } else {
      room.rejectedKeys.delete(key);
      if (
        !wordStartsWithTargetLetter(
          raw,
          room.currentLetter,
          room.settings.language
        )
      ) {
        room.acceptedOverrideKeys.add(key);
      }
    }

    if (room.activeChallenge?.key === key) {
      room.activeChallenge = null;
    }

    this.recalculateReviewScore(room);
    this.broadcastState(room);
  }

  lockRoundAndScore(room: LetterRushRoom): void {
    if (room.phase !== "TYPING") return;
    this.clearTimers(room);
    room.timerEndsAt = null;
    room.phase = "REVIEW";
    this.recalculateReviewScore(room);
    this.broadcastState(room);
  }

  private aiJudgeInFlight = new Set<string>();

  private canControl(room: LetterRushRoom, socketId: string): boolean {
    if (room.tvSockets.has(socketId)) return true;
    const link = room.socketToPlayer.get(socketId);
    if (!link) return false;
    return Boolean(room.players.get(link.playerId)?.isController);
  }

  kickPlayer(room: LetterRushRoom, playerId: string): void {
    if (!room.players.has(playerId)) return;
    room.players.delete(playerId);
    delete room.drafts[playerId];
    for (const [sid, link] of room.socketToPlayer.entries()) {
      if (link.playerId === playerId) room.socketToPlayer.delete(sid);
    }
    ensureLiveController(room.players, room.hostUserId);
    if (room.phase === "REVIEW") {
      if (room.activeChallenge?.targetPlayerId === playerId) {
        room.activeChallenge = null;
      }
      this.recalculateReviewScore(room);
    }
    this.broadcastState(room);
  }

  openChallenge(
    room: LetterRushRoom,
    challengerId: string,
    targetPlayerId: string,
    categoryId: string
  ): void {
    if (room.phase !== "REVIEW") return;
    if (room.activeChallenge) return; // Don't overwrite an active challenge!
    const challenger = room.players.get(challengerId);
    const target = room.players.get(targetPlayerId);
    if (!challenger || !target) return;

    const word = (room.drafts[targetPlayerId]?.[categoryId] || "").trim();
    if (!word) return;

    // Cannot challenge own word or an already INVALID_LETTER word!
    if (challengerId === targetPlayerId) return;
    const existingCell = room.lastScoring?.cells?.[targetPlayerId]?.[categoryId];
    if (existingCell?.status === "INVALID_LETTER") return;

    const key = `${targetPlayerId}:${categoryId}`;

    // In 2-player rooms, only TV/Controller arbitrates directly (no unilateral opponent griefing!)
    if (room.players.size <= 2) {
      if (!challenger.isController) return;
      if (room.rejectedKeys.has(key)) {
        room.rejectedKeys.delete(key);
      } else {
        room.rejectedKeys.add(key);
      }
      this.recalculateReviewScore(room);
      this.broadcastState(room);
      return;
    }

    const initialVote: "ACCEPT" | "REJECT" = room.rejectedKeys.has(key)
      ? "ACCEPT"
      : "REJECT";

    room.activeChallenge = {
      key,
      targetPlayerId,
      targetPlayerName: target.displayName,
      categoryId,
      word,
      challengerId,
      challengerName: challenger.displayName,
      votes: { [challengerId]: initialVote },
      openedAt: Date.now(),
    };
    this.evaluateChallengeVotes(room);
    this.broadcastState(room);
  }

  private evaluateChallengeVotes(room: LetterRushRoom): void {
    const ch = room.activeChallenge;
    if (!ch) return;

    const eligibleIds = Array.from(room.players.values())
      .filter((p) => p.id !== ch.targetPlayerId && p.isConnected)
      .map((p) => p.id);

    const eligibleCount = Math.max(1, eligibleIds.length);
    const activeVotes = Object.entries(ch.votes)
      .filter(([vid]) => eligibleIds.length === 0 || eligibleIds.includes(vid))
      .map(([, v]) => v);

    const rejectVotes = activeVotes.filter((v) => v === "REJECT").length;
    const acceptVotes = activeVotes.filter((v) => v === "ACCEPT").length;
    const majority = Math.floor(eligibleCount / 2) + 1;

    if (rejectVotes >= majority) {
      room.rejectedKeys.add(ch.key);
      room.activeChallenge = null;
      this.recalculateReviewScore(room);
    } else if (acceptVotes >= majority) {
      room.rejectedKeys.delete(ch.key);
      room.activeChallenge = null;
      this.recalculateReviewScore(room);
    } else if (eligibleIds.length > 0 && activeVotes.length >= eligibleCount) {
      // Exact tie with all eligible voters voted -> Benefit of the doubt (ACCEPT) so court never stalls!
      room.rejectedKeys.delete(ch.key);
      room.activeChallenge = null;
      this.recalculateReviewScore(room);
    }
  }

  voteChallenge(
    room: LetterRushRoom,
    voterId: string,
    decision: "ACCEPT" | "REJECT"
  ): void {
    if (room.phase !== "REVIEW" || !room.activeChallenge) return;
    const ch = room.activeChallenge;
    if (voterId === ch.targetPlayerId) return;
    if (!room.players.has(voterId)) return;

    ch.votes[voterId] = decision;
    this.evaluateChallengeVotes(room);
    this.broadcastState(room);
  }

  closeChallenge(room: LetterRushRoom, forceDecision?: "ACCEPT" | "REJECT"): void {
    if (!room.activeChallenge) return;
    if (forceDecision === "REJECT") {
      room.rejectedKeys.add(room.activeChallenge.key);
    } else if (forceDecision === "ACCEPT") {
      room.rejectedKeys.delete(room.activeChallenge.key);
    }
    room.activeChallenge = null;
    this.recalculateReviewScore(room);
    this.broadcastState(room);
  }

  async runAiJudge(room: LetterRushRoom): Promise<void> {
    if (room.phase !== "REVIEW") return;
    if (this.aiJudgeInFlight.has(room.roomCode)) {
      throw new Error("AI Judge is already evaluating this round");
    }
    if (!(await isGeminiConfigured())) {
      throw new Error("Gemini API key is not configured in Admin Settings");
    }

    const capturedRound = room.currentRound;
    this.aiJudgeInFlight.add(room.roomCode);

    try {
      const entries: Array<{ key: string; categoryId: string; word: string }> = [];
      for (const [pid, catMap] of Object.entries(room.drafts)) {
        for (const cat of room.settings.categories) {
          const w = (catMap[cat.id] || "").trim();
          if (w) entries.push({ key: `${pid}:${cat.id}`, categoryId: cat.id, word: w });
        }
      }

      const verdicts = await judgeLetterRushRoundWithGemini({
        letter: room.currentLetter,
        language: room.settings.language,
        categories: room.settings.categories,
        entries,
      });

      // Guard against stale async AI response if round advanced or reset while Gemini ran!
      if (room.phase !== "REVIEW" || room.currentRound !== capturedRound) {
        return;
      }

      for (const v of verdicts) {
        room.aiNotes[v.key] = v.reason;
        if (!v.valid) {
          room.rejectedKeys.add(v.key);
        } else {
          room.rejectedKeys.delete(v.key);
        }
      }

      room.aiJudgedThisRound = true;
      room.activeChallenge = null;
      this.recalculateReviewScore(room);
      this.broadcastState(room);
    } finally {
      this.aiJudgeInFlight.delete(room.roomCode);
    }
  }

  commitRoundScores(room: LetterRushRoom): void {
    if (room.phase !== "REVIEW") return;
    room.activeChallenge = null;
    this.recalculateReviewScore(room);

    if (room.lastScoring) {
      for (const p of room.players.values()) {
        const earned = room.lastScoring.roundTotals[p.id] || 0;
        const uniq = room.lastScoring.uniqueCounts[p.id] || 0;
        p.lastRoundScore = earned;
        p.totalScore += earned;
        p.totalUniqueWords += uniq;
      }
    }

    room.phase =
      room.currentRound >= room.settings.totalRounds
        ? "GAME_OVER"
        : "ROUND_RESULTS";
    this.broadcastState(room);
  }

  resetForRematch(room: LetterRushRoom): void {
    this.clearTimers(room);
    room.phase = "LOBBY";
    room.currentRound = 0;
    room.currentLetter = "";
    room.usedLetters = [];
    room.drafts = {};
    room.rejectedKeys = new Set();
    room.acceptedOverrideKeys = new Set();
    room.aiNotes = {};
    room.aiJudgedThisRound = false;
    room.lastScoring = null;
    room.activeChallenge = null;
    room.stoppedByPlayerId = null;
    room.stoppedByPlayerName = null;
    room.timerEndsAt = null;

    for (const p of room.players.values()) {
      p.totalScore = 0;
      p.lastRoundScore = 0;
      p.totalUniqueWords = 0;
      p.stopTriggersCount = 0;
      p.filledCount = 0;
      p.hasSubmittedAll = false;
      room.drafts[p.id] = {};
    }
    this.broadcastState(room);
  }

  serializeRoom(room: LetterRushRoom, viewerPlayerId?: string) {
    const players = Array.from(room.players.values())
      .map((p) => ({
        id: p.id,
        displayName: p.displayName,
        avatarUrl: p.avatarUrl,
        color: p.color,
        isController: p.isController,
        isConnected: p.isConnected,
        totalScore: p.totalScore,
        lastRoundScore: p.lastRoundScore,
        totalUniqueWords: p.totalUniqueWords,
        stopTriggersCount: p.stopTriggersCount,
        filledCount: p.filledCount,
        hasSubmittedAll: p.hasSubmittedAll,
      }))
      .sort((a, b) => b.totalScore - a.totalScore);

    return {
      roomCode: room.roomCode,
      settings: room.settings,
      phase: room.phase,
      currentRound: room.currentRound,
      currentLetter: room.currentLetter,
      usedLetters: room.usedLetters,
      players,
      scoring:
        room.phase === "REVIEW" ||
        room.phase === "ROUND_RESULTS" ||
        room.phase === "GAME_OVER"
          ? room.lastScoring
          : null,
      myDraft: viewerPlayerId ? room.drafts[viewerPlayerId] || {} : undefined,
      activeChallenge: room.activeChallenge,
      aiJudgedThisRound: room.aiJudgedThisRound,
      stoppedByPlayerId: room.stoppedByPlayerId,
      stoppedByPlayerName: room.stoppedByPlayerName,
      timerEndsAt: room.timerEndsAt,
      timerDurationSec: room.timerDurationSec,
      serverNow: Date.now(),
    };
  }

  broadcastState(room: LetterRushRoom): void {
    this.persistHistory(room);
    if (!this.io) return;
    const roomChannel = `lr:${room.roomCode}`;
    const socketIds = this.io.sockets.adapter.rooms.get(roomChannel);
    if (!socketIds) return;

    for (const sid of socketIds) {
      const sock = this.io.sockets.sockets.get(sid);
      if (!sock) continue;
      const link = room.socketToPlayer.get(sid);
      sock.emit("lr:state", this.serializeRoom(room, link?.playerId));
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
          socket.leave(`lr:${prev.roomCode}`);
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
            if (prev.phase === "REVIEW" && prev.activeChallenge) {
              this.evaluateChallengeVotes(prev);
            }
          }
          this.broadcastState(prev);
        }
        boundRoomCode = null;
      };

      socket.on(
        "lr:join_tv",
        async (
          payload: { roomCode: string },
          ack?: (res: { ok: boolean; error?: string }) => void
        ) => {
          const room = this.getRoom(payload.roomCode);
          if (!room) return ack?.({ ok: false, error: "Letter Rush room not found" });
          if (!isVerifiedHostSocket(socket, room.hostUserId)) {
            return ack?.({ ok: false, error: "Only the room host can open TV display" });
          }

          if (boundRoomCode && boundRoomCode !== room.roomCode) detachPrevious();
          room.tvSockets.add(socket.id);
          boundRoomCode = room.roomCode;
          await socket.join(`lr:${room.roomCode}`);
          socket.emit("lr:state", this.serializeRoom(room));
          ack?.({ ok: true });
        }
      );

      socket.on(
        "lr:join_player",
        async (
          payload: { roomCode: string; token: string },
          ack?: (res: { ok: boolean; error?: string; playerId?: string }) => void
        ) => {
          const room = this.getRoom(payload.roomCode);
          if (!room) return ack?.({ ok: false, error: "Letter Rush room not found" });

          const player = Array.from(room.players.values()).find(
            (p) => p.token === payload.token
          );
          if (!player) {
            return ack?.({ ok: false, error: "Player token invalid or expired" });
          }

          if (boundRoomCode && boundRoomCode !== room.roomCode) detachPrevious();
          player.isConnected = true;
          room.socketToPlayer.set(socket.id, {
            roomCode: room.roomCode,
            playerId: player.id,
          });
          ensureLiveController(room.players, room.hostUserId);
          boundRoomCode = room.roomCode;
          await socket.join(`lr:${room.roomCode}`);
          this.broadcastState(room);
          ack?.({ ok: true, playerId: player.id });
        }
      );

      socket.on(
        "lr:start_round",
        (
          payload: { roomCode: string },
          ack?: (res: { ok: boolean; error?: string }) => void
        ) => {
          try {
            const room = this.getRoom(payload.roomCode);
            if (!room) throw new Error("Room not found");
            if (!this.canControl(room, socket.id)) {
              throw new Error("Only the TV host or controller can start the round");
            }
            if (room.phase !== "LOBBY" && room.phase !== "ROUND_RESULTS") {
              throw new Error("Cannot start round in current phase");
            }
            this.startNextRound(room);
            ack?.({ ok: true });
          } catch (err) {
            ack?.({
              ok: false,
              error: err instanceof Error ? err.message : "Failed to start round",
            });
          }
        }
      );

      socket.on(
        "lr:update_draft",
        (payload: { roomCode: string; answers: Record<string, string> }) => {
          const room = this.getRoom(payload.roomCode);
          if (!room || room.phase !== "TYPING") return;
          const link = room.socketToPlayer.get(socket.id);
          if (!link) return;
          const player = room.players.get(link.playerId);
          if (!player) return;

          const clean: Record<string, string> = {};
          let filled = 0;
          for (const cat of room.settings.categories) {
            const val = String(payload.answers?.[cat.id] || "").slice(0, 60);
            clean[cat.id] = val;
            if (val.trim().length >= 2) filled += 1;
          }
          room.drafts[player.id] = clean;
          player.filledCount = filled;
          player.hasSubmittedAll = filled === room.settings.categories.length;
          this.broadcastState(room);
        }
      );

      socket.on(
        "lr:trigger_stop",
        (
          payload: { roomCode: string; answers?: Record<string, string> },
          ack?: (res: { ok: boolean; error?: string }) => void
        ) => {
          try {
            const room = this.getRoom(payload.roomCode);
            if (!room) throw new Error("Room not found");
            // STRICT ANTI-CHEAT: NEVER overwrite drafts after TYPING phase ends!
            if (room.phase !== "TYPING") {
              throw new Error("Round is no longer in typing phase");
            }
            const link = room.socketToPlayer.get(socket.id);
            if (!link) throw new Error("Not joined");

            if (payload.answers) {
              const clean: Record<string, string> = {};
              let filled = 0;
              for (const cat of room.settings.categories) {
                const val = String(payload.answers[cat.id] || "").slice(0, 60);
                clean[cat.id] = val;
                if (val.trim().length >= 2) filled += 1;
              }
              room.drafts[link.playerId] = clean;
              const p = room.players.get(link.playerId);
              if (p) {
                p.filledCount = filled;
                p.hasSubmittedAll = filled === room.settings.categories.length;
              }
            }

            this.triggerStop(room, link.playerId);
            ack?.({ ok: true });
          } catch (err) {
            ack?.({
              ok: false,
              error: err instanceof Error ? err.message : "Could not trigger STOP",
            });
          }
        }
      );

      socket.on(
        "lr:end_typing_early",
        (payload: { roomCode: string }) => {
          const room = this.getRoom(payload.roomCode);
          if (!room || room.phase !== "TYPING") return;
          if (!this.canControl(room, socket.id)) return;
          this.lockRoundAndScore(room);
        }
      );

      socket.on(
        "lr:challenge_word",
        (payload: {
          roomCode: string;
          targetPlayerId: string;
          categoryId: string;
        }) => {
          const room = this.getRoom(payload.roomCode);
          if (!room) return;
          const link = room.socketToPlayer.get(socket.id);
          if (!link) return;
          this.openChallenge(
            room,
            link.playerId,
            payload.targetPlayerId,
            payload.categoryId
          );
        }
      );

      socket.on(
        "lr:vote_challenge",
        (payload: { roomCode: string; decision: "ACCEPT" | "REJECT" }) => {
          const room = this.getRoom(payload.roomCode);
          if (!room) return;
          const link = room.socketToPlayer.get(socket.id);
          if (!link) return;
          this.voteChallenge(room, link.playerId, payload.decision);
        }
      );

      socket.on(
        "lr:close_challenge",
        (payload: { roomCode: string; forceDecision?: "ACCEPT" | "REJECT" }) => {
          const room = this.getRoom(payload.roomCode);
          if (!room || !this.canControl(room, socket.id)) return;
          this.closeChallenge(room, payload.forceDecision);
        }
      );

      socket.on(
        "lr:ai_judge",
        async (
          payload: { roomCode: string },
          ack?: (res: { ok: boolean; error?: string }) => void
        ) => {
          try {
            const room = this.getRoom(payload.roomCode);
            if (!room) throw new Error("Room not found");
            if (!this.canControl(room, socket.id)) {
              throw new Error("Only the host TV or controller can invoke AI Judge");
            }
            await this.runAiJudge(room);
            ack?.({ ok: true });
          } catch (err) {
            ack?.({
              ok: false,
              error: err instanceof Error ? err.message : "AI judge failed",
            });
          }
        }
      );

      socket.on(
        "lr:host_judge_cell",
        (
          payload: {
            roomCode: string;
            targetPlayerId: string;
            categoryId: string;
            decision?: "ACCEPT" | "REJECT";
          },
          ack?: (res: { ok: boolean; error?: string }) => void
        ) => {
          const room = this.getRoom(payload.roomCode);
          if (!room) return ack?.({ ok: false, error: "Room not found" });
          if (!this.canControl(room, socket.id)) {
            return ack?.({
              ok: false,
              error: "Only the TV host or controller can judge answers directly",
            });
          }
          this.hostJudgeCell(
            room,
            payload.targetPlayerId,
            payload.categoryId,
            payload.decision
          );
          ack?.({ ok: true });
        }
      );

      socket.on("lr:commit_round", (payload: { roomCode: string }) => {
        const room = this.getRoom(payload.roomCode);
        if (!room || !this.canControl(room, socket.id)) return;
        this.commitRoundScores(room);
      });

      socket.on("lr:kick_player", (payload: { roomCode: string; playerId: string }) => {
        const room = this.getRoom(payload.roomCode);
        if (!room || !this.canControl(room, socket.id)) return;
        this.kickPlayer(room, payload.playerId);
      });

      socket.on("lr:play_again", (payload: { roomCode: string }) => {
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

export const letterRushManager = new LetterRushManager();
