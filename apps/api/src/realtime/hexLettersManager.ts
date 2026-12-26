import crypto from "crypto";
import type { Server as SocketIOServer } from "socket.io";
import {
  findHexWinningPath,
  generateHexBoard,
  matchHexAnswer,
  type CreateHexLettersRoomInput,
  type HexCell,
  type HexTeamId,
} from "@mindloop/shared";
import {
  pickHexQuestionForLetter,
  type HexQuestionItem,
} from "../data/hex-questions.js";
import { persistArcadeSession } from "../services/arcadeHistory.js";
import {
  ensureLiveController,
  isVerifiedHostSocket,
  startRoomGarbageCollector,
} from "./socketAuth.js";

export type HexGamePhase =
  | "LOBBY"
  | "BOARD"
  | "QUESTION_OPEN"
  | "ANSWER_REVEAL"
  | "GAME_OVER";

export interface HexPlayer {
  id: string;
  token: string;
  userId: string | null;
  displayName: string;
  avatarUrl: string;
  team: HexTeamId;
  isController: boolean;
  isConnected: boolean;
  cellsWon: number;
}

export interface HexActiveBuzz {
  playerId: string;
  displayName: string;
  avatarUrl: string;
  team: HexTeamId;
  buzzedAt: number;
}

export interface HexActiveQuestion {
  cellIndex: number;
  letter: string;
  question: HexQuestionItem;
  hintShown: boolean;
  buzz: HexActiveBuzz | null;
  failedTeams: HexTeamId[]; // Teams that already buzzed and missed (steal protection)
  lastAttemptFeedback: string | null;
}

export interface HexLettersRoom {
  roomCode: string;
  hostUserId: string;
  settings: CreateHexLettersRoomInput;
  phase: HexGamePhase;
  cells: HexCell[];
  currentTurnTeam: HexTeamId;
  players: Map<string, HexPlayer>;
  socketToPlayer: Map<string, { roomCode: string; playerId: string }>;
  tvSockets: Set<string>;
  usedQuestionIds: Set<string>;
  activeQuestion: HexActiveQuestion | null;
  winnerTeam: HexTeamId | null;
  winningPath: number[];
  timerEndsAt: number | null;
  timerHandle: ReturnType<typeof setTimeout> | null;
  createdAt: number;
}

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

function generateHexCode(existing: Map<string, HexLettersRoom>): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  for (let i = 0; i < 20; i++) {
    let suffix = "";
    for (let j = 0; j < 4; j++) {
      suffix += alphabet[Math.floor(Math.random() * alphabet.length)];
    }
    const code = `HX${suffix}`;
    if (!existing.has(code)) return code;
  }
  return `HX${Date.now().toString(36).slice(-4).toUpperCase()}`;
}

export class HexLettersManager {
  private rooms = new Map<string, HexLettersRoom>();
  private io: SocketIOServer | null = null;

  attachIO(io: SocketIOServer): void {
    this.io = io;
    this.registerSocketHandlers(io);
  }

  getRoom(code: string): HexLettersRoom | undefined {
    return this.rooms.get(code.trim().toUpperCase());
  }

  createRoom(
    hostUserId: string,
    settings: CreateHexLettersRoomInput
  ): HexLettersRoom {
    const roomCode = generateHexCode(this.rooms);
    const room: HexLettersRoom = {
      roomCode,
      hostUserId,
      settings,
      phase: "LOBBY",
      cells: generateHexBoard(settings.language),
      currentTurnTeam: "RED",
      players: new Map(),
      socketToPlayer: new Map(),
      tvSockets: new Set(),
      usedQuestionIds: new Set(),
      activeQuestion: null,
      winnerTeam: null,
      winningPath: [],
      timerEndsAt: null,
      timerHandle: null,
      createdAt: Date.now(),
    };
    this.rooms.set(roomCode, room);
    this.persistHistory(room);
    return room;
  }

