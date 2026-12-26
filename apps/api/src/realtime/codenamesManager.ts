import crypto from "crypto";
import type { Server as SocketIOServer } from "socket.io";
import {
  generateCodenamesBoard,
  validateCodenamesClue,
  type CodenamesCard,
  type CodenamesClueEntry,
  type CodenamesPlayerRole,
  type CodenamesPublicCardRole,
  type CodenamesTeam,
  type CreateCodenamesRoomInput,
} from "@mindloop/shared";
import {
  CODENAMES_WORDS_AR,
  CODENAMES_WORDS_EN,
} from "../data/codenames-words.js";
import { persistArcadeSession } from "../services/arcadeHistory.js";
import {
  ensureLiveController,
  isVerifiedHostSocket,
  startRoomGarbageCollector,
} from "./socketAuth.js";

export type CodenamesPhase = "LOBBY" | "CLUE" | "GUESSING" | "GAME_OVER";

export interface CodenamesPlayer {
  id: string;
  token: string;
  userId: string | null;
  displayName: string;
  avatarUrl: string;
  team: CodenamesTeam;
  role: CodenamesPlayerRole;
  isController: boolean;
  isConnected: boolean;
}

export interface CodenamesRoom {
  roomCode: string;
  hostUserId: string;
  settings: CreateCodenamesRoomInput;
  phase: CodenamesPhase;
  cards: CodenamesCard[];
  startingTeam: CodenamesTeam;
  currentTurnTeam: CodenamesTeam;
  roundNumber: number;
  activeClue: CodenamesClueEntry | null;
  guessesRemaining: number; // count + 1 (or 99 when count === 0 unlimited)
  guessesMadeThisTurn: number;
  clueHistory: CodenamesClueEntry[];
  // Live operative votes on unrevealed cards: cardIndex -> array of playerIds
  cardVotes: Record<number, string[]>;
  lastEventMessage: string | null;
  winnerTeam: CodenamesTeam | null;
  winReason: "ALL_AGENTS_FOUND" | "ASSASSIN_HIT" | null;
  players: Map<string, CodenamesPlayer>;
  socketToPlayer: Map<string, { roomCode: string; playerId: string }>;
  tvSockets: Set<string>;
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

function generateCodenamesCode(existing: Map<string, CodenamesRoom>): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  for (let i = 0; i < 20; i++) {
    let suffix = "";
    for (let j = 0; j < 4; j++) {
      suffix += alphabet[Math.floor(Math.random() * alphabet.length)];
    }
    const code = `CN${suffix}`;
    if (!existing.has(code)) return code;
  }
  return `CN${Date.now().toString(36).slice(-4).toUpperCase()}`;
}

export class CodenamesManager {
  private rooms = new Map<string, CodenamesRoom>();
  private io: SocketIOServer | null = null;

  attachIO(io: SocketIOServer): void {
    this.io = io;
    this.registerSocketHandlers(io);
  }

  getRoom(code: string): CodenamesRoom | undefined {
    return this.rooms.get(code.trim().toUpperCase());
  }

  private createFreshBoard(
    language: "AR" | "EN",
    preferredStartingTeam?: CodenamesTeam
  ) {
    const pool =
      language === "EN" ? CODENAMES_WORDS_EN : CODENAMES_WORDS_AR;
    return generateCodenamesBoard(pool, preferredStartingTeam);
  }

