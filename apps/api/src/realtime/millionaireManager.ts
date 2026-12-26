import crypto from "crypto";
import type { Server as SocketIOServer } from "socket.io";
import {
  computeFiftyFiftyRemovals,
  computeMillionaireSpeedBonus,
  generateAudiencePoll,
  getMillionaireLadder,
  getSafeHavenPayout,
  type CreateMillionaireRoomInput,
  type MillionaireLadderStep,
  type MillionaireLifelineKey,
} from "@mindloop/shared";
import {
  pickMillionaireQuestion,
  type MillionaireQuestionItem,
} from "../data/millionaire-questions.js";
import { persistArcadeSession } from "../services/arcadeHistory.js";
import {
  ensureLiveController,
  isVerifiedHostSocket,
  startRoomGarbageCollector,
} from "./socketAuth.js";

export type MillionairePhase =
  | "LOBBY"
  | "QUESTION_OPEN"
  | "REVEAL"
  | "GAME_OVER";

export type MillionairePlayerStatus = "ACTIVE" | "WALKED_AWAY" | "ELIMINATED";

export interface MillionairePlayer {
  id: string;
  token: string;
  userId: string | null;
  displayName: string;
  avatarUrl: string;
  color: string;
  isController: boolean;
  isConnected: boolean;
  status: MillionairePlayerStatus;
  prizeMoney: number; // Current/Final prize cash ($)
  speedBonus: number; // Cumulative speed tiebreaker / bonus points
  correctCount: number;
  clearedStep: number; // Highest step index answered right (1..totalQuestions)
  lastRoundOutcome: "NONE" | "CORRECT" | "WRONG" | "WALKED_AWAY" | "SPECTATING";
  lastRoundDelta: number;
  usedLifelines: {
    FIFTY_FIFTY: boolean;
    ASK_AUDIENCE: boolean;
    PHONE_FRIEND: boolean;
  };
  // Per-question private lifeline effects (cleared every question!)
  currentEliminatedOptions: number[];
  currentAudiencePoll: [number, number, number, number] | null;
  currentFriendTip: string | null;
}

export interface MillionaireAnswerSubmission {
  optionIndex: number; // 0..3
  submittedAt: number;
  responseMs: number;
}

export interface MillionaireRevealSummary {
  correctIndex: 0 | 1 | 2 | 3;
  explanation: string;
  optionCounts: [number, number, number, number];
  correctPlayerIds: string[];
  wrongPlayerIds: string[];
  walkedAwayPlayerIds: string[];
  fastestPlayerId: string | null;
  fastestResponseMs: number | null;
}

export interface MillionaireRoom {
  roomCode: string;
  hostUserId: string;
  settings: CreateMillionaireRoomInput;
  ladder: MillionaireLadderStep[];
  phase: MillionairePhase;
  currentStepIndex: number; // 0-indexed into ladder (-1 in lobby)
  usedQuestionIds: Set<string>;
  currentQuestion: MillionaireQuestionItem | null;
  questionOpenedAt: number | null;
  answers: Record<string, MillionaireAnswerSubmission>; // playerId -> answer
  walkedAwayThisRound: Set<string>;
  revealSummary: MillionaireRevealSummary | null;
  players: Map<string, MillionairePlayer>;
  socketToPlayer: Map<string, { roomCode: string; playerId: string }>;
  tvSockets: Set<string>;
  timerEndsAt: number | null;
  timerHandle: ReturnType<typeof setTimeout> | null;
  createdAt: number;
}

const PLAYER_COLORS = [
  "#F59E0B",
  "#3B82F6",
  "#10B981",
  "#EC4899",
  "#8B5CF6",
  "#06B6D4",
  "#EF4444",
  "#84CC16",
  "#F97316",
  "#6366F1",
  "#14B8A6",
  "#D946EF",
];

const DEFAULT_AVATARS = [
  "/images/avatars/falcon.svg",
  "/images/avatars/lion.svg",
  "/images/avatars/owl.svg",
  "/images/avatars/fox.svg",
  "/images/avatars/astronaut.svg",
  "/images/avatars/panda.svg",
  "/images/avatars/cat.svg",
  "/images/avatars/robot.svg",
];