  private persistHistory(room: HexLettersRoom): void {
    const redCells = room.cells.filter((c) => c.owner === "RED").length;
    const greenCells = room.cells.filter((c) => c.owner === "GREEN").length;
    const isFinished = room.phase === "GAME_OVER";
    const winnerName =
      room.winnerTeam === "RED"
        ? room.settings.redTeamName
        : room.winnerTeam === "GREEN"
          ? room.settings.greenTeamName
          : null;

    persistArcadeSession({
      roomCode: room.roomCode,
      gameType: "HEX_LETTERS",
      hostUserId: room.hostUserId,
      name: room.settings.name,
      language: room.settings.language,
      status: isFinished ? "FINISHED" : "IN_PROGRESS",
      currentRound: redCells + greenCells,
      totalRounds: room.cells.length,
      winnerName,
      scoreboard: [
        { name: room.settings.redTeamName, score: redCells, color: "#E11D48" },
        { name: room.settings.greenTeamName, score: greenCells, color: "#10B981" },
      ],
    });
  }

  joinPlayer(params: {
    roomCode: string;
    userId: string | null;
    displayName: string;
    avatarUrl?: string | null;
    preferredTeam?: HexTeamId;
  }): HexPlayer {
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

    const allPlayers = Array.from(room.players.values());
    const redCount = allPlayers.filter((p) => p.team === "RED").length;
    const greenCount = allPlayers.filter((p) => p.team === "GREEN").length;
    const autoTeam: HexTeamId = redCount <= greenCount ? "RED" : "GREEN";

    const id = crypto.randomUUID();
    const token = crypto.randomBytes(18).toString("hex");
    const player: HexPlayer = {
      id,
      token,
      userId: params.userId,
      displayName: params.displayName,
      avatarUrl:
        params.avatarUrl ||
        DEFAULT_AVATARS[room.players.size % DEFAULT_AVATARS.length],
      team: params.preferredTeam || autoTeam,
      isController: params.userId === room.hostUserId || room.players.size === 0,
      isConnected: false,
      cellsWon: 0,
    };

    room.players.set(id, player);
    this.broadcastState(room);
    return player;
  }

  private clearTimer(room: HexLettersRoom): void {
    if (room.timerHandle) {
      clearTimeout(room.timerHandle);
      room.timerHandle = null;
    }
    room.timerEndsAt = null;
  }

  private startTimer(room: HexLettersRoom, seconds: number, onExpire: () => void): void {
    this.clearTimer(room);
    room.timerEndsAt = Date.now() + seconds * 1000;
    room.timerHandle = setTimeout(() => {
      room.timerHandle = null;
      room.timerEndsAt = null;
      onExpire();
    }, seconds * 1000);
  }

  startGame(room: HexLettersRoom): void {
    if (room.phase !== "LOBBY") {
      throw new Error("Game has already started");
    }
    if (room.players.size < 1) {
      throw new Error("At least 1 player must join first");
    }
    this.clearTimer(room);
    room.phase = "BOARD";
    room.winnerTeam = null;
    room.winningPath = [];
    room.activeQuestion = null;
    this.broadcastState(room);
  }

  selectCell(room: HexLettersRoom, cellIndex: number): void {
    if (room.phase !== "BOARD") throw new Error("Cannot select cell right now");
    const cell = room.cells[cellIndex];
    if (!cell) throw new Error("Invalid cell");
    if (cell.owner !== null) throw new Error("This cell is already claimed");

    const q = pickHexQuestionForLetter(
      cell.letter,
      room.settings.language,
      room.usedQuestionIds
    );
    if (!q) throw new Error("No question found for this letter");

    room.activeQuestion = {
      cellIndex,
      letter: cell.letter,
      question: q,
      hintShown: false,
      buzz: null,
      failedTeams: [],
      lastAttemptFeedback: null,
    };
    room.phase = "QUESTION_OPEN";

    this.startTimer(room, room.settings.questionSeconds, () => {
      if (room.phase === "QUESTION_OPEN") {
        room.phase = "ANSWER_REVEAL";
        this.broadcastState(room);
      }
    });

    this.broadcastState(room);
  }

