import type { Server as SocketIOServer, Socket } from "socket.io";
import { GameMode, GameStatus, Prisma } from "@prisma/client";
import type { LifelineId } from "@mindloop/shared";
import {
  EXTRA_TIME_BONUS_SECONDS,
  GameEngineError,
  activatePreQuestionLifeline,
  activateQuestionLifeline,
  adjustScoreManual,
  awardQuestion,
  backToAnswer,
  backToQuestion,
  endGameEarly,
  getCurrentTurnTeam,
  getRankings,
  openAwardSelect,
  revealAnswer,
  selectTile,
  type GameBoardState,
} from "@mindloop/game-engine";
import { prisma } from "../lib/prisma.js";
import { checkAnswerMatch } from "./answerMatcher.js";
import {
  isVerifiedHostSocket,
  startRoomGarbageCollector,
} from "./socketAuth.js";

export interface LiveParticipant {
  participantId: string;
  displayName: string;
  avatarUrl?: string | null;
  teamId: string | null;
  isHost: boolean;
  isConnected: boolean;
}

export interface BuzzState {
  teamId: string;
  participantId: string;
  displayName: string;
  buzzedAt: number;
}

export interface AutoSubmission {
  teamId: string;
  participantId: string;
  displayName: string;
  submittedText?: string;
  submittedChoiceIndex?: number;
  isCorrect: boolean;
  submittedAt: number;
}

interface LiveRoom {
  gameId: string;
  roomCode: string;
  name: string;
  mode: GameMode;
  hostUserId: string;
  gradingMode: "HOST_MODERATED" | "AUTO_JUDGED";
  tvMatchStarted: boolean;
  boardState: GameBoardState;
  participants: Map<string, LiveParticipant>;
  socketToParticipant: Map<string, string>;
  tvDisplaySockets: Set<string>;
  buzz: BuzzState | null;
  submissions: Map<string, AutoSubmission>;
  submissionCounts: Map<string, number>;
  timer: {
    secondsLeft: number;
    running: boolean;
    updatedAt: number;
  };
  timerHandle: ReturnType<typeof setTimeout> | null;
  createdAt: number;
}

/**
 * Computes current live remaining seconds without mutating room.timer.
 */
function computeRemainingSeconds(timer: {
  secondsLeft: number;
  running: boolean;
  updatedAt: number;
}): number {
  if (!timer.running) return Math.max(0, timer.secondsLeft);
  const elapsed = Math.floor((Date.now() - timer.updatedAt) / 1000);
  return Math.max(0, timer.secondsLeft - elapsed);
}

/**
 * Strips ALL spoilers from non-host clients & Big TV Display:
 * - Unopened board tiles hide questionText, media, choices, hint, sourceUrl, and answers!
 * - Active question hides answers & sourceUrl until reveal, choices until choicesRevealed, hint until hintRevealed!
 */
export function sanitizeBoardForPlayer(board: GameBoardState): GameBoardState {
  const hideAnswers =
    board.phase === "BOARD" || board.phase === "QUESTION_OPEN";

  return {
    ...board,
    categories: board.categories.map((cat) => ({
      ...cat,
      backupQuestions: [],
      tiles: cat.tiles.map((t) => ({
        ...t,
        question: t.answered
          ? {
              ...t.question,
              acceptedAnswers: [],
            }
          : {
              ...t.question,
              questionText: "",
              questionMediaUrl: null,
              answerText: "",
              answerExplanation: null,
              answerMediaUrl: null,
              choices: [],
              correctChoiceIndex: null,
              acceptedAnswers: [],
              hint: null,
              sourceUrl: null,
            },
      })),
    })),
    activeQuestion: board.activeQuestion
      ? {
          ...board.activeQuestion,
          question: {
            ...board.activeQuestion.question,
            choices:
              board.activeQuestion.choicesRevealed || !hideAnswers
                ? board.activeQuestion.question.choices
                : [],
            hint:
              board.activeQuestion.hintRevealed || !hideAnswers
                ? board.activeQuestion.question.hint
                : null,
            sourceUrl: hideAnswers
              ? null
              : board.activeQuestion.question.sourceUrl,
            answerText: hideAnswers
              ? ""
              : board.activeQuestion.question.answerText,
            answerExplanation: hideAnswers
              ? null
              : board.activeQuestion.question.answerExplanation,
            answerMediaUrl: hideAnswers
              ? null
              : board.activeQuestion.question.answerMediaUrl,
            correctChoiceIndex: hideAnswers
              ? null
              : board.activeQuestion.question.correctChoiceIndex,
            acceptedAnswers: [],
          },
        }
      : null,
  };
}