function generateMillionaireCode(existing: Map<string, MillionaireRoom>): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  for (let i = 0; i < 20; i++) {
    let suffix = "";
    for (let j = 0; j < 4; j++) {
      suffix += alphabet[Math.floor(Math.random() * alphabet.length)];
    }
    const code = `ML${suffix}`;
    if (!existing.has(code)) return code;
  }
  return `ML${Date.now().toString(36).slice(-4).toUpperCase()}`;
}

export class MillionaireManager {
  private rooms = new Map<string, MillionaireRoom>();
  private io: SocketIOServer | null = null;

  attachIO(io: SocketIOServer): void {
    this.io = io;
    this.registerSocketHandlers(io);
  }

  getRoom(code: string): MillionaireRoom | undefined {
    return this.rooms.get(code.trim().toUpperCase());
  }

  createRoom(
    hostUserId: string,
    settings: CreateMillionaireRoomInput
  ): MillionaireRoom {
    const roomCode = generateMillionaireCode(this.rooms);
    const ladder = getMillionaireLadder(settings.totalQuestions);
    const room: MillionaireRoom = {
      roomCode,
      hostUserId,
      settings,
      ladder,
      phase: "LOBBY",
      currentStepIndex: -1,
      usedQuestionIds: new Set(),
      currentQuestion: null,
      questionOpenedAt: null,
      answers: {},
      walkedAwayThisRound: new Set(),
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

  private persistHistory(room: MillionaireRoom): void {
    const sorted = Array.from(room.players.values()).sort(
      (a, b) => b.prizeMoney + b.speedBonus - (a.prizeMoney + a.speedBonus)
    );
    const isFinished = room.phase === "GAME_OVER";
    const winnerName =
      isFinished && sorted.length > 0 ? sorted[0].displayName : null;

    persistArcadeSession({
      roomCode: room.roomCode,
      gameType: "MILLIONAIRE",
      hostUserId: room.hostUserId,
      name: room.settings.name,
      language: room.settings.language,
      status: isFinished ? "FINISHED" : "IN_PROGRESS",
      currentRound: Math.max(0, room.currentStepIndex + 1),
      totalRounds: room.ladder.length,
      winnerName,
      scoreboard: sorted.map((p) => ({
        name: p.displayName,
        score: p.prizeMoney + p.speedBonus,
        color: p.color,
      })),
    });
  }

  joinPlayer(params: {
    roomCode: string;
    userId: string | null;
    displayName: string;
    avatarUrl?: string | null;
  }): MillionairePlayer {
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

    if (room.phase === "GAME_OVER") throw new Error("GAME_ALREADY_OVER");
    if (room.players.size >= 12) throw new Error("ROOM_FULL");

    const idx = room.players.size;
    const id = crypto.randomUUID();
    const token = crypto.randomBytes(18).toString("hex");
    const player: MillionairePlayer = {
      id,
      token,
      userId: params.userId,
      displayName: params.displayName,
      avatarUrl:
        params.avatarUrl || DEFAULT_AVATARS[idx % DEFAULT_AVATARS.length],
      color: PLAYER_COLORS[idx % PLAYER_COLORS.length],
      isController: params.userId === room.hostUserId || room.players.size === 0,
      isConnected: false,
      status:
        room.phase === "LOBBY"
          ? "ACTIVE"
          : room.settings.mode === "PARTY_POINTS" && room.phase === "REVEAL"
            ? "ACTIVE"
            : "ELIMINATED",
      prizeMoney: 0,
      speedBonus: 0,
      correctCount: 0,
      clearedStep: 0,
      lastRoundOutcome: "NONE",
      lastRoundDelta: 0,
      usedLifelines: {
        FIFTY_FIFTY: false,
        ASK_AUDIENCE: false,
        PHONE_FRIEND: false,
      },
      currentEliminatedOptions: [],
      currentAudiencePoll: null,
      currentFriendTip: null,
    };

    room.players.set(id, player);
    this.broadcastState(room);
    return player;
  }

  private clearTimer(room: MillionaireRoom): void {
    if (room.timerHandle) {
      clearTimeout(room.timerHandle);
      room.timerHandle = null;
    }
    room.timerEndsAt = null;
  }

  private startTimer(
    room: MillionaireRoom,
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

  private getActivePlayers(room: MillionaireRoom): MillionairePlayer[] {
    return Array.from(room.players.values()).filter(
      (p) => p.status === "ACTIVE"
    );
  }

  private canControl(room: MillionaireRoom, socketId: string): boolean {
    if (room.tvSockets.has(socketId)) return true;
    const link = room.socketToPlayer.get(socketId);
    if (!link) return false;
    return Boolean(room.players.get(link.playerId)?.isController);
  }

  kickPlayer(room: MillionaireRoom, playerId: string): void {
    if (!room.players.has(playerId)) return;
    room.players.delete(playerId);
    for (const [sid, link] of room.socketToPlayer.entries()) {
      if (link.playerId === playerId) room.socketToPlayer.delete(sid);
    }
    ensureLiveController(room.players, room.hostUserId);
    if (room.phase === "QUESTION_OPEN") {
      this.checkAutoReveal(room);
    } else {
      this.broadcastState(room);
    }
  }

  startNextQuestion(room: MillionaireRoom): void {
    if (room.phase !== "LOBBY" && room.phase !== "REVEAL") {
      throw new Error("Cannot advance question during the current phase");
    }
    if (room.players.size < 1) {
      throw new Error("At least 1 player must join first");
    }
    this.clearTimer(room);

    // In PARTY_POINTS mode, re-activate any late joiner for the upcoming question!
    if (room.settings.mode === "PARTY_POINTS") {
      for (const p of room.players.values()) {
        p.status = "ACTIVE";
      }
    }

    const activePlayers = this.getActivePlayers(room);
    const nextIdx = room.currentStepIndex + 1;

    if (
      nextIdx >= room.ladder.length ||
      (room.settings.mode === "SURVIVAL" && activePlayers.length === 0)
    ) {
      room.phase = "GAME_OVER";
      this.broadcastState(room);
      return;
    }

    room.currentStepIndex = nextIdx;
    const currentStep = room.ladder[nextIdx];
    room.currentQuestion = pickMillionaireQuestion(
      room.settings.language,
      currentStep.difficulty,
      room.usedQuestionIds
    );
    room.questionOpenedAt = Date.now();
    room.answers = {};
    room.walkedAwayThisRound = new Set();
    room.revealSummary = null;

    // Clear per-question lifeline UI state
    for (const p of room.players.values()) {
      p.currentEliminatedOptions = [];
      p.currentAudiencePoll = null;
      p.currentFriendTip = null;
      p.lastRoundOutcome = p.status === "ACTIVE" ? "NONE" : "SPECTATING";
      p.lastRoundDelta = 0;
    }

    room.phase = "QUESTION_OPEN";
    this.startTimer(room, room.settings.questionSeconds, () => {
      if (room.phase === "QUESTION_OPEN") {
        this.revealCurrentQuestion(room);
      }
    });
    this.broadcastState(room);
  }

  useLifeline(
    room: MillionaireRoom,
    playerId: string,
    lifeline: MillionaireLifelineKey
  ): void {
    if (room.phase !== "QUESTION_OPEN" || !room.currentQuestion) {
      throw new Error("Lifelines can only be used during an open question");
    }
    const player = room.players.get(playerId);
    if (!player) throw new Error("Player not found");
    if (player.status !== "ACTIVE") {
      throw new Error("Only active players can use lifelines");
    }
    if (room.answers[playerId]) {
      throw new Error("You already locked in your final answer");
    }
    const validLifelines: readonly MillionaireLifelineKey[] = [
      "FIFTY_FIFTY",
      "ASK_AUDIENCE",
      "PHONE_FRIEND",
    ];
    if (!validLifelines.includes(lifeline)) {
      throw new Error("Invalid lifeline");
    }
    if (player.usedLifelines[lifeline]) {
      throw new Error("You already used this lifeline");
    }

    const q = room.currentQuestion;
    player.usedLifelines[lifeline] = true;

    if (lifeline === "FIFTY_FIFTY") {
      player.currentEliminatedOptions = computeFiftyFiftyRemovals(
        q.correctIndex
      );
      // If Ask-the-Audience was already used on this question, re-normalize poll so eliminated options become 0%!
      if (player.currentAudiencePoll) {
        const poll: [number, number, number, number] = [
          ...player.currentAudiencePoll,
        ] as [number, number, number, number];
        for (const rm of player.currentEliminatedOptions) poll[rm] = 0;
        const sum = poll.reduce((a, b) => a + b, 0);
        if (sum > 0) {
          const remaining = [0, 1, 2, 3].filter(
            (i) => !player.currentEliminatedOptions.includes(i)
          );
          const p0 = Math.round((poll[remaining[0]] / sum) * 100);
          poll[remaining[0]] = p0;
          poll[remaining[1]] = 100 - p0;
        }
        player.currentAudiencePoll = poll;
      }
    } else if (lifeline === "ASK_AUDIENCE") {
      player.currentAudiencePoll = generateAudiencePoll(
        q.correctIndex,
        q.difficulty,
        player.currentEliminatedOptions
      );
    } else if (lifeline === "PHONE_FRIEND") {
      player.currentFriendTip = q.friendTip;
    }

    this.broadcastState(room);
  }

  walkAway(room: MillionaireRoom, playerId: string): void {
    if (room.phase !== "QUESTION_OPEN") {
      throw new Error("You can only walk away while a question is open");
    }
    if (room.settings.mode !== "SURVIVAL") {
      throw new Error("Walk Away is only available in Survival mode");
    }
    const player = room.players.get(playerId);
    if (!player) throw new Error("Player not found");
    if (player.status !== "ACTIVE") {
      throw new Error("Player is not active");
    }
    if (room.answers[playerId]) {
      throw new Error("Already locked in an answer");
    }
    if (player.prizeMoney <= 0) {
      throw new Error(
        room.settings.language === "AR"
          ? "لا يمكنك الانسحاب قبل كسب أول مبلغ!"
          : "You must win at least the first question before walking away!"
      );
    }

    player.status = "WALKED_AWAY";
    player.lastRoundOutcome = "WALKED_AWAY";
    room.walkedAwayThisRound.add(playerId);

    this.checkAutoReveal(room);
  }

  submitAnswer(
    room: MillionaireRoom,
    playerId: string,
    optionIndex: number
  ): void {
    if (room.phase !== "QUESTION_OPEN" || !room.currentQuestion) {
      throw new Error("No open question right now");
    }
    const player = room.players.get(playerId);
    if (!player) throw new Error("Player not found");
    if (player.status !== "ACTIVE") {
      throw new Error("Only active players can answer");
    }
    if (optionIndex < 0 || optionIndex > 3 || !Number.isInteger(optionIndex)) {
      throw new Error("Invalid option index");
    }
    if (player.currentEliminatedOptions.includes(optionIndex)) {
      throw new Error("That option was eliminated by 50:50");
    }
    if (room.answers[playerId]) {
      throw new Error("Final answer already locked");
    }

    const now = Date.now();
    const responseMs = room.questionOpenedAt
      ? Math.max(50, now - room.questionOpenedAt)
      : 1000;

    room.answers[playerId] = {
      optionIndex,
      submittedAt: now,
      responseMs,
    };

    this.checkAutoReveal(room);
  }

  private checkAutoReveal(room: MillionaireRoom): void {
    const active = this.getActivePlayers(room);
    if (active.length === 0) {
      this.revealCurrentQuestion(room);
      return;
    }
    // Wait for ALL active players (prevents prematurely eliminating a briefly refreshing player!)
    // Host TV / Controller can still click Reveal Answer anytime if someone permanently dropped.
    const allDone = active.every((p) => Boolean(room.answers[p.id]));

    if (allDone) {
      this.revealCurrentQuestion(room);
    } else {
      this.broadcastState(room);
    }
  }

  revealCurrentQuestion(room: MillionaireRoom): void {
    if (room.phase !== "QUESTION_OPEN" || !room.currentQuestion) return;
    this.clearTimer(room);

    const q = room.currentQuestion;
    const step = room.ladder[room.currentStepIndex];
    const optionCounts: [number, number, number, number] = [0, 0, 0, 0];
    const correctPlayerIds: string[] = [];
    const wrongPlayerIds: string[] = [];
    const walkedAwayPlayerIds = Array.from(room.walkedAwayThisRound);

    let fastestPlayerId: string | null = null;
    let fastestResponseMs: number | null = null;

    for (const p of room.players.values()) {
      if (room.walkedAwayThisRound.has(p.id)) {
        continue;
      }
      if (p.status !== "ACTIVE") {
        p.lastRoundOutcome = "SPECTATING";
        p.lastRoundDelta = 0;
        continue;
      }

      const ans = room.answers[p.id];
      if (ans) {
        optionCounts[ans.optionIndex] += 1;
      }

      if (ans && ans.optionIndex === q.correctIndex) {
        correctPlayerIds.push(p.id);
        p.correctCount += 1;
        p.clearedStep = step.stepNumber;
        const speedPts = computeMillionaireSpeedBonus(
          step.prize,
          ans.responseMs,
          room.settings.questionSeconds
        );
        p.speedBonus += speedPts;

        if (room.settings.mode === "SURVIVAL") {
          const prevPrize = p.prizeMoney;
          p.prizeMoney = step.prize;
          p.lastRoundDelta = step.prize - prevPrize;
        } else {
          // PARTY_POINTS: cumulative rung cash + speed bonus!
          const gain = step.prize + speedPts;
          p.prizeMoney += gain;
          p.lastRoundDelta = gain;
        }
        p.lastRoundOutcome = "CORRECT";

        if (
          fastestResponseMs === null ||
          ans.responseMs < fastestResponseMs
        ) {
          fastestResponseMs = ans.responseMs;
          fastestPlayerId = p.id;
        }
      } else {
        wrongPlayerIds.push(p.id);
        p.lastRoundOutcome = "WRONG";

        if (room.settings.mode === "SURVIVAL") {
          const safeMoney = getSafeHavenPayout(
            room.settings.totalQuestions,
            p.clearedStep
          );
          p.lastRoundDelta = safeMoney - p.prizeMoney;
          p.prizeMoney = safeMoney;
          p.status = "ELIMINATED";
        } else {
          p.lastRoundDelta = 0;
        }
      }
    }

    room.revealSummary = {
      correctIndex: q.correctIndex,
      explanation: q.explanation,
      optionCounts,
      correctPlayerIds,
      wrongPlayerIds,
      walkedAwayPlayerIds,
      fastestPlayerId,
      fastestResponseMs,
    };
    room.phase = "REVEAL";
    this.broadcastState(room);
  }

  resetForRematch(room: MillionaireRoom): void {
    this.clearTimer(room);
    room.phase = "LOBBY";
    room.currentStepIndex = -1;
    room.currentQuestion = null;
    room.questionOpenedAt = null;
    room.answers = {};
    room.walkedAwayThisRound = new Set();
    room.revealSummary = null;

    for (const p of room.players.values()) {
      p.status = "ACTIVE";
      p.prizeMoney = 0;
      p.speedBonus = 0;
      p.correctCount = 0;
      p.clearedStep = 0;
      p.lastRoundOutcome = "NONE";
      p.lastRoundDelta = 0;
      p.usedLifelines = {
        FIFTY_FIFTY: false,
        ASK_AUDIENCE: false,
        PHONE_FRIEND: false,
      };
      p.currentEliminatedOptions = [];
      p.currentAudiencePoll = null;
      p.currentFriendTip = null;
    }
    this.broadcastState(room);
  }

  serializeRoom(room: MillionaireRoom, viewerPlayerId?: string) {
    const isRevealOrEnd = room.phase === "REVEAL" || room.phase === "GAME_OVER";
    const viewer = viewerPlayerId ? room.players.get(viewerPlayerId) : null;
    const currentStep =
      room.currentStepIndex >= 0 ? room.ladder[room.currentStepIndex] : null;

    const players = Array.from(room.players.values())
      .map((p) => ({
        id: p.id,
        displayName: p.displayName,
        avatarUrl: p.avatarUrl,
        color: p.color,
        isController: p.isController,
        isConnected: p.isConnected,
        status: p.status,
        prizeMoney: p.prizeMoney,
        speedBonus: p.speedBonus,
        correctCount: p.correctCount,
        clearedStep: p.clearedStep,
        lastRoundOutcome: p.lastRoundOutcome,
        lastRoundDelta: p.lastRoundDelta,
        hasLockedAnswer: Boolean(room.answers[p.id]),
        // Reveal chosen option ONLY in REVEAL/GAME_OVER (or to the player themselves!)
        chosenOptionIndex:
          isRevealOrEnd || p.id === viewerPlayerId
            ? (room.answers[p.id]?.optionIndex ?? null)
            : null,
        usedLifelines: p.usedLifelines,
      }))
      .sort((a, b) => {
        if (b.prizeMoney !== a.prizeMoney) return b.prizeMoney - a.prizeMoney;
        return b.speedBonus - a.speedBonus;
      });

    const activeRemainingCount = Array.from(room.players.values()).filter(
      (p) => p.status === "ACTIVE"
    ).length;

    const willEndNext =
      room.phase !== "LOBBY" &&
      (room.currentStepIndex + 1 >= room.ladder.length ||
        (room.settings.mode === "SURVIVAL" && activeRemainingCount === 0));

    return {
      roomCode: room.roomCode,
      settings: room.settings,
      ladder: room.ladder,
      phase: room.phase,
      currentStepIndex: room.currentStepIndex,
      currentStep,
      activeRemainingCount,
      willEndNext,
      // Strict anti-cheat: correctIndex & explanation NEVER sent while QUESTION_OPEN!
      question: room.currentQuestion
        ? {
            category: room.currentQuestion.category,
            difficulty: room.currentQuestion.difficulty,
            text: room.currentQuestion.question,
            options: room.currentQuestion.options,
            correctIndex: isRevealOrEnd ? room.currentQuestion.correctIndex : null,
            explanation: isRevealOrEnd ? room.currentQuestion.explanation : "",
          }
        : null,
      revealSummary: isRevealOrEnd ? room.revealSummary : null,
      // Strictly PRIVATE per-player lifeline feedback!
      myLifelineState: viewer
        ? {
            usedLifelines: viewer.usedLifelines,
            eliminatedOptions: viewer.currentEliminatedOptions,
            audiencePoll: viewer.currentAudiencePoll,
            friendTip: viewer.currentFriendTip,
            safeHavenIfWrong: getSafeHavenPayout(
              room.settings.totalQuestions,
              viewer.clearedStep
            ),
          }
        : null,
      players,
      timerEndsAt: room.timerEndsAt,
      serverNow: Date.now(),
    };
  }

  broadcastState(room: MillionaireRoom): void {
    this.persistHistory(room);
    if (!this.io) return;
    const channel = `ml:${room.roomCode}`;
    const socketIds = this.io.sockets.adapter.rooms.get(channel);
    if (!socketIds) return;

    for (const sid of socketIds) {
      const sock = this.io.sockets.sockets.get(sid);
      if (!sock) continue;
      const isTv = room.tvSockets.has(sid);
      const link = room.socketToPlayer.get(sid);
      sock.emit(
        "ml:state",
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
          socket.leave(`ml:${prev.roomCode}`);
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
        "ml:join_tv",
        async (
          payload: { roomCode: string },
          ack?: (res: { ok: boolean; error?: string }) => void
        ) => {
          const room = this.getRoom(payload.roomCode);
          if (!room) {
            return ack?.({ ok: false, error: "Millionaire room not found" });
          }
          if (!isVerifiedHostSocket(socket, room.hostUserId)) {
            return ack?.({ ok: false, error: "Only the room host can open TV display" });
          }
          if (boundRoomCode && boundRoomCode !== room.roomCode) detachPrevious();
          room.tvSockets.add(socket.id);
          boundRoomCode = room.roomCode;
          await socket.join(`ml:${room.roomCode}`);
          socket.emit("ml:state", this.serializeRoom(room));
          ack?.({ ok: true });
        }
      );

      socket.on(
        "ml:join_player",
        async (
          payload: { roomCode: string; token: string },
          ack?: (res: { ok: boolean; error?: string; playerId?: string }) => void
        ) => {
          const room = this.getRoom(payload.roomCode);
          if (!room) {
            return ack?.({ ok: false, error: "Millionaire room not found" });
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
          await socket.join(`ml:${room.roomCode}`);
          this.broadcastState(room);
          ack?.({ ok: true, playerId: player.id });
        }
      );

      socket.on(
        "ml:start_next",
        (
          payload: { roomCode: string },
          ack?: (res: { ok: boolean; error?: string }) => void
        ) => {
          try {
            const room = this.getRoom(payload.roomCode);
            if (!room) throw new Error("Room not found");
            if (!this.canControl(room, socket.id)) {
              throw new Error("Only the host TV or controller can advance");
            }
            this.startNextQuestion(room);
            ack?.({ ok: true });
          } catch (err) {
            ack?.({
              ok: false,
              error: err instanceof Error ? err.message : "Could not advance",
            });
          }
        }
      );

      socket.on(
        "ml:submit_answer",
        (
          payload: { roomCode: string; optionIndex: number },
          ack?: (res: { ok: boolean; error?: string }) => void
        ) => {
          try {
            const room = this.getRoom(payload.roomCode);
            if (!room) throw new Error("Room not found");
            const link = room.socketToPlayer.get(socket.id);
            if (!link) throw new Error("Join first");
            this.submitAnswer(room, link.playerId, payload.optionIndex);
            ack?.({ ok: true });
          } catch (err) {
            ack?.({
              ok: false,
              error: err instanceof Error ? err.message : "Answer failed",
            });
          }
        }
      );

      socket.on(
        "ml:use_lifeline",
        (
          payload: { roomCode: string; lifeline: MillionaireLifelineKey },
          ack?: (res: { ok: boolean; error?: string }) => void
        ) => {
          try {
            const room = this.getRoom(payload.roomCode);
            if (!room) throw new Error("Room not found");
            const link = room.socketToPlayer.get(socket.id);
            if (!link) throw new Error("Join first");
            this.useLifeline(room, link.playerId, payload.lifeline);
            ack?.({ ok: true });
          } catch (err) {
            ack?.({
              ok: false,
              error: err instanceof Error ? err.message : "Lifeline failed",
            });
          }
        }
      );

      socket.on(
        "ml:walk_away",
        (
          payload: { roomCode: string },
          ack?: (res: { ok: boolean; error?: string }) => void
        ) => {
          try {
            const room = this.getRoom(payload.roomCode);
            if (!room) throw new Error("Room not found");
            const link = room.socketToPlayer.get(socket.id);
            if (!link) throw new Error("Join first");
            this.walkAway(room, link.playerId);
            ack?.({ ok: true });
          } catch (err) {
            ack?.({
              ok: false,
              error: err instanceof Error ? err.message : "Walk away failed",
            });
          }
        }
      );

      socket.on("ml:force_reveal", (payload: { roomCode: string }) => {
        const room = this.getRoom(payload.roomCode);
        if (!room || !this.canControl(room, socket.id)) return;
        try {
          if (room.phase === "QUESTION_OPEN") {
            this.revealCurrentQuestion(room);
          } else if (room.phase === "REVEAL") {
            this.startNextQuestion(room);
          }
        } catch {}
      });

      socket.on("ml:kick_player", (payload: { roomCode: string; playerId: string }) => {
        const room = this.getRoom(payload.roomCode);
        if (!room || !this.canControl(room, socket.id)) return;
        this.kickPlayer(room, payload.playerId);
      });

      socket.on("ml:play_again", (payload: { roomCode: string }) => {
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

export const millionaireManager = new MillionaireManager();