  swapActiveQuestion(room: HexLettersRoom): void {
    if (room.phase !== "QUESTION_OPEN" || !room.activeQuestion) return;
    const nextQ = pickHexQuestionForLetter(
      room.activeQuestion.letter,
      room.settings.language,
      room.usedQuestionIds,
      room.activeQuestion.question.id
    );
    if (!nextQ) return;
    room.activeQuestion.question = nextQ;
    room.activeQuestion.hintShown = false;
    room.activeQuestion.buzz = null;
    room.activeQuestion.failedTeams = [];
    room.activeQuestion.lastAttemptFeedback = null;
    this.startTimer(room, room.settings.questionSeconds, () => {
      if (room.phase === "QUESTION_OPEN") {
        room.phase = "ANSWER_REVEAL";
        this.broadcastState(room);
      }
    });
    this.broadcastState(room);
  }

  buzzIn(room: HexLettersRoom, playerId: string): void {
    if (room.phase !== "QUESTION_OPEN" || !room.activeQuestion) {
      throw new Error("No open question");
    }
    if (room.settings.playStyle !== "BUZZER") {
      throw new Error("Buzzer is disabled in Fast Typing mode");
    }
    const player = room.players.get(playerId);
    if (!player) throw new Error("Player not found");

    const aq = room.activeQuestion;
    if (aq.buzz) throw new Error("Another player already buzzed!");
    if (aq.failedTeams.includes(player.team)) {
      throw new Error("Your team already missed this cell — opponent gets the steal chance!");
    }

    aq.buzz = {
      playerId: player.id,
      displayName: player.displayName,
      avatarUrl: player.avatarUrl,
      team: player.team,
      buzzedAt: Date.now(),
    };
    aq.lastAttemptFeedback = null;

    // Start short buzz answer timer
    this.startTimer(room, room.settings.buzzAnswerSeconds, () => {
      if (room.phase === "QUESTION_OPEN" && room.activeQuestion?.buzz) {
        this.handleWrongBuzzAttempt(room, room.activeQuestion.buzz.team);
      }
    });

    this.broadcastState(room);
  }

  private handleWrongBuzzAttempt(room: HexLettersRoom, team: HexTeamId): void {
    const aq = room.activeQuestion;
    if (!aq) return;
    if (!aq.failedTeams.includes(team)) {
      aq.failedTeams.push(team);
    }
    aq.buzz = null;

    if (aq.failedTeams.length >= 2) {
      this.clearTimer(room);
      room.phase = "ANSWER_REVEAL";
    } else {
      const otherName =
        team === "RED"
          ? room.settings.greenTeamName
          : room.settings.redTeamName;
      aq.lastAttemptFeedback =
        room.settings.language === "AR"
          ? `إجابة خاطئة! الفرصة الآن لخطف الخلية من: ${otherName}`
          : `Wrong answer! Steal opportunity open for ${otherName}!`;
      this.startTimer(room, room.settings.buzzAnswerSeconds, () => {
        if (room.phase === "QUESTION_OPEN") {
          room.phase = "ANSWER_REVEAL";
          this.broadcastState(room);
        }
      });
    }
    this.broadcastState(room);
  }

  submitTypedAnswer(
    room: HexLettersRoom,
    playerId: string,
    submittedText: string
  ): { correct: boolean } {
    if (room.phase !== "QUESTION_OPEN" || !room.activeQuestion) {
      throw new Error("No open question");
    }
    const player = room.players.get(playerId);
    if (!player) throw new Error("Player not found");
    const aq = room.activeQuestion;

    // In BUZZER mode, team MUST hold the buzzer before submitting a typed answer!
    if (room.settings.playStyle === "BUZZER") {
      if (!aq.buzz) {
        throw new Error("Press the buzzer first before submitting!");
      }
      if (aq.buzz.team !== player.team) {
        throw new Error("Wait — the other team holds the buzzer!");
      }
    }
    if (aq.failedTeams.includes(player.team)) {
      throw new Error("Your team already used its attempt on this cell");
    }

    const correct = matchHexAnswer(
      submittedText,
      aq.question.answer,
      aq.question.accepted,
      room.settings.language
    );

    if (correct) {
      player.cellsWon += 1;
      this.awardCell(room, player.team);
      return { correct: true };
    }

    if (room.settings.playStyle === "BUZZER") {
      this.handleWrongBuzzAttempt(room, player.team);
    } else {
      aq.lastAttemptFeedback =
        room.settings.language === "AR"
          ? `«${submittedText}» غير صحيحة — حاولوا مجدداً!`
          : `"${submittedText}" is not right — keep trying!`;
      this.broadcastState(room);
    }
    return { correct: false };
  }

