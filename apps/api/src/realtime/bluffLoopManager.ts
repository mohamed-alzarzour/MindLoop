import crypto from "crypto";
import type { Server as SocketIOServer } from "socket.io";
import {
  buildBluffOptions,
  lieMatchesRealTruth,
  normalizeLetterRushWord,
  scoreBluffRound,
  type BluffOption,
  type BluffRoundScoreSummary,
  type CreateBluffLoopRoomInput,
} from "@mindloop/shared";
import { pickBluffPrompt, type BluffPromptItem } from "../data/bluff-prompts.js";
import { persistArcadeSession } from "../services/arcadeHistory.js";
import {
  ensureLiveController,
  isVerifiedHostSocket,
  startRoomGarbageCollector,
} from "./socketAuth.js";

export type BluffPhase =
  | "LOBBY"
  | "WRITING_LIES"
  | "VOTING"
  | "REVEAL"
  | "GAME_OVER";

export interface BluffPlayer {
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
  totalFooledCount: number;
  totalTruthsFound: number;
}

export interface BluffLoopRoom {
  roomCode: string;
  hostUserId: string;
  settings: CreateBluffLoopRoomInput;
  phase: BluffPhase;
  currentRound: number;
  usedPromptIds: Set<string>;
  roundParticipantIds: Set<string>;
  currentPrompt: BluffPromptItem | null;
  playerLies: Record<string, string>; // playerId -> lie text
  options: BluffOption[];
  votes: Record<string, string>; // voterPlayerId -> optionId
  revealSummary: BluffRoundScoreSummary | null;
  players: Map<string, BluffPlayer>;
  socketToPlayer: Map<string, { roomCode: string; playerId: string }>;
  tvSockets: Set<string>;
  timerEndsAt: number | null;
  timerHandle: ReturnType<typeof setTimeout> | null;
  createdAt: number;
}

const PLAYER_COLORS = [
  "#EC4899",
  "#8B5CF6",
  "#0EA5E9",
  "#10B981",
  "#F59E0B",
  "#EF4444",
  "#14B8A6",
  "#6366F1",
  "#F97316",
  "#84CC16",
];

const DEFAULT_AVATARS = [
  "/images/avatars/fox.svg",
  "/images/avatars/panda.svg",
  "/images/avatars/cat.svg",
  "/images/avatars/owl.svg",
  "/images/avatars/falcon.svg",
  "/images/avatars/astronaut.svg",
  "/images/avatars/lion.svg",
  "/images/avatars/robot.svg",
];

function generateBluffCode(existing: Map<string, BluffLoopRoom>): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  for (let i = 0; i < 20; i++) {
    let suffix = "";
    for (let j = 0; j < 4; j++) {
      suffix += alphabet[Math.floor(Math.random() * alphabet.length)];
    }
    const code = `BF${suffix}`;
    if (!existing.has(code)) return code;
  }
  return `BF${Date.now().toString(36).slice(-4).toUpperCase()}`;
}

export class BluffLoopManager {
  private rooms = new Map<string, BluffLoopRoom>();
  private io: SocketIOServer | null = null;

  attachIO(io: SocketIOServer): void {
    this.io = io;
    this.registerSocketHandlers(io);
  }

  getRoom(code: string): BluffLoopRoom | undefined {
    return this.rooms.get(code.trim().toUpperCase());
  }