export class OnlineRoomManager {
  private rooms = new Map<string, LiveRoom>();
  private persistLocks = new Map<string, Promise<void>>();
  private io: SocketIOServer;

  constructor(io: SocketIOServer) {
    this.io = io;
    this.registerHandlers();
    startRoomGarbageCollector(
      this.rooms as unknown as Map<
        string,
        {
          createdAt: number;
          tvSockets: Set<string>;
          socketToPlayer: Map<string, unknown>;
          timerHandle?: ReturnType<typeof setTimeout> | null;
        }
      >
    );
  }

  private async loadRoom(roomCode: string): Promise<LiveRoom | null> {
    const code = roomCode.trim().toUpperCase();
    const cached = this.rooms.get(code);
    if (cached) return cached;

    const session = await prisma.gameSession.findUnique({
      where: { roomCode: code },
      include: {
        participants: {
          include: { user: { select: { avatarUrl: true } } },
        },
      },
    });

    if (!session || !session.boardState) return null;

    const boardState = session.boardState as unknown as GameBoardState;
    const participants = new Map<string, LiveParticipant>();
    for (const p of session.participants) {
      participants.set(p.id, {
        participantId: p.id,
        displayName: p.displayName,
        avatarUrl: p.user?.avatarUrl ?? null,
        teamId: p.teamId,
        isHost: p.isHost,
        isConnected: false,
      });
    }

    const room: LiveRoom = {
      gameId: session.id,
      roomCode: code,
      name: session.name,
      mode: session.mode,
      hostUserId: session.hostUserId,
      gradingMode: session.gradingMode,
      // TV_CONTROLLER starts in QR Pairing screen until a paired team taps Start!
      tvMatchStarted:
        session.mode !== GameMode.TV_CONTROLLER ||
        boardState.totalQuestionsAnswered > 0,
      boardState,
      participants,
      socketToParticipant: new Map(),
      tvDisplaySockets: new Set(),
      buzz: null,
      submissions: new Map(),
      submissionCounts: new Map(),
      timer: {
        secondsLeft: boardState.settings.timerSeconds,
        running: false,
        updatedAt: Date.now(),
      },
      timerHandle: null,
      createdAt: Date.now(),
    };

    this.rooms.set(code, room);
    return room;
  }

  private clearTimerHandle(room: LiveRoom): void {
    if (room.timerHandle) {
      clearTimeout(room.timerHandle);
      room.timerHandle = null;
    }
  }

  private armTimerTimeout(room: LiveRoom): void {
    this.clearTimerHandle(room);
    if (!room.timer.running) return;
    const rem = computeRemainingSeconds(room.timer);
    if (rem <= 0) {
      room.timer.secondsLeft = 0;
      room.timer.running = false;
      room.timer.updatedAt = Date.now();
      return;
    }
    room.timerHandle = setTimeout(() => {
      room.timerHandle = null;
      if (room.timer.running && computeRemainingSeconds(room.timer) <= 0) {
        room.timer.secondsLeft = 0;
        room.timer.running = false;
        room.timer.updatedAt = Date.now();
        this.broadcastRoomState(room);
      }
    }, rem * 1000 + 50);
  }

  private persistRoom(room: LiveRoom): Promise<void> {
    const prev = this.persistLocks.get(room.roomCode) || Promise.resolve();
    const next = prev
      .catch(() => {})
      .then(async () => {
        const nextStatus: GameStatus =
          room.boardState.phase === "GAME_OVER"
            ? GameStatus.FINISHED
            : GameStatus.IN_PROGRESS;

        const rankings = getRankings(room.boardState);
        const isTie =
          rankings.length >= 2 && rankings[0].score === rankings[1].score;
        const winnerTeamId =
          nextStatus === GameStatus.FINISHED && !isTie
            ? (rankings[0]?.teamId ?? null)
            : null;

        await prisma.gameSession.update({
          where: { id: room.gameId },
          data: {
            boardState: room.boardState as unknown as Prisma.InputJsonValue,
            status: nextStatus,
            winnerTeamId,
            finishedAt: nextStatus === GameStatus.FINISHED ? new Date() : null,
          },
        });

        for (const team of room.boardState.teams) {
          await prisma.gameTeam.updateMany({
            where: { id: team.id, gameSessionId: room.gameId },
            data: {
              score: team.score,
              lifelines: team.lifelines as unknown as Prisma.InputJsonValue,
            },
          });
        }
      });
    this.persistLocks.set(room.roomCode, next);
    return next;
  }