  awardCell(room: HexLettersRoom, winnerTeam: HexTeamId | null): void {
    const aq = room.activeQuestion;
    if (!aq) return;

    this.clearTimer(room);

    if (winnerTeam) {
      // Credit buzzing player if verbally awarded via TV/Controller
      if (aq.buzz && aq.buzz.team === winnerTeam) {
        const buzzerPlayer = room.players.get(aq.buzz.playerId);
        if (buzzerPlayer && room.phase === "ANSWER_REVEAL") {
          buzzerPlayer.cellsWon += 1;
        }
      }
      room.cells = room.cells.map((c) =>
        c.index === aq.cellIndex ? { ...c, owner: winnerTeam } : c
      );

      // Check BFS win path for winnerTeam!
      const winPath = findHexWinningPath(room.cells, winnerTeam);
      if (winPath) {
        room.winnerTeam = winnerTeam;
        room.winningPath = winPath;
        room.phase = "GAME_OVER";
        room.activeQuestion = null;
        this.broadcastState(room);
        return;
      }

      // Winner keeps or alternates turn cleanly: alternate to keep both teams engaged
      room.currentTurnTeam = winnerTeam === "RED" ? "GREEN" : "RED";
    } else {
      room.currentTurnTeam = room.currentTurnTeam === "RED" ? "GREEN" : "RED";
    }

    // Safety check if board is full
    const anyOpen = room.cells.some((c) => c.owner === null);
    if (!anyOpen) {
      const redCount = room.cells.filter((c) => c.owner === "RED").length;
      const greenCount = room.cells.filter((c) => c.owner === "GREEN").length;
      room.winnerTeam = redCount >= greenCount ? "RED" : "GREEN";
      room.phase = "GAME_OVER";
      room.activeQuestion = null;
      this.broadcastState(room);
      return;
    }

    room.phase = "BOARD";
    room.activeQuestion = null;
    this.broadcastState(room);
  }

  resetForRematch(room: HexLettersRoom): void {
    this.clearTimer(room);
    room.usedQuestionIds.clear();
    room.cells = generateHexBoard(room.settings.language);
    room.phase = "BOARD";
    room.currentTurnTeam = "RED";
    room.activeQuestion = null;
    room.winnerTeam = null;
    room.winningPath = [];
    for (const p of room.players.values()) p.cellsWon = 0;
    this.broadcastState(room);
  }

  private canControl(room: HexLettersRoom, socketId: string): boolean {
    if (room.tvSockets.has(socketId)) return true;
    const link = room.socketToPlayer.get(socketId);
    if (!link) return false;
    return Boolean(room.players.get(link.playerId)?.isController);
  }