  createRoom(
    hostUserId: string,
    settings: CreateBluffLoopRoomInput
  ): BluffLoopRoom {
    const roomCode = generateBluffCode(this.rooms);
    const room: BluffLoopRoom = {
      roomCode,
      hostUserId,
      settings,
      phase: "LOBBY",
      currentRound: 0,
      usedPromptIds: new Set(),
      roundParticipantIds: new Set(),
      currentPrompt: null,
      playerLies: {},
      options: [],
      votes: {},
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

  private persistHistory(room: BluffLoopRoom): void {
    const sorted = Array.from(room.players.values()).sort(
      (a, b) => b.totalScore - a.totalScore
    );
    const isFinished = room.phase === "GAME_OVER";
    const winnerName =
      isFinished && sorted.length > 0 ? sorted[0].displayName : null;

    persistArcadeSession({
      roomCode: room.roomCode,
      gameType: "BLUFF_LOOP",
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
  }): BluffPlayer {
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

    if (room.players.size >= 10) throw new Error("ROOM_FULL");

    const idx = room.players.size;
    const id = crypto.randomUUID();
    const token = crypto.randomBytes(18).toString("hex");
    const player: BluffPlayer = {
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
      totalFooledCount: 0,
      totalTruthsFound: 0,
    };

    room.players.set(id, player);
    this.broadcastState(room);
    return player;
  }

  private clearTimer(room: BluffLoopRoom): void {
    if (room.timerHandle) {
      clearTimeout(room.timerHandle);
      room.timerHandle = null;
    }
    room.timerEndsAt = null;
  }

  private startTimer(
    room: BluffLoopRoom,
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

  private canControl(room: BluffLoopRoom, socketId: string): boolean {
    if (room.tvSockets.has(socketId)) return true;
    const link = room.socketToPlayer.get(socketId);
    if (!link) return false;
    return Boolean(room.players.get(link.playerId)?.isController);
  }

  private getRoundCheckIds(room: BluffLoopRoom): string[] {
    const activeInRound = Array.from(room.players.values()).filter((p) =>
      room.roundParticipantIds.size > 0
        ? room.roundParticipantIds.has(p.id)
        : true
    );
    const connected = activeInRound.filter((p) => p.isConnected);
    // Avoid premature skip if only 1 of multiple players connected (rest may be refreshing!)
    if (connected.length > 0 && connected.length === activeInRound.length) {
      return connected.map((p) => p.id);
    }
    return (connected.length > 0 && room.socketToPlayer.size > 0
      ? connected
      : activeInRound
    ).map((p) => p.id);
  }

  kickPlayer(room: BluffLoopRoom, playerId: string): void {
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

  private recheckAutoAdvance(room: BluffLoopRoom): void {
    const ids = this.getRoundCheckIds(room);
    if (ids.length === 0) return;
    if (
      room.phase === "WRITING_LIES" &&
      ids.every((id) => Boolean(room.playerLies[id]))
    ) {
      this.openVotingPhase(room);
    } else if (
      room.phase === "VOTING" &&
      ids.every((id) => Boolean(room.votes[id]))
    ) {
      this.revealRound(room);
    }
  }

  startNextRound(room: BluffLoopRoom): void {
    if (room.phase !== "LOBBY" && room.phase !== "REVEAL") {
      throw new Error("Cannot start a new round during the current phase");
    }
    if (room.players.size < 2) {
      throw new Error(
        room.settings.language === "AR"
          ? "تحتاج اللعبة إلى لاعبين اثنين على الأقل!"
          : "At least 2 players must join first"
      );
    }
    this.clearTimer(room);

    if (room.currentRound >= room.settings.totalRounds) {
      room.phase = "GAME_OVER";
      this.broadcastState(room);
      return;
    }

    room.currentRound += 1;
    room.roundParticipantIds = new Set(room.players.keys());
    room.currentPrompt = pickBluffPrompt(
      room.settings.language,
      room.usedPromptIds
    );
    room.playerLies = {};
    room.options = [];
    room.votes = {};
    room.revealSummary = null;
    for (const p of room.players.values()) p.lastRoundDelta = 0;

    room.phase = "WRITING_LIES";
    this.startTimer(room, room.settings.writeSeconds, () => {
      if (room.phase === "WRITING_LIES") this.openVotingPhase(room);
    });
    this.broadcastState(room);
  }

  submitLie(room: BluffLoopRoom, playerId: string, rawLie: string): void {
    if (room.phase !== "WRITING_LIES" || !room.currentPrompt) {
      throw new Error("Not accepting lies right now");
    }
    if (!room.players.has(playerId)) throw new Error("Player not found");
    // Allow mid-WRITING joiners to participate cleanly
    room.roundParticipantIds.add(playerId);

    const trimmed = rawLie.trim().slice(0, 80);
    if (trimmed.length < 2) {
      throw new Error(
        room.settings.language === "AR"
          ? "اكتب كذبة من حرفين على الأقل"
          : "Write a lie with at least 2 characters"
      );
    }

    // Ensure normalized lie is non-empty so it is never silently dropped by buildBluffOptions!
    const norm = normalizeLetterRushWord(trimmed, room.settings.language);
    if (!norm || norm.length < 1) {
      throw new Error(
        room.settings.language === "AR"
          ? "اكتب كذبة بحروف عربية أو أرقام مفهومة!"
          : "Write a lie using valid English letters or numbers!"
      );
    }

    if (
      lieMatchesRealTruth({
        lieText: trimmed,
        truthText: room.currentPrompt.truth,
        acceptedTruths: room.currentPrompt.accepted,
        language: room.settings.language,
      })
    ) {
      throw new Error("MATCHED_TRUTH");
    }

    room.playerLies[playerId] = trimmed;

    const allIds = this.getRoundCheckIds(room);
    const allSubmitted =
      allIds.length > 0 && allIds.every((id) => Boolean(room.playerLies[id]));

    if (allSubmitted) {
      this.openVotingPhase(room);
    } else {
      this.broadcastState(room);
    }
  }

  getSuggestedDecoy(room: BluffLoopRoom, playerId: string): string {
    // STRICT ANTI-CHEAT: Decoy suggestions ONLY allowed while WRITING_LIES (never during VOTING!)
    if (room.phase !== "WRITING_LIES" || !room.currentPrompt) return "";
    const used = new Set(Object.values(room.playerLies).map((v) => v.trim()));
    const fresh = room.currentPrompt.decoys.find((d) => !used.has(d));
    const idx = Math.abs(playerId.charCodeAt(0)) % room.currentPrompt.decoys.length;
    return fresh || room.currentPrompt.decoys[idx];
  }

  openVotingPhase(room: BluffLoopRoom): void {
    if (room.phase !== "WRITING_LIES" || !room.currentPrompt) return;
    this.clearTimer(room);

    room.options = buildBluffOptions({
      truthText: room.currentPrompt.truth,
      language: room.settings.language,
      playerLies: room.playerLies,
      fallbackDecoys: [...room.currentPrompt.decoys],
    });
    room.votes = {};
    room.phase = "VOTING";

    this.startTimer(room, room.settings.voteSeconds, () => {
      if (room.phase === "VOTING") this.revealRound(room);
    });
    this.broadcastState(room);
  }

  submitVote(room: BluffLoopRoom, playerId: string, optionId: string): void {
    if (room.phase !== "VOTING") throw new Error("Not voting right now");
    if (!room.players.has(playerId)) throw new Error("Player not found");
    // Block mid-VOTING sockpuppet joins from voting on existing lies!
    if (
      room.roundParticipantIds.size > 0 &&
      !room.roundParticipantIds.has(playerId)
    ) {
      throw new Error(
        room.settings.language === "AR"
          ? "ستشارك بدايةً من الجولة القادمة!"
          : "You joined mid-vote — you will play starting next round!"
      );
    }

    const opt = room.options.find((o) => o.id === optionId);
    if (!opt) throw new Error("Option not found");
    if (opt.authorPlayerIds.includes(playerId)) {
      throw new Error(
        room.settings.language === "AR"
          ? "لا يمكنك التصويت على كذبتك الخاصة!"
          : "You cannot vote for your own lie!"
      );
    }

    room.votes[playerId] = optionId;

    const allIds = this.getRoundCheckIds(room);
    const allVoted =
      allIds.length > 0 && allIds.every((id) => Boolean(room.votes[id]));

    if (allVoted) {
      this.revealRound(room);
    } else {
      this.broadcastState(room);
    }
  }

  revealRound(room: BluffLoopRoom): void {
    if (room.phase !== "VOTING" || !room.currentPrompt) return;
    this.clearTimer(room);

    const playerNames: Record<string, string> = {};
    for (const p of room.players.values()) {
      playerNames[p.id] = p.displayName;
    }

    const isFinalDouble =
      room.settings.doubleFinalRound &&
      room.currentRound === room.settings.totalRounds;

    const summary = scoreBluffRound({
      options: room.options,
      votes: room.votes,
      playerNames,
      isFinalDouble,
    });

    for (const p of room.players.values()) {
      const delta = summary.playerRoundDeltas[p.id] || 0;
      p.lastRoundDelta = delta;
      p.totalScore += delta;
      p.totalFooledCount += summary.fooledCountDelta[p.id] || 0;
      if (summary.foundTruthIds.includes(p.id)) {
        p.totalTruthsFound += 1;
      }
    }

    room.revealSummary = summary;
    room.phase = "REVEAL";
    this.broadcastState(room);
  }

  resetForRematch(room: BluffLoopRoom): void {
    this.clearTimer(room);
    room.phase = "LOBBY";
    room.currentRound = 0;
    room.currentPrompt = null;
    room.playerLies = {};
    room.options = [];
    room.votes = {};
    room.revealSummary = null;
    for (const p of room.players.values()) {
      p.totalScore = 0;
      p.lastRoundDelta = 0;
      p.totalFooledCount = 0;
      p.totalTruthsFound = 0;
    }
    this.broadcastState(room);
  }

  serializeRoom(room: BluffLoopRoom, viewerPlayerId?: string) {
    const isRevealOrEnd = room.phase === "REVEAL" || room.phase === "GAME_OVER";
    const isFinalDouble =
      room.settings.doubleFinalRound &&
      room.currentRound === room.settings.totalRounds;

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
        totalFooledCount: p.totalFooledCount,
        totalTruthsFound: p.totalTruthsFound,
        hasSubmittedLie: Boolean(room.playerLies[p.id]),
        hasVoted: Boolean(room.votes[p.id]),
      }))
      .sort((a, b) => b.totalScore - a.totalScore);

    return {
      roomCode: room.roomCode,
      settings: room.settings,
      phase: room.phase,
      currentRound: room.currentRound,
      isFinalDouble,
      prompt: room.currentPrompt
        ? {
            category: room.currentPrompt.category,
            text: room.currentPrompt.prompt,
            truth: isRevealOrEnd ? room.currentPrompt.truth : "",
            funFact: isRevealOrEnd ? room.currentPrompt.funFact : "",
          }
        : null,
      // During VOTING: strip isTruth & authors, ONLY tell viewer which option is their own!
      votingOptions:
        room.phase === "VOTING"
          ? room.options.map((o) => ({
              id: o.id,
              text: o.text,
              isMine: viewerPlayerId
                ? o.authorPlayerIds.includes(viewerPlayerId)
                : false,
            }))
          : [],
      myVoteOptionId: viewerPlayerId ? room.votes[viewerPlayerId] || null : null,
      mySubmittedLie: viewerPlayerId
        ? room.playerLies[viewerPlayerId] || null
        : null,
      revealSummary: isRevealOrEnd ? room.revealSummary : null,
      players,
      timerEndsAt: room.timerEndsAt,
      serverNow: Date.now(),
    };
  }

  broadcastState(room: BluffLoopRoom): void {
    this.persistHistory(room);
    if (!this.io) return;
    const channel = `bf:${room.roomCode}`;
    const socketIds = this.io.sockets.adapter.rooms.get(channel);
    if (!socketIds) return;

    for (const sid of socketIds) {
      const sock = this.io.sockets.sockets.get(sid);
      if (!sock) continue;
      const isTv = room.tvSockets.has(sid);
      const link = room.socketToPlayer.get(sid);
      sock.emit(
        "bf:state",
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
          socket.leave(`bf:${prev.roomCode}`);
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
        "bf:join_tv",
        async (
          payload: { roomCode: string },
          ack?: (res: { ok: boolean; error?: string }) => void
        ) => {
          const room = this.getRoom(payload.roomCode);
          if (!room) return ack?.({ ok: false, error: "Bluff Loop room not found" });
          if (!isVerifiedHostSocket(socket, room.hostUserId)) {
            return ack?.({ ok: false, error: "Only the room host can open TV display" });
          }
          if (boundRoomCode && boundRoomCode !== room.roomCode) detachPrevious();
          room.tvSockets.add(socket.id);
          boundRoomCode = room.roomCode;
          await socket.join(`bf:${room.roomCode}`);
          socket.emit("bf:state", this.serializeRoom(room));
          ack?.({ ok: true });
        }
      );

      socket.on(
        "bf:join_player",
        async (
          payload: { roomCode: string; token: string },
          ack?: (res: { ok: boolean; error?: string; playerId?: string }) => void
        ) => {
          const room = this.getRoom(payload.roomCode);
          if (!room) return ack?.({ ok: false, error: "Bluff Loop room not found" });
          const player = Array.from(room.players.values()).find(
            (p) => p.token === payload.token
          );
          if (!player) return ack?.({ ok: false, error: "Invalid player token" });

          if (boundRoomCode && boundRoomCode !== room.roomCode) detachPrevious();
          player.isConnected = true;
          room.socketToPlayer.set(socket.id, {
            roomCode: room.roomCode,
            playerId: player.id,
          });
          ensureLiveController(room.players, room.hostUserId);
          boundRoomCode = room.roomCode;
          await socket.join(`bf:${room.roomCode}`);
          this.broadcastState(room);
          ack?.({ ok: true, playerId: player.id });
        }
      );

      socket.on(
        "bf:start_round",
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
              error: err instanceof Error ? err.message : "Failed to start round",
            });
          }
        }
      );