  private buildPayload(room: LiveRoom, revealFullBoard: boolean) {
    const showSubmissions =
      revealFullBoard ||
      room.boardState.phase === "ANSWER_REVEAL" ||
      room.boardState.phase === "AWARD_SELECT";

    const connectedTeamIds = Array.from(
      new Set(
        Array.from(room.participants.values())
          .filter((p) => p.isConnected && p.teamId)
          .map((p) => p.teamId as string)
      )
    );

    return {
      gameId: room.gameId,
      roomCode: room.roomCode,
      name: room.name,
      mode: room.mode,
      gradingMode: room.gradingMode,
      tvMatchStarted: room.tvMatchStarted,
      connectedTeamIds,
      boardState: revealFullBoard
        ? room.boardState
        : sanitizeBoardForPlayer(room.boardState),
      participants: Array.from(room.participants.values()),
      buzz: room.buzz,
      submissions: Array.from(room.submissions.values()).map((sub) => ({
        teamId: sub.teamId,
        displayName: sub.displayName,
        submittedAt: sub.submittedAt,
        isCorrect: showSubmissions ? sub.isCorrect : undefined,
        submittedText: showSubmissions ? sub.submittedText : undefined,
        submittedChoiceIndex: showSubmissions
          ? sub.submittedChoiceIndex
          : undefined,
      })),
      timer: room.timer,
      serverNow: Date.now(),
    };
  }

  private broadcastRoomState(room: LiveRoom): void {
    const socketsInRoom = this.io.sockets.adapter.rooms.get(room.roomCode);
    if (!socketsInRoom) return;

    for (const socketId of socketsInRoom) {
      const sock = this.io.sockets.sockets.get(socketId);
      if (!sock) continue;
      const isTvDisplay = room.tvDisplaySockets.has(socketId);
      const participantId = room.socketToParticipant.get(socketId);
      const isHost =
        !isTvDisplay &&
        Boolean(participantId && room.participants.get(participantId)?.isHost);
      // In TV_CONTROLLER mode, the TV Display NEVER reveals answers prematurely!
      sock.emit("room:state", this.buildPayload(room, isHost));
    }
  }

  private getActor(socket: Socket, room: LiveRoom): LiveParticipant | null {
    const pId = room.socketToParticipant.get(socket.id);
    if (!pId) return null;
    return room.participants.get(pId) || null;
  }