  serializeRoom(room: HexLettersRoom) {
    const hideAnswer = room.phase === "QUESTION_OPEN";
    const redCells = room.cells.filter((c) => c.owner === "RED").length;
    const greenCells = room.cells.filter((c) => c.owner === "GREEN").length;

    return {
      roomCode: room.roomCode,
      settings: room.settings,
      phase: room.phase,
      cells: room.cells,
      redCells,
      greenCells,
      currentTurnTeam: room.currentTurnTeam,
      players: Array.from(room.players.values()).map((p) => ({
        id: p.id,
        displayName: p.displayName,
        avatarUrl: p.avatarUrl,
        team: p.team,
        isController: p.isController,
        isConnected: p.isConnected,
        cellsWon: p.cellsWon,
      })),
      activeQuestion: room.activeQuestion
        ? {
            cellIndex: room.activeQuestion.cellIndex,
            letter: room.activeQuestion.letter,
            questionText: room.activeQuestion.question.question,
            hint: room.activeQuestion.hintShown
              ? room.activeQuestion.question.hint
              : null,
            hintAvailable: Boolean(room.activeQuestion.question.hint),
            answerText: hideAnswer ? "" : room.activeQuestion.question.answer,
            buzz: room.activeQuestion.buzz,
            failedTeams: room.activeQuestion.failedTeams,
            lastAttemptFeedback: room.activeQuestion.lastAttemptFeedback,
          }
        : null,
      winnerTeam: room.winnerTeam,
      winningPath: room.winningPath,
      timerEndsAt: room.timerEndsAt,
      serverNow: Date.now(),
    };
  }

  broadcastState(room: HexLettersRoom): void {
    this.persistHistory(room);
    if (!this.io) return;
    this.io.to(`hx:${room.roomCode}`).emit("hx:state", this.serializeRoom(room));
  }