  createRoom(
    hostUserId: string,
    settings: CreateCodenamesRoomInput
  ): CodenamesRoom {
    const roomCode = generateCodenamesCode(this.rooms);
    const { cards, startingTeam } = this.createFreshBoard(settings.language);

    const room: CodenamesRoom = {
      roomCode,
      hostUserId,
      settings,
      phase: "LOBBY",
      cards,
      startingTeam,
      currentTurnTeam: startingTeam,
      roundNumber: 1,
      activeClue: null,
      guessesRemaining: 0,
      guessesMadeThisTurn: 0,
      clueHistory: [],
      cardVotes: {},
      lastEventMessage: null,
      winnerTeam: null,
      winReason: null,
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

  private persistHistory(room: CodenamesRoom): void {
    const redFound = room.cards.filter((c) => c.role === "RED" && c.revealed).length;
    const blueFound = room.cards.filter((c) => c.role === "BLUE" && c.revealed).length;
    const isFinished = room.phase === "GAME_OVER";
    const winnerName =
      room.winnerTeam === "RED"
        ? room.settings.redTeamName
        : room.winnerTeam === "BLUE"
          ? room.settings.blueTeamName
          : null;

    persistArcadeSession({
      roomCode: room.roomCode,
      gameType: "CODENAMES",
      hostUserId: room.hostUserId,
      name: room.settings.name,
      language: room.settings.language,
      status: isFinished ? "FINISHED" : "IN_PROGRESS",
      currentRound: room.roundNumber,
      totalRounds: 25,
      winnerName,
      scoreboard: [
        { name: room.settings.redTeamName, score: redFound, color: "#E11D48" },
        { name: room.settings.blueTeamName, score: blueFound, color: "#0EA5E9" },
      ],
    });
  }

  joinPlayer(params: {
    roomCode: string;
    userId: string | null;
    displayName: string;
    avatarUrl?: string | null;
    preferredTeam?: CodenamesTeam;
    preferredRole?: CodenamesPlayerRole;
  }): CodenamesPlayer {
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

    const all = Array.from(room.players.values());
    const redCount = all.filter((p) => p.team === "RED").length;
    const blueCount = all.filter((p) => p.team === "BLUE").length;
    const team: CodenamesTeam =
      params.preferredTeam || (redCount <= blueCount ? "RED" : "BLUE");

    // STRICT ANTI-CHEAT: Mid-game late joiners are ALWAYS Field Operatives (never auto-granted Spymaster map!)
    const teamHasSpymaster = all.some(
      (p) => p.team === team && p.role === "SPYMASTER"
    );
    let role: CodenamesPlayerRole =
      room.phase !== "LOBBY"
        ? "OPERATIVE"
        : params.preferredRole || (!teamHasSpymaster ? "SPYMASTER" : "OPERATIVE");

    if (role === "SPYMASTER" && teamHasSpymaster && room.phase === "LOBBY") {
      for (const p of room.players.values()) {
        if (p.team === team && p.role === "SPYMASTER") p.role = "OPERATIVE";
      }
    }

    const id = crypto.randomUUID();
    const token = crypto.randomBytes(18).toString("hex");
    const player: CodenamesPlayer = {
      id,
      token,
      userId: params.userId,
      displayName: params.displayName,
      avatarUrl:
        params.avatarUrl ||
        DEFAULT_AVATARS[room.players.size % DEFAULT_AVATARS.length],
      team,
      role,
      isController: params.userId === room.hostUserId || room.players.size === 0,
      isConnected: false,
    };

    room.players.set(id, player);
    this.broadcastState(room);
    return player;
  }

  setPlayerRole(
    room: CodenamesRoom,
    playerId: string,
    team: CodenamesTeam,
    role: CodenamesPlayerRole
  ): void {
    const player = room.players.get(playerId);
    if (!player) return;

    if (role === "SPYMASTER") {
      // Ensure strictly 1 Spymaster per team
      for (const p of room.players.values()) {
        if (p.id !== playerId && p.team === team && p.role === "SPYMASTER") {
          p.role = "OPERATIVE";
        }
      }
    }
    player.team = team;
    player.role = role;
    this.broadcastState(room);
  }

  private clearTimer(room: CodenamesRoom): void {
    if (room.timerHandle) {
      clearTimeout(room.timerHandle);
      room.timerHandle = null;
    }
    room.timerEndsAt = null;
  }

  private startTurnTimer(room: CodenamesRoom): void {
    this.clearTimer(room);
    if (!room.settings.turnSeconds || room.settings.turnSeconds <= 0) return;

    room.timerEndsAt = Date.now() + room.settings.turnSeconds * 1000;
    room.timerHandle = setTimeout(() => {
      room.timerHandle = null;
      room.timerEndsAt = null;
      // Prevent infinite setTimeout loop on abandoned rooms with 0 connected sockets!
      if (room.tvSockets.size === 0 && room.socketToPlayer.size === 0) {
        return;
      }
      if (room.phase === "CLUE" || room.phase === "GUESSING") {
        this.switchTurn(
          room,
          room.settings.language === "AR"
            ? "انتهى وقت الدور! انتقل الدور للفريق الآخر."
            : "Turn timer expired! Switching teams."
        );
      }
    }, room.settings.turnSeconds * 1000);
  }

  startGame(room: CodenamesRoom): void {
    if (room.phase !== "LOBBY") {
      throw new Error("Game already in progress");
    }
    if (room.players.size < 1) {
      throw new Error("At least 1 player must join first");
    }

    // Regenerate a brand-new secret board on start so nobody could ever peek in LOBBY!
    const fresh = this.createFreshBoard(
      room.settings.language,
      room.startingTeam
    );
    room.cards = fresh.cards;
    room.startingTeam = fresh.startingTeam;

    // Auto-ensure each populated team has a Spymaster if none explicitly picked
    for (const team of ["RED", "BLUE"] as const) {
      const teamPlayers = Array.from(room.players.values()).filter(
        (p) => p.team === team
      );
      if (
        teamPlayers.length > 0 &&
        !teamPlayers.some((p) => p.role === "SPYMASTER")
      ) {
        teamPlayers[0].role = "SPYMASTER";
      }
    }

    room.phase = "CLUE";
    room.currentTurnTeam = room.startingTeam;
    room.roundNumber = 1;
    room.activeClue = null;
    room.guessesRemaining = 0;
    room.guessesMadeThisTurn = 0;
    room.clueHistory = [];
    room.cardVotes = {};
    room.winnerTeam = null;
    room.winReason = null;
    room.lastEventMessage =
      room.settings.language === "AR"
        ? `بدأت المهمة! ${
            room.startingTeam === "RED"
              ? room.settings.redTeamName
              : room.settings.blueTeamName
          } يبدأ بـ 9 بطاقات.`
        : `Mission live! ${
            room.startingTeam === "RED"
              ? room.settings.redTeamName
              : room.settings.blueTeamName
          } starts with 9 agents.`;

    this.startTurnTimer(room);
    this.broadcastState(room);
  }

  giveClue(
    room: CodenamesRoom,
    playerId: string,
    clueWord: string,
    count: number
  ): void {
    if (room.phase !== "CLUE") {
      throw new Error("Clues can only be given during the CLUE phase");
    }
    const player = room.players.get(playerId);
    if (!player) throw new Error("Player not found");
    if (player.team !== room.currentTurnTeam || player.role !== "SPYMASTER") {
      throw new Error("Only the active team's Spymaster can give a clue!");
    }

    const check = validateCodenamesClue({
      clueWord,
      cards: room.cards,
      language: room.settings.language,
    });
    if (!check.ok) {
      throw new Error(check.error || "Invalid clue");
    }

    if (!Number.isFinite(count) || !Number.isInteger(count) || count < 0 || count > 9) {
      throw new Error("Clue count must be an integer between 0 and 9");
    }
    const safeCount = count;
    const entry: CodenamesClueEntry = {
      round: room.roundNumber,
      team: player.team,
      word: clueWord.trim(),
      count: safeCount,
      givenBy: player.displayName,
    };

    room.activeClue = entry;
    room.clueHistory = [entry, ...room.clueHistory];
    room.guessesRemaining = safeCount === 0 ? 99 : safeCount + 1;
    room.guessesMadeThisTurn = 0;
    room.cardVotes = {};
    room.phase = "GUESSING";
    room.lastEventMessage =
      room.settings.language === "AR"
        ? `تلميح القائد: «${entry.word}» — ${safeCount === 0 ? "∞" : safeCount}`
        : `Spymaster clue: "${entry.word}" — ${safeCount === 0 ? "∞" : safeCount}`;

    this.startTurnTimer(room);
    this.broadcastState(room);
  }

  toggleVote(room: CodenamesRoom, playerId: string, cardIndex: number): void {
    if (room.phase !== "GUESSING") return;
    const player = room.players.get(playerId);
    if (!player || player.team !== room.currentTurnTeam) return;
    // Spymasters never vote or hint on board cards!
    if (player.role === "SPYMASTER") return;

    const card = room.cards[cardIndex];
    if (!card || card.revealed) return;

    const current = room.cardVotes[cardIndex] || [];
    if (current.includes(playerId)) {
      room.cardVotes[cardIndex] = current.filter((id) => id !== playerId);
    } else {
      room.cardVotes[cardIndex] = [...current, playerId];
    }
    this.broadcastState(room);
  }

  private switchTurn(room: CodenamesRoom, message: string): void {
    room.currentTurnTeam = room.currentTurnTeam === "RED" ? "BLUE" : "RED";
    room.roundNumber += 1;
    room.phase = "CLUE";
    room.activeClue = null;
    room.guessesRemaining = 0;
    room.guessesMadeThisTurn = 0;
    room.cardVotes = {};
    room.lastEventMessage = message;
    this.startTurnTimer(room);
    this.broadcastState(room);
  }

  revealCard(room: CodenamesRoom, playerId: string, cardIndex: number): void {
    if (room.phase !== "GUESSING") {
      throw new Error("Cards can only be revealed during GUESSING phase");
    }
    const player = room.players.get(playerId);
    if (!player) throw new Error("Player not found");
    if (player.team !== room.currentTurnTeam) {
      throw new Error("Wait for your team's turn!");
    }

    // Allow operative to reveal (or spymaster ONLY if they have 0 connected operatives on their team!)
    const hasLivePresence = Array.from(room.players.values()).some(
      (p) => p.isConnected
    );
    const connectedOperativesCount = Array.from(room.players.values()).filter(
      (p) => p.team === player.team && p.role === "OPERATIVE" && p.isConnected
    ).length;
    const totalOperativesCount = Array.from(room.players.values()).filter(
      (p) => p.team === player.team && p.role === "OPERATIVE"
    ).length;
    if (
      player.role === "SPYMASTER" &&
      (connectedOperativesCount > 0 || (!hasLivePresence && totalOperativesCount > 0))
    ) {
      throw new Error("Only Field Operatives can reveal cards!");
    }

    const card = room.cards[cardIndex];
    if (!card || card.revealed) throw new Error("Card already revealed");

    card.revealed = true;
    card.revealedByTeam = player.team;
    delete room.cardVotes[cardIndex];
    room.guessesMadeThisTurn += 1;

    const activeTeam = player.team;
    const otherTeam: CodenamesTeam = activeTeam === "RED" ? "BLUE" : "RED";
    const isAr = room.settings.language === "AR";

    // 1. ASSASSIN HIT -> INSTANT LOSS!
    if (card.role === "ASSASSIN") {
      this.clearTimer(room);
      room.winnerTeam = otherTeam;
      room.winReason = "ASSASSIN_HIT";
      room.phase = "GAME_OVER";
      room.lastEventMessage = isAr
        ? `☠️ كارثة! كشفوا بطاقة القاتل «${card.word}» — الفوز الفوري للخصم!`
        : `☠️ ASSASSIN HIT ("${card.word}") — Instant victory for the opponents!`;
      this.broadcastState(room);
      return;
    }

    // Check remaining agents for both teams
    const redLeft = room.cards.filter(
      (c) => c.role === "RED" && !c.revealed
    ).length;
    const blueLeft = room.cards.filter(
      (c) => c.role === "BLUE" && !c.revealed
    ).length;

    if (redLeft === 0 || blueLeft === 0) {
      this.clearTimer(room);
      const winner: CodenamesTeam = redLeft === 0 ? "RED" : "BLUE";
      room.winnerTeam = winner;
      room.winReason = "ALL_AGENTS_FOUND";
      room.phase = "GAME_OVER";
      room.lastEventMessage = isAr
        ? `🏆 اكتملت جميع بطاقات ${
            winner === "RED"
              ? room.settings.redTeamName
              : room.settings.blueTeamName
          }!`
        : `🏆 All ${winner} agents found!`;
      this.broadcastState(room);
      return;
    }

    // 2. OWN TEAM CARD -> Continue guessing if guesses remain!
    if (card.role === activeTeam) {
      room.guessesRemaining = Math.max(0, room.guessesRemaining - 1);
      if (room.guessesRemaining === 0) {
        this.switchTurn(
          room,
          isAr
            ? `✅ إصابة «${card.word}»! انتهت محاولات هذا الدور — الدور للفريق الآخر.`
            : `✅ Found "${card.word}"! Turn complete — passing to next team.`
        );
        return;
      }
      room.lastEventMessage = isAr
        ? `✅ ممتاز! «${card.word}» من بطاقاتكم — يمكنكم المتابعة أو إنهاء الدور.`
        : `✅ Nice! "${card.word}" is yours — keep guessing or end turn.`;
      this.broadcastState(room);
      return;
    }

    // 3. NEUTRAL CARD -> Turn ends!
    if (card.role === "NEUTRAL") {
      this.switchTurn(
        room,
        isAr
          ? `😐 «${card.word}» بطاقة محايدة — انتهى الدور!`
          : `😐 "${card.word}" was a neutral bystander — turn ends!`
      );
      return;
    }

    // 4. OPPONENT CARD -> Helped opponent & Turn ends!
    this.switchTurn(
      room,
      isAr
        ? `😬 أوبس! «${card.word}» كانت بطاقة الخصم — انتهى الدور!`
        : `😬 Oops! "${card.word}" belonged to the opponents — turn ends!`
    );
  }

  endTurnEarly(room: CodenamesRoom, playerId: string): void {
    if (room.phase !== "GUESSING") return;
    const player = room.players.get(playerId);
    if (!player || player.team !== room.currentTurnTeam) return;
    const connectedOps = Array.from(room.players.values()).filter(
      (p) => p.team === player.team && p.role === "OPERATIVE" && p.isConnected
    ).length;
    if (player.role === "SPYMASTER" && connectedOps > 0) return;
    if (room.guessesMadeThisTurn < 1) return; // Official Codenames rule: must make at least 1 guess!
    this.switchTurn(
      room,
      room.settings.language === "AR"
        ? "أنهى الفريق دوره باختياره — الدور للفريق الآخر."
        : "Team ended their turn — passing to opponents."
    );
  }

  /**
   * Emergency Spymaster handoff if a team's Spymaster disconnected mid-game so the match never deadlocks!
   */
  claimDisconnectedSpymaster(room: CodenamesRoom, playerId: string): void {
    if (room.phase !== "CLUE" && room.phase !== "GUESSING") return;
    const player = room.players.get(playerId);
    if (!player || player.role === "SPYMASTER") return;
    const currentSpy = Array.from(room.players.values()).find(
      (p) => p.team === player.team && p.role === "SPYMASTER"
    );
    if (currentSpy && currentSpy.isConnected) {
      throw new Error("Your team's Spymaster is still online!");
    }
    if (currentSpy) currentSpy.role = "OPERATIVE";
    player.role = "SPYMASTER";
    this.broadcastState(room);
  }

  resetForRematch(room: CodenamesRoom, swapSpymasters = false): void {
    this.clearTimer(room);
    const { cards, startingTeam } = this.createFreshBoard(room.settings.language);
    room.cards = cards;
    room.startingTeam = startingTeam;
    room.currentTurnTeam = startingTeam;
    room.roundNumber = 1;
    room.activeClue = null;
    room.guessesRemaining = 0;
    room.guessesMadeThisTurn = 0;
    room.clueHistory = [];
    room.cardVotes = {};
    room.winnerTeam = null;
    room.winReason = null;

    if (swapSpymasters) {
      for (const team of ["RED", "BLUE"] as const) {
        // Rotate Spymaster ONLY among online connected players!
        const members = Array.from(room.players.values()).filter(
          (p) => p.team === team && p.isConnected
        );
        const pool =
          members.length > 0
            ? members
            : Array.from(room.players.values()).filter((p) => p.team === team);
        if (pool.length >= 2) {
          const oldSpyIdx = pool.findIndex((p) => p.role === "SPYMASTER");
          const nextSpyIdx = (oldSpyIdx + 1) % pool.length;
          for (const m of Array.from(room.players.values()).filter((p) => p.team === team)) {
            m.role = "OPERATIVE";
          }
          pool[nextSpyIdx].role = "SPYMASTER";
        } else if (pool.length === 1) {
          pool[0].role = "SPYMASTER";
        }
      }
    }

    room.phase = "CLUE";
    room.lastEventMessage =
      room.settings.language === "AR"
        ? "🔄 لوحة جديدة جاهزة — القائد يرسل أول تلميح!"
        : "🔄 Fresh 25-word board ready — Spymaster up!";
    this.startTurnTimer(room);
    this.broadcastState(room);
  }

  /**
   * CRITICAL ANTI-CHEAT PROJECTION:
   * Unrevealed cards have role="HIDDEN" during LOBBY (for EVERYONE!) and for TV & Field Operatives!
   * Only Spymasters AFTER game starts (and everyone after GAME_OVER) receive true card colors.
   */
  serializeRoom(room: CodenamesRoom, viewerPlayer?: CodenamesPlayer | null) {
    const canSeeSecretMap =
      room.phase !== "LOBBY" &&
      (room.phase === "GAME_OVER" || viewerPlayer?.role === "SPYMASTER");

    const redRemaining = room.cards.filter(
      (c) => c.role === "RED" && !c.revealed
    ).length;
    const blueRemaining = room.cards.filter(
      (c) => c.role === "BLUE" && !c.revealed
    ).length;

    return {
      roomCode: room.roomCode,
      settings: room.settings,
      phase: room.phase,
      startingTeam: room.startingTeam,
      currentTurnTeam: room.currentTurnTeam,
      roundNumber: room.roundNumber,
      redRemaining,
      blueRemaining,
      canSeeSecretMap,
      cards: room.cards.map((c) => ({
        index: c.index,
        word: c.word,
        revealed: c.revealed,
        revealedByTeam: c.revealedByTeam,
        role: (c.revealed || canSeeSecretMap
          ? c.role
          : "HIDDEN") as CodenamesPublicCardRole,
      })),
      activeClue: room.activeClue,
      guessesRemaining: room.guessesRemaining,
      guessesMadeThisTurn: room.guessesMadeThisTurn,
      clueHistory: room.clueHistory.slice(0, 12),
      cardVotes: room.cardVotes,
      lastEventMessage: room.lastEventMessage,
      winnerTeam: room.winnerTeam,
      winReason: room.winReason,
      players: Array.from(room.players.values()).map((p) => ({
        id: p.id,
        displayName: p.displayName,
        avatarUrl: p.avatarUrl,
        team: p.team,
        role: p.role,
        isController: p.isController,
        isConnected: p.isConnected,
      })),
      timerEndsAt: room.timerEndsAt,
      serverNow: Date.now(),
    };
  }

  broadcastState(room: CodenamesRoom): void {
    this.persistHistory(room);
    if (!this.io) return;
    const channel = `cn:${room.roomCode}`;
    const socketIds = this.io.sockets.adapter.rooms.get(channel);
    if (!socketIds) return;

    for (const sid of socketIds) {
      const sock = this.io.sockets.sockets.get(sid);
      if (!sock) continue;
      const isTv = room.tvSockets.has(sid);
      const link = room.socketToPlayer.get(sid);
      const viewer =
        !isTv && link ? room.players.get(link.playerId) || null : null;
      sock.emit("cn:state", this.serializeRoom(room, viewer));
    }
  }

  private canControl(room: CodenamesRoom, socketId: string): boolean {
    if (room.tvSockets.has(socketId)) return true;
    const link = room.socketToPlayer.get(socketId);
    if (!link) return false;
    return Boolean(room.players.get(link.playerId)?.isController);
  }

  private registerSocketHandlers(io: SocketIOServer): void {
    startRoomGarbageCollector(this.rooms);

    io.on("connection", (socket) => {
      let boundRoomCode: string | null = null;

      const detachPrevious = () => {
        if (!boundRoomCode) return;
        const prev = this.rooms.get(boundRoomCode);
        if (prev) {
          socket.leave(`cn:${prev.roomCode}`);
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
        "cn:join_tv",
        async (
          payload: { roomCode: string },
          ack?: (res: { ok: boolean; error?: string }) => void
        ) => {
          const room = this.getRoom(payload.roomCode);
          if (!room) return ack?.({ ok: false, error: "Codenames room not found" });
          if (!isVerifiedHostSocket(socket, room.hostUserId)) {
            return ack?.({ ok: false, error: "Only the room host can open TV display" });
          }
          if (boundRoomCode && boundRoomCode !== room.roomCode) detachPrevious();
          room.tvSockets.add(socket.id);
          boundRoomCode = room.roomCode;
          await socket.join(`cn:${room.roomCode}`);
          socket.emit("cn:state", this.serializeRoom(room, null));
          ack?.({ ok: true });
        }
      );

      socket.on(
        "cn:join_player",
        async (
          payload: { roomCode: string; token: string },
          ack?: (res: { ok: boolean; error?: string; playerId?: string }) => void
        ) => {
          const room = this.getRoom(payload.roomCode);
          if (!room) return ack?.({ ok: false, error: "Codenames room not found" });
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
          await socket.join(`cn:${room.roomCode}`);
          this.broadcastState(room);
          ack?.({ ok: true, playerId: player.id });
        }
      );

      socket.on(
        "cn:set_role",
        (payload: {
          roomCode: string;
          team: CodenamesTeam;
          role: CodenamesPlayerRole;
        }) => {
          const room = this.getRoom(payload.roomCode);
          if (!room || room.phase !== "LOBBY") return;
          if (payload.team !== "RED" && payload.team !== "BLUE") return;
          if (payload.role !== "SPYMASTER" && payload.role !== "OPERATIVE") return;
          const link = room.socketToPlayer.get(socket.id);
          if (!link) return;
          this.setPlayerRole(room, link.playerId, payload.team, payload.role);
        }
      );

      socket.on(
        "cn:claim_spymaster",
        (
          payload: { roomCode: string },
          ack?: (res: { ok: boolean; error?: string }) => void
        ) => {
          try {
            const room = this.getRoom(payload.roomCode);
            if (!room) throw new Error("Room not found");
            const link = room.socketToPlayer.get(socket.id);
            if (!link) throw new Error("Join first");
            this.claimDisconnectedSpymaster(room, link.playerId);
            ack?.({ ok: true });
          } catch (err) {
            ack?.({
              ok: false,
              error: err instanceof Error ? err.message : "Cannot claim Spymaster",
            });
          }
        }
      );

      socket.on(
        "cn:start_game",
        (
          payload: { roomCode: string },
          ack?: (res: { ok: boolean; error?: string }) => void
        ) => {
          try {
            const room = this.getRoom(payload.roomCode);
            if (!room) throw new Error("Room not found");
            if (!this.canControl(room, socket.id)) {
              throw new Error("Only the host TV or controller can start Codenames");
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
        "cn:give_clue",
        (
          payload: { roomCode: string; word: string; count: number },
          ack?: (res: { ok: boolean; error?: string }) => void
        ) => {
          try {
            const room = this.getRoom(payload.roomCode);
            if (!room) throw new Error("Room not found");
            const link = room.socketToPlayer.get(socket.id);
            if (!link) throw new Error("Join first");
            this.giveClue(room, link.playerId, payload.word, payload.count);
            ack?.({ ok: true });
          } catch (err) {
            ack?.({
              ok: false,
              error: err instanceof Error ? err.message : "Invalid clue",
            });
          }
        }
      );

      socket.on(
        "cn:toggle_vote",
        (payload: { roomCode: string; cardIndex: number }) => {
          const room = this.getRoom(payload.roomCode);
          if (!room) return;
          const link = room.socketToPlayer.get(socket.id);
          if (!link) return;
          this.toggleVote(room, link.playerId, payload.cardIndex);
        }
      );

      socket.on(
        "cn:reveal_card",
        (
          payload: { roomCode: string; cardIndex: number },
          ack?: (res: { ok: boolean; error?: string }) => void
        ) => {
          try {
            const room = this.getRoom(payload.roomCode);
            if (!room) throw new Error("Room not found");
            const link = room.socketToPlayer.get(socket.id);
            if (!link) throw new Error("Join first");
            this.revealCard(room, link.playerId, payload.cardIndex);
            ack?.({ ok: true });
          } catch (err) {
            ack?.({
              ok: false,
              error: err instanceof Error ? err.message : "Cannot reveal card",
            });
          }
        }
      );

      socket.on("cn:end_turn", (payload: { roomCode: string }) => {
        const room = this.getRoom(payload.roomCode);
        if (!room) return;
        const link = room.socketToPlayer.get(socket.id);
        if (link) {
          this.endTurnEarly(room, link.playerId);
        } else if (room.tvSockets.has(socket.id) && room.phase === "GUESSING") {
          this.switchTurn(
            room,
            room.settings.language === "AR"
              ? "أنهت الشاشة الدور — الدور للفريق الآخر."
              : "Host ended the turn — passing to opponents."
          );
        }
      });

      socket.on(
        "cn:play_again",
        (payload: { roomCode: string; swapSpymasters?: boolean }) => {
          const room = this.getRoom(payload.roomCode);
          if (!room || !this.canControl(room, socket.id)) return;
          this.resetForRematch(room, Boolean(payload.swapSpymasters));
        }
      );

      socket.on("disconnect", () => {
        detachPrevious();
      });
    });
  }
}

export const codenamesManager = new CodenamesManager();