  private registerHandlers(): void {
    this.io.on("connection", (socket) => {
      let joinedRoomCode: string | null = null;

      const detachFromPreviousRoom = () => {
        if (!joinedRoomCode) return;
        const prevRoom = this.rooms.get(joinedRoomCode);
        if (prevRoom) {
          socket.leave(prevRoom.roomCode);
          prevRoom.tvDisplaySockets.delete(socket.id);
          const prevPId = prevRoom.socketToParticipant.get(socket.id);
          prevRoom.socketToParticipant.delete(socket.id);
          if (prevPId) {
            const stillOpen = Array.from(
              prevRoom.socketToParticipant.values()
            ).includes(prevPId);
            const p = prevRoom.participants.get(prevPId);
            if (p) {
              p.isConnected = stillOpen;
              prevRoom.participants.set(prevPId, p);
            }
          }
          this.broadcastRoomState(prevRoom);
        }
        joinedRoomCode = null;
      };

      // Big TV Screen joins as a pure Display screen (STRICTLY verified host cookie!)
      socket.on(
        "room:join_tv",
        async (
          payload: { roomCode: string },
          ack?: (res: { ok: boolean; error?: string }) => void
        ) => {
          try {
            const room = await this.loadRoom(payload.roomCode);
            if (!room) return ack?.({ ok: false, error: "TV Room not found" });
            if (!isVerifiedHostSocket(socket, room.hostUserId)) {
              return ack?.({
                ok: false,
                error: "Only the room host can open the Big TV display",
              });
            }

            if (joinedRoomCode && joinedRoomCode !== room.roomCode) {
              detachFromPreviousRoom();
            }
            room.tvDisplaySockets.add(socket.id);
            joinedRoomCode = room.roomCode;
            await socket.join(room.roomCode);
            this.broadcastRoomState(room);
            ack?.({ ok: true });
          } catch (err) {
            ack?.({
              ok: false,
              error: err instanceof Error ? err.message : "TV join failed",
            });
          }
        }
      );

      // Host or Player/Team Controller joins room
      socket.on(
        "room:join",
        async (
          payload: { roomCode: string; guestToken?: string; hostUserId?: string },
          ack?: (res: { ok: boolean; error?: string; participantId?: string }) => void
        ) => {
          try {
            const room = await this.loadRoom(payload.roomCode);
            if (!room) {
              ack?.({ ok: false, error: "Room not found" });
              return;
            }

            let participant: LiveParticipant | undefined;

            // STRICT AUTH: Never trust client-supplied hostUserId without verified JWT cookie!
            if (isVerifiedHostSocket(socket, room.hostUserId) && !payload.guestToken) {
              participant = Array.from(room.participants.values()).find(
                (p) => p.isHost
              );
            } else if (payload.guestToken) {
              const dbPart = await prisma.gameParticipant.findFirst({
                where: {
                  gameSessionId: room.gameId,
                  guestToken: payload.guestToken,
                },
                include: { user: { select: { avatarUrl: true } } },
              });
              if (dbPart) {
                participant = room.participants.get(dbPart.id) || {
                  participantId: dbPart.id,
                  displayName: dbPart.displayName,
                  avatarUrl: dbPart.user?.avatarUrl ?? null,
                  teamId: dbPart.teamId,
                  isHost: dbPart.isHost,
                  isConnected: true,
                };
                participant.avatarUrl =
                  dbPart.user?.avatarUrl ?? participant.avatarUrl ?? null;
                participant.displayName = dbPart.displayName;
              }
            }

            if (!participant) {
              ack?.({
                ok: false,
                error: "Participant not authorized for this room",
              });
              return;
            }

            if (joinedRoomCode && joinedRoomCode !== room.roomCode) {
              detachFromPreviousRoom();
            }

            participant.isConnected = true;
            room.participants.set(participant.participantId, participant);
            room.socketToParticipant.set(socket.id, participant.participantId);
            joinedRoomCode = room.roomCode;

            await socket.join(room.roomCode);
            this.broadcastRoomState(room);
            ack?.({ ok: true, participantId: participant.participantId });
          } catch (err) {
            ack?.({
              ok: false,
              error: err instanceof Error ? err.message : "Join failed",
            });
          }
        }
      );

      socket.on(
        "room:select_team",
        async (payload: { roomCode: string; teamId: string }) => {
          const room = await this.loadRoom(payload.roomCode);
          if (!room) return;
          // Block mid-question team-switching AND TV_CONTROLLER team-hijacking!
          if (
            room.mode === GameMode.TV_CONTROLLER ||
            room.boardState.phase !== "BOARD"
          ) {
            return;
          }
          const actor = this.getActor(socket, room);
          if (!actor || actor.isHost) return;
          if (!room.boardState.teams.some((t) => t.id === payload.teamId)) return;

          actor.teamId = payload.teamId;
          room.participants.set(actor.participantId, actor);
          await prisma.gameParticipant
            .update({
              where: { id: actor.participantId },
              data: { teamId: payload.teamId },
            })
            .catch(() => {});
          this.broadcastRoomState(room);
        }
      );

      // PHONE CONTROLLER ACTIONS FOR HANDS-FREE TV_CONTROLLER MODE!
      socket.on(
        "controller:action",
        async (
          payload:
            | { roomCode: string; type: "START_MATCH" }
            | { roomCode: string; type: "SELECT_TILE"; tileId: string }
            | { roomCode: string; type: "REVEAL_ANSWER" }
            | { roomCode: string; type: "AWARD_QUESTION"; winnerTeamId: string | null }
            | { roomCode: string; type: "AUTO_RESOLVE" }
            | { roomCode: string; type: "CLEAR_BUZZ" }
            | { roomCode: string; type: "END_GAME" },
          ack?: (res: { ok: boolean; error?: string }) => void
        ) => {
          try {
            const room = await this.loadRoom(payload.roomCode);
            if (!room) throw new Error("Room not found");
            if (room.mode !== GameMode.TV_CONTROLLER) {
              throw new Error(
                "Controller actions are only enabled in TV_CONTROLLER mode"
              );
            }
            const isHostTv =
              room.tvDisplaySockets.has(socket.id) ||
              isVerifiedHostSocket(socket, room.hostUserId);
            const actor = this.getActor(socket, room);
            if (!isHostTv && (!actor || !actor.teamId)) {
              throw new Error("Pair your phone with a team first");
            }

            const currentTurnTeam = getCurrentTurnTeam(room.boardState);

            switch (payload.type) {
              case "START_MATCH": {
                room.tvMatchStarted = true;
                break;
              }
              case "SELECT_TILE": {
                if (!isHostTv && actor?.teamId !== currentTurnTeam.id) {
                  throw new Error(
                    `Wait for your turn — currently ${currentTurnTeam.name}'s turn`
                  );
                }
                room.tvMatchStarted = true;
                room.boardState = selectTile(room.boardState, payload.tileId);
                room.buzz = null;
                room.submissions.clear();
                room.submissionCounts.clear();
                room.timer = {
                  secondsLeft: room.boardState.settings.timerSeconds,
                  running: room.boardState.settings.timerEnabled,
                  updatedAt: Date.now(),
                };
                this.armTimerTimeout(room);
                break;
              }
              case "REVEAL_ANSWER": {
                if (
                  !isHostTv &&
                  actor?.teamId !== currentTurnTeam.id &&
                  actor?.teamId !== room.boardState.activeQuestion?.activeAnsweringTeamId
                ) {
                  throw new Error("Only the host or active turn team can reveal the answer");
                }
                room.timer.running = false;
                this.clearTimerHandle(room);
                if (room.boardState.phase === "QUESTION_OPEN") {
                  room.boardState = revealAnswer(room.boardState);
                }
                break;
              }
              case "AWARD_QUESTION": {
                if (room.gradingMode === "AUTO_JUDGED" && !isHostTv) {
                  throw new Error("Use Auto-Resolve in Auto-Judged mode");
                }
                if (room.boardState.phase !== "ANSWER_REVEAL" && room.boardState.phase !== "AWARD_SELECT") {
                  throw new Error("Reveal the answer before awarding points");
                }
                room.boardState = awardQuestion(
                  room.boardState,
                  payload.winnerTeamId
                );
                room.buzz = null;
                room.submissions.clear();
                room.submissionCounts.clear();
                room.timer.running = false;
                this.clearTimerHandle(room);
                break;
              }
              case "AUTO_RESOLVE": {
                const correctSubs = Array.from(room.submissions.values())
                  .filter((s) => s.isCorrect)
                  .sort((a, b) => a.submittedAt - b.submittedAt);
                const winnerId = correctSubs[0]?.teamId ?? null;
                if (room.boardState.phase === "QUESTION_OPEN") {
                  room.boardState = revealAnswer(room.boardState);
                }
                room.boardState = awardQuestion(room.boardState, winnerId);
                room.buzz = null;
                room.submissions.clear();
                room.submissionCounts.clear();
                room.timer.running = false;
                this.clearTimerHandle(room);
                break;
              }
              case "CLEAR_BUZZ": {
                if (!isHostTv && actor?.teamId !== currentTurnTeam.id) {
                  throw new Error("Only the host or active team can clear buzz");
                }
                room.buzz = null;
                break;
              }
              case "END_GAME": {
                if (!isHostTv) {
                  throw new Error("Only the host can end the match early");
                }
                room.timer.running = false;
                this.clearTimerHandle(room);
                room.boardState = endGameEarly(room.boardState);
                break;
              }
            }

            await this.persistRoom(room);
            this.broadcastRoomState(room);
            ack?.({ ok: true });
          } catch (err) {
            ack?.({
              ok: false,
              error:
                err instanceof GameEngineError || err instanceof Error
                  ? err.message
                  : "Controller action failed",
            });
          }
        }
      );

      // HOST CONTROLS (ONLINE mode)
      socket.on(
        "host:action",
        async (
          payload:
            | { roomCode: string; type: "SELECT_TILE"; tileId: string }
            | { roomCode: string; type: "REVEAL_ANSWER" }
            | { roomCode: string; type: "BACK_TO_QUESTION" }
            | { roomCode: string; type: "OPEN_AWARD" }
            | { roomCode: string; type: "BACK_TO_ANSWER" }
            | { roomCode: string; type: "AWARD_QUESTION"; winnerTeamId: string | null }
            | { roomCode: string; type: "ADJUST_SCORE"; teamId: string; delta: number }
            | { roomCode: string; type: "END_GAME" }
            | { roomCode: string; type: "CLEAR_BUZZ" }
            | { roomCode: string; type: "AUTO_RESOLVE" }
            | { roomCode: string; type: "TIMER"; command: "START" | "PAUSE" | "RESET" },
          ack?: (res: { ok: boolean; error?: string }) => void
        ) => {
          try {
            const room = await this.loadRoom(payload.roomCode);
            if (!room) throw new Error("Room not found");
            const actor = this.getActor(socket, room);
            if (!actor?.isHost) throw new Error("Host permission required");

            switch (payload.type) {
              case "SELECT_TILE": {
                room.boardState = selectTile(room.boardState, payload.tileId);
                room.buzz = null;
                room.submissions.clear();
                room.submissionCounts.clear();
                room.timer = {
                  secondsLeft: room.boardState.settings.timerSeconds,
                  running: room.boardState.settings.timerEnabled,
                  updatedAt: Date.now(),
                };
                this.armTimerTimeout(room);
                break;
              }
              case "REVEAL_ANSWER":
                room.timer.running = false;
                this.clearTimerHandle(room);
                room.boardState = revealAnswer(room.boardState);
                break;
              case "BACK_TO_QUESTION":
                room.boardState = backToQuestion(room.boardState);
                break;
              case "OPEN_AWARD":
                room.boardState = openAwardSelect(room.boardState);
                break;
              case "BACK_TO_ANSWER":
                room.boardState = backToAnswer(room.boardState);
                break;
              case "AWARD_QUESTION":
                room.boardState = awardQuestion(
                  room.boardState,
                  payload.winnerTeamId
                );
                room.buzz = null;
                room.submissions.clear();
                room.submissionCounts.clear();
                room.timer.running = false;
                this.clearTimerHandle(room);
                break;
              case "ADJUST_SCORE":
                room.boardState = adjustScoreManual(
                  room.boardState,
                  payload.teamId,
                  payload.delta
                );
                break;
              case "END_GAME":
                room.timer.running = false;
                this.clearTimerHandle(room);
                room.boardState = endGameEarly(room.boardState);
                break;
              case "CLEAR_BUZZ":
                room.buzz = null;
                break;
              case "AUTO_RESOLVE": {
                const correctSubs = Array.from(room.submissions.values())
                  .filter((s) => s.isCorrect)
                  .sort((a, b) => a.submittedAt - b.submittedAt);
                const winnerId = correctSubs[0]?.teamId ?? null;
                if (room.boardState.phase === "QUESTION_OPEN") {
                  room.boardState = revealAnswer(room.boardState);
                }
                room.boardState = awardQuestion(room.boardState, winnerId);
                room.buzz = null;
                room.submissions.clear();
                room.submissionCounts.clear();
                room.timer.running = false;
                this.clearTimerHandle(room);
                break;
              }
              case "TIMER": {
                if (payload.command === "START") {
                  if (!room.timer.running) {
                    room.timer.running = true;
                    room.timer.updatedAt = Date.now();
                    this.armTimerTimeout(room);
                  }
                } else if (payload.command === "PAUSE") {
                  room.timer.secondsLeft = computeRemainingSeconds(room.timer);
                  room.timer.running = false;
                  room.timer.updatedAt = Date.now();
                  this.clearTimerHandle(room);
                } else if (payload.command === "RESET") {
                  const bonus =
                    room.boardState.activeQuestion?.extraTimeAddedSeconds ?? 0;
                  room.timer.secondsLeft =
                    room.boardState.settings.timerSeconds + bonus;
                  room.timer.running = false;
                  room.timer.updatedAt = Date.now();
                  this.clearTimerHandle(room);
                }
                break;
              }
            }

            await this.persistRoom(room);
            this.broadcastRoomState(room);
            ack?.({ ok: true });
          } catch (err) {
            ack?.({
              ok: false,
              error:
                err instanceof GameEngineError || err instanceof Error
                  ? err.message
                  : "Action failed",
            });
          }
        }
      );

      // LIFELINES (Team ONLY controls its own lifelines, or Host in ONLINE mode)
      socket.on(
        "game:use_lifeline",
        async (
          payload: {
            roomCode: string;
            teamId: string;
            lifelineId: LifelineId;
            targetTeamId?: string;
          },
          ack?: (res: { ok: boolean; error?: string }) => void
        ) => {
          try {
            const room = await this.loadRoom(payload.roomCode);
            if (!room) throw new Error("Room not found");
            const actor = this.getActor(socket, room);
            if (!actor) throw new Error("Not joined");
            if (!actor.isHost && actor.teamId !== payload.teamId) {
              throw new Error("You can only use your own team's lifelines");
            }

            if (
              payload.lifelineId === "SHIELD" ||
              payload.lifelineId === "DOUBLE_POINTS" ||
              payload.lifelineId === "THE_PIT"
            ) {
              room.boardState = activatePreQuestionLifeline(
                room.boardState,
                payload.teamId,
                payload.lifelineId,
                payload.targetTeamId
              );
            } else {
              room.boardState = activateQuestionLifeline(
                room.boardState,
                payload.teamId,
                payload.lifelineId,
                payload.targetTeamId
              );
              if (payload.lifelineId === "EXTRA_TIME") {
                const liveLeft = computeRemainingSeconds(room.timer);
                room.timer.secondsLeft = liveLeft + EXTRA_TIME_BONUS_SECONDS;
                room.timer.updatedAt = Date.now();
                this.armTimerTimeout(room);
              } else if (payload.lifelineId === "SWAP_QUESTION") {
                // Clear stale buzz/submissions from the replaced question and restart timer cleanly!
                room.buzz = null;
                room.submissions.clear();
                room.submissionCounts.clear();
                room.timer = {
                  secondsLeft: room.boardState.settings.timerSeconds,
                  running: room.boardState.settings.timerEnabled,
                  updatedAt: Date.now(),
                };
                this.armTimerTimeout(room);
              }
            }

            await this.persistRoom(room);
            this.broadcastRoomState(room);
            ack?.({ ok: true });
          } catch (err) {
            ack?.({
              ok: false,
              error: err instanceof Error ? err.message : "Lifeline failed",
            });
          }
        }
      );

      // PLAYER BUZZER
      socket.on(
        "player:buzz",
        async (
          payload: { roomCode: string },
          ack?: (res: { ok: boolean; error?: string }) => void
        ) => {
          const room = await this.loadRoom(payload.roomCode);
          if (!room) return ack?.({ ok: false, error: "Room not found" });
          const actor = this.getActor(socket, room);
          if (!actor?.teamId) {
            return ack?.({ ok: false, error: "Join a team first to buzz" });
          }
          if (room.boardState.phase !== "QUESTION_OPEN" || !room.boardState.activeQuestion) {
            return ack?.({ ok: false, error: "No open question" });
          }
          if (room.boardState.activeQuestion.blockedTeamIds.includes(actor.teamId)) {
            return ack?.({ ok: false, error: "Your team is blocked this round" });
          }
          if (room.buzz) {
            return ack?.({ ok: false, error: "Another team buzzed first!" });
          }

          if (
            room.boardState.settings.timerEnabled &&
            computeRemainingSeconds(room.timer) <= 0
          ) {
            return ack?.({ ok: false, error: "Time is up!" });
          }

          room.buzz = {
            teamId: actor.teamId,
            participantId: actor.participantId,
            displayName: actor.displayName,
            buzzedAt: Date.now(),
          };
          this.broadcastRoomState(room);
          ack?.({ ok: true });
        }
      );

      // PLAYER AUTO-GRADED SUBMISSION (Anti-cheat: NEVER leaks isCorrect before reveal + enforces 1 attempt or 2 with DOUBLE_ANSWER!)
      socket.on(
        "player:submit_answer",
        async (
          payload: {
            roomCode: string;
            submittedText?: string;
            submittedChoiceIndex?: number;
          },
          ack?: (res: { ok: boolean; submitted?: boolean; attemptsLeft?: number; error?: string }) => void
        ) => {
          const room = await this.loadRoom(payload.roomCode);
          if (!room) return ack?.({ ok: false, error: "Room not found" });
          if (room.gradingMode !== "AUTO_JUDGED") {
            return ack?.({
              ok: false,
              error: "Direct answer submission is only enabled in Auto-Judged mode",
            });
          }
          const actor = this.getActor(socket, room);
          if (!actor?.teamId) {
            return ack?.({ ok: false, error: "Join a team first" });
          }
          const aq = room.boardState.activeQuestion;
          if (room.boardState.phase !== "QUESTION_OPEN" || !aq) {
            return ack?.({ ok: false, error: "No open question" });
          }
          if (aq.blockedTeamIds.includes(actor.teamId)) {
            return ack?.({ ok: false, error: "Your team is blocked this round" });
          }
          if (
            room.boardState.settings.timerEnabled &&
            computeRemainingSeconds(room.timer) <= 0
          ) {
            return ack?.({ ok: false, error: "Time is up!" });
          }
          if (
            payload.submittedChoiceIndex !== undefined &&
            !aq.choicesRevealed
          ) {
            return ack?.({
              ok: false,
              error: "Multiple-choice options have not been revealed",
            });
          }

          const maxAttempts = aq.doubleAnswerTeamId === actor.teamId ? 2 : 1;
          const usedAttempts = room.submissionCounts.get(actor.teamId) || 0;
          if (usedAttempts >= maxAttempts) {
            return ack?.({
              ok: false,
              error: "Your team already submitted its final answer",
            });
          }

          const isCorrect = checkAnswerMatch({
            submittedText: payload.submittedText,
            submittedChoiceIndex: payload.submittedChoiceIndex,
            answerText: aq.question.answerText,
            acceptedAnswers: aq.question.acceptedAnswers,
            correctChoiceIndex: aq.question.correctChoiceIndex,
          });

          const nextAttemptCount = usedAttempts + 1;
          room.submissionCounts.set(actor.teamId, nextAttemptCount);

          // If DOUBLE_ANSWER gave a 2nd attempt and attempt #1 was already correct, preserve the correct win!
          const prevSub = room.submissions.get(actor.teamId);
          if (!prevSub?.isCorrect) {
            room.submissions.set(actor.teamId, {
              teamId: actor.teamId,
              participantId: actor.participantId,
              displayName: actor.displayName,
              submittedText: payload.submittedText,
              submittedChoiceIndex: payload.submittedChoiceIndex,
              isCorrect,
              submittedAt: Date.now(),
            });
          }

          // In TV_CONTROLLER + AUTO_JUDGED: auto-reveal once ALL non-blocked teams have used their final submission!
          if (
            room.mode === GameMode.TV_CONTROLLER &&
            room.gradingMode === "AUTO_JUDGED"
          ) {
            const nonBlockedTeams = room.boardState.teams.filter(
              (t) => !aq.blockedTeamIds.includes(t.id)
            );
            const allFinished =
              nonBlockedTeams.length > 0 &&
              nonBlockedTeams.every((t) => {
                const maxAtt = aq.doubleAnswerTeamId === t.id ? 2 : 1;
                const used = room.submissionCounts.get(t.id) || 0;
                return used >= maxAtt;
              });

            if (allFinished) {
              room.timer.running = false;
              this.clearTimerHandle(room);
              room.boardState = revealAnswer(room.boardState);
              await this.persistRoom(room);
            }
          }

          this.broadcastRoomState(room);
          ack?.({
            ok: true,
            submitted: true,
            attemptsLeft: Math.max(0, maxAttempts - nextAttemptCount),
          });
        }
      );

      socket.on("disconnect", async () => {
        detachFromPreviousRoom();
      });
    });
  }
}