  private registerSocketHandlers(io: SocketIOServer): void {
    startRoomGarbageCollector(this.rooms);

    io.on("connection", (socket) => {
      let boundRoomCode: string | null = null;

      const detachPrevious = () => {
        if (!boundRoomCode) return;
        const prev = this.rooms.get(boundRoomCode);
        if (prev) {
          socket.leave(`hx:${prev.roomCode}`);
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
        "hx:join_tv",
        async (
          payload: { roomCode: string },
          ack?: (res: { ok: boolean; error?: string }) => void
        ) => {
          const room = this.getRoom(payload.roomCode);
          if (!room) return ack?.({ ok: false, error: "Hex Letters room not found" });
          if (!isVerifiedHostSocket(socket, room.hostUserId)) {
            return ack?.({ ok: false, error: "Only the room host can open TV display" });
          }

          if (boundRoomCode && boundRoomCode !== room.roomCode) detachPrevious();
          room.tvSockets.add(socket.id);
          boundRoomCode = room.roomCode;
          await socket.join(`hx:${room.roomCode}`);
          socket.emit("hx:state", this.serializeRoom(room));
          ack?.({ ok: true });
        }
      );

      socket.on(
        "hx:join_player",
        async (
          payload: { roomCode: string; token: string },
          ack?: (res: { ok: boolean; error?: string; playerId?: string }) => void
        ) => {
          const room = this.getRoom(payload.roomCode);
          if (!room) return ack?.({ ok: false, error: "Hex Letters room not found" });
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
          await socket.join(`hx:${room.roomCode}`);
          this.broadcastState(room);
          ack?.({ ok: true, playerId: player.id });
        }
      );

      socket.on(
        "hx:switch_team",
        (payload: { roomCode: string; team: HexTeamId }) => {
          const room = this.getRoom(payload.roomCode);
          // STRICT ANTI-CHEAT: Lock team switching strictly to LOBBY & validate team enum!
          if (!room || room.phase !== "LOBBY") return;
          if (payload.team !== "RED" && payload.team !== "GREEN") return;
          const link = room.socketToPlayer.get(socket.id);
          if (!link) return;
          const p = room.players.get(link.playerId);
          if (!p) return;
          p.team = payload.team;
          this.broadcastState(room);
        }
      );

      socket.on(
        "hx:start_game",
        (
          payload: { roomCode: string },
          ack?: (res: { ok: boolean; error?: string }) => void
        ) => {
          try {
            const room = this.getRoom(payload.roomCode);
            if (!room) throw new Error("Room not found");
            if (!this.canControl(room, socket.id)) {
              throw new Error("Only the TV host or controller can start the game");
            }
            this.startGame(room);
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
        "hx:select_cell",
        (
          payload: { roomCode: string; cellIndex: number },
          ack?: (res: { ok: boolean; error?: string }) => void
        ) => {
          try {
            const room = this.getRoom(payload.roomCode);
            if (!room) throw new Error("Room not found");
            const isCtrl = this.canControl(room, socket.id);
            const link = room.socketToPlayer.get(socket.id);
            const player = link ? room.players.get(link.playerId) : null;
            if (!isCtrl && (!player || player.team !== room.currentTurnTeam)) {
              throw new Error("Wait for your team's turn to pick a cell");
            }
            this.selectCell(room, payload.cellIndex);
            ack?.({ ok: true });
          } catch (err) {
            ack?.({
              ok: false,
              error: err instanceof Error ? err.message : "Cannot pick cell",
            });
          }
        }
      );

      socket.on("hx:show_hint", (payload: { roomCode: string }) => {
        const room = this.getRoom(payload.roomCode);
        if (!room || !room.activeQuestion || !this.canControl(room, socket.id)) return;
        room.activeQuestion.hintShown = true;
        this.broadcastState(room);
      });

      socket.on("hx:swap_question", (payload: { roomCode: string }) => {
        const room = this.getRoom(payload.roomCode);
        if (!room || !this.canControl(room, socket.id)) return;
        this.swapActiveQuestion(room);
      });

      socket.on(
        "hx:buzz",
        (
          payload: { roomCode: string },
          ack?: (res: { ok: boolean; error?: string }) => void
        ) => {
          try {
            const room = this.getRoom(payload.roomCode);
            if (!room) throw new Error("Room not found");
            const link = room.socketToPlayer.get(socket.id);
            if (!link) throw new Error("Join first");
            this.buzzIn(room, link.playerId);
            ack?.({ ok: true });
          } catch (err) {
            ack?.({
              ok: false,
              error: err instanceof Error ? err.message : "Buzz failed",
            });
          }
        }
      );

      socket.on(
        "hx:submit_answer",
        (
          payload: { roomCode: string; text: string },
          ack?: (res: { ok: boolean; correct?: boolean; error?: string }) => void
        ) => {
          try {
            const room = this.getRoom(payload.roomCode);
            if (!room) throw new Error("Room not found");
            const link = room.socketToPlayer.get(socket.id);
            if (!link) throw new Error("Join first");
            const result = this.submitTypedAnswer(
              room,
              link.playerId,
              payload.text
            );
            ack?.({ ok: true, correct: result.correct });
          } catch (err) {
            ack?.({
              ok: false,
              error: err instanceof Error ? err.message : "Submit failed",
            });
          }
        }
      );

      socket.on("hx:mark_buzz_wrong", (payload: { roomCode: string }) => {
        const room = this.getRoom(payload.roomCode);
        if (!room || !room.activeQuestion?.buzz || !this.canControl(room, socket.id)) return;
        this.handleWrongBuzzAttempt(room, room.activeQuestion.buzz.team);
      });

      socket.on("hx:reveal_answer", (payload: { roomCode: string }) => {
        const room = this.getRoom(payload.roomCode);
        if (!room || room.phase !== "QUESTION_OPEN" || !this.canControl(room, socket.id)) return;
        this.clearTimer(room);
        room.phase = "ANSWER_REVEAL";
        this.broadcastState(room);
      });

      socket.on(
        "hx:award_cell",
        (payload: { roomCode: string; winnerTeam: HexTeamId | null }) => {
          const room = this.getRoom(payload.roomCode);
          if (!room || !this.canControl(room, socket.id)) return;
          if (room.phase !== "ANSWER_REVEAL" && room.phase !== "QUESTION_OPEN") return;
          if (payload.winnerTeam !== null && payload.winnerTeam !== "RED" && payload.winnerTeam !== "GREEN") return;
          this.awardCell(room, payload.winnerTeam);
        }
      );

      socket.on("hx:play_again", (payload: { roomCode: string }) => {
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

export const hexLettersManager = new HexLettersManager();