      socket.on(
        "bf:submit_lie",
        (
          payload: { roomCode: string; text: string },
          ack?: (res: { ok: boolean; code?: string; error?: string }) => void
        ) => {
          try {
            const room = this.getRoom(payload.roomCode);
            if (!room) throw new Error("Room not found");
            const link = room.socketToPlayer.get(socket.id);
            if (!link) throw new Error("Join first");
            this.submitLie(room, link.playerId, payload.text);
            ack?.({ ok: true });
          } catch (err) {
            const msg = err instanceof Error ? err.message : "Submit failed";
            const room = this.getRoom(payload.roomCode);
            if (msg === "MATCHED_TRUTH") {
              ack?.({
                ok: false,
                code: "MATCHED_TRUTH",
                error:
                  room?.settings.language === "AR"
                    ? "🎯 عبقري! أنت كتبت الإجابة الحقيقية بالصدفة — اكتب كذبة مقنعة لتخدع بها أصحابك!"
                    : "🎯 You typed the REAL truth! Write a convincing FAKE lie to fool everyone instead!",
              });
            } else {
              ack?.({ ok: false, error: msg });
            }
          }
        }
      );

      socket.on(
        "bf:suggest_decoy",
        (
          payload: { roomCode: string },
          ack?: (res: { ok: boolean; decoy?: string }) => void
        ) => {
          const room = this.getRoom(payload.roomCode);
          const link = room?.socketToPlayer.get(socket.id);
          if (!room || !link || room.phase !== "WRITING_LIES") {
            return ack?.({ ok: false });
          }
          ack?.({
            ok: true,
            decoy: this.getSuggestedDecoy(room, link.playerId),
          });
        }
      );

      socket.on(
        "bf:submit_vote",
        (
          payload: { roomCode: string; optionId: string },
          ack?: (res: { ok: boolean; error?: string }) => void
        ) => {
          try {
            const room = this.getRoom(payload.roomCode);
            if (!room) throw new Error("Room not found");
            const link = room.socketToPlayer.get(socket.id);
            if (!link) throw new Error("Join first");
            this.submitVote(room, link.playerId, payload.optionId);
            ack?.({ ok: true });
          } catch (err) {
            ack?.({
              ok: false,
              error: err instanceof Error ? err.message : "Vote failed",
            });
          }
        }
      );

      socket.on("bf:force_advance", (payload: { roomCode: string }) => {
        const room = this.getRoom(payload.roomCode);
        if (!room || !this.canControl(room, socket.id)) return;
        try {
          if (room.phase === "WRITING_LIES") this.openVotingPhase(room);
          else if (room.phase === "VOTING") this.revealRound(room);
          else if (room.phase === "REVEAL") this.startNextRound(room);
        } catch {}
      });

      socket.on("bf:kick_player", (payload: { roomCode: string; playerId: string }) => {
        const room = this.getRoom(payload.roomCode);
        if (!room || !this.canControl(room, socket.id)) return;
        this.kickPlayer(room, payload.playerId);
      });

      socket.on("bf:play_again", (payload: { roomCode: string }) => {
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

export const bluffLoopManager = new BluffLoopManager();
