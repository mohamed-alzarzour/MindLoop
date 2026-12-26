import crypto from "crypto";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import {
  CategoryVerificationStatus,
  CreditTxType,
  GameMode,
  GameStatus,
  Language,
  OnlineGradingMode,
  Prisma,
  QuestionStatus,
} from "@prisma/client";
import {
  ALL_LIFELINE_IDS,
  gameSettingsSchema,
  type LifelineId,
} from "@mindloop/shared";
import {
  createInitialBoardState,
  getRankings,
  type BoardCategory,
  type BoardTile,
  type EngineQuestion,
  type GameBoardState,
} from "@mindloop/game-engine";
import { prisma } from "../lib/prisma.js";
import { config } from "../config.js";
import { requireAuth } from "../middleware/auth.js";
import { letterRushManager } from "../realtime/letterRushManager.js";
import { hexLettersManager } from "../realtime/hexLettersManager.js";
import { codenamesManager } from "../realtime/codenamesManager.js";
import { bluffLoopManager } from "../realtime/bluffLoopManager.js";
import { millionaireManager } from "../realtime/millionaireManager.js";
import { spyLoopManager } from "../realtime/spyLoopManager.js";
import { auctionManager } from "../realtime/auctionManager.js";

const createGameSchema = z.object({
  name: z.string().trim().min(2).max(100),
  settings: gameSettingsSchema,
  teams: z
    .array(
      z.object({
        name: z.string().trim().min(1).max(60),
        color: z.string().trim().min(4).max(20).default("#F97316"),
        players: z.array(z.string().trim().min(1).max(60)).default([]),
        selectedCategoryIds: z.array(z.string().uuid()).min(1).max(6),
        lifelines: z
          .array(z.enum(ALL_LIFELINE_IDS as [string, ...string[]]))
          .transform((arr) => Array.from(new Set(arr)))
          .default([]),
      })
    )
    .min(2)
    .max(8),
});

async function generateUniqueRoomCode(): Promise<string> {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  for (let attempt = 0; attempt < 20; attempt++) {
    let code = "";
    const bytes = crypto.randomBytes(6);
    for (let i = 0; i < 6; i++) {
      code += chars[bytes[i] % chars.length];
    }
    const exists = await prisma.gameSession.findUnique({
      where: { roomCode: code },
      select: { id: true },
    });
    if (!exists) return code;
  }
  return `ML${Date.now().toString(36).slice(-4).toUpperCase()}`;
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export async function gameRoutes(app: FastifyInstance): Promise<void> {
  // POST /api/games — Host creates a playable game session
  app.post(
    "/api/games",
    { preHandler: [requireAuth] },
    async (request, reply) => {
      const parsed = createGameSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.status(400).send({
          error: "VALIDATION_ERROR",
          message: "Invalid game configuration",
          details: parsed.error.flatten().fieldErrors,
        });
      }

      const data = parsed.data;
      const host = request.currentUser!;

      // Require verified email to host Online or TV+Phone QR rooms (Shared Screen works immediately!)
      if (
        (data.settings.mode === "ONLINE" ||
          data.settings.mode === "TV_CONTROLLER") &&
        host.role === "PLAYER" &&
        !host.emailVerified
      ) {
        return reply.status(403).send({
          error: "EMAIL_NOT_VERIFIED",
          message:
            "Please verify your email address first to host Online or TV QR rooms.",
        });
      }

      // Credit check when commercial mode is active
      if (!config.freeMode) {
        const balance = host.wallet?.gameCredits ?? 0;
        if (balance < 1) {
          return reply.status(402).send({
            error: "INSUFFICIENT_CREDITS",
            message: "You need at least 1 game credit to start a new game",
          });
        }
      }

      // Collect unique subCategoryIds preserving team ownership order
      const catOwnerPairs: Array<{ subCategoryId: string; ownerTeamIndex: number }> = [];
      const seenCatIds = new Set<string>();
      data.teams.forEach((team, tIdx) => {
        for (const catId of team.selectedCategoryIds) {
          if (!seenCatIds.has(catId)) {
            seenCatIds.add(catId);
            catOwnerPairs.push({ subCategoryId: catId, ownerTeamIndex: tIdx });
          }
        }
      });

      // STRICT MODERATION: Only load active & Admin-VERIFIED categories!
      const subCategories = await prisma.subCategory.findMany({
        where: {
          id: { in: Array.from(seenCatIds) },
          isActive: true,
          verificationStatus: CategoryVerificationStatus.VERIFIED,
        },
        include: {
          questions: {
            where: {
              status: QuestionStatus.APPROVED,
              language: data.settings.language as Language,
            },
          },
        },
      });

      const subCatMap = new Map(subCategories.map((c) => [c.id, c]));
      if (subCatMap.size === 0 || subCatMap.size < seenCatIds.size) {
        return reply.status(400).send({
          error: "UNVERIFIED_OR_MISSING_CATEGORY",
          message:
            "One or more selected categories are unavailable or still pending Admin verification",
        });
      }

      // Load host's previously seen questions to avoid repeats
      const seenRows = await prisma.userSeenQuestion.findMany({
        where: { userId: host.id },
        select: { questionId: true },
      });
      const seenSet = new Set(seenRows.map((r) => r.questionId));

      // Create temporary deterministic team IDs before DB save
      const teamDefs = data.teams.map((t, idx) => ({
        id: crypto.randomUUID(),
        name: t.name,
        color: t.color,
        players: t.players,
        selectedCategoryIds: t.selectedCategoryIds,
        lifelines: t.lifelines as LifelineId[],
        orderIndex: idx,
      }));

      const usedQuestionIds: string[] = [];
      const boardCategories: BoardCategory[] = [];

      for (const pair of catOwnerPairs) {
        const sub = subCatMap.get(pair.subCategoryId);
        if (!sub) continue;

        // Prioritize unseen questions first, fall back to seen if category pool is small
        const unseen = shuffle(sub.questions.filter((q) => !seenSet.has(q.id)));
        const seen = shuffle(sub.questions.filter((q) => seenSet.has(q.id)));
        const pool = [...unseen, ...seen];

        if (pool.length === 0) {
          return reply.status(400).send({
            error: "EMPTY_CATEGORY",
            message: `Category "${sub.nameAr}" has no approved ${data.settings.language} questions yet`,
          });
        }

        const pickedIds = new Set<string>();
        const pickForTier = (tier: number): EngineQuestion | null => {
          // 1. Exact tier match
          let match = pool.find((q) => q.pointsTier === tier && !pickedIds.has(q.id));
          // 2. Nearest tier fallback so the board always renders cleanly
          if (!match) {
            match = pool
              .filter((q) => !pickedIds.has(q.id))
              .sort(
                (a, b) =>
                  Math.abs(a.pointsTier - tier) - Math.abs(b.pointsTier - tier)
              )[0];
          }
          if (!match) return null;
          pickedIds.add(match.id);
          usedQuestionIds.push(match.id);
          return {
            id: match.id,
            pointsTier: tier,
            questionText: match.questionText,
            questionMediaType: match.questionMediaType,
            questionMediaUrl: match.questionMediaUrl,
            answerText: match.answerText,
            answerExplanation: match.answerExplanation,
            answerMediaType: match.answerMediaType,
            answerMediaUrl: match.answerMediaUrl,
            choices: match.choices,
            correctChoiceIndex: match.correctChoiceIndex,
            acceptedAnswers: match.acceptedAnswers,
            hint: match.hint,
            sourceUrl: match.sourceUrl,
          };
        };

        const tiles: BoardTile[] = [];
        const sides: Array<"LEFT" | "RIGHT"> =
          data.settings.questionsPerTierPerCategory === 2
            ? ["LEFT", "RIGHT"]
            : ["LEFT"];

        for (const side of sides) {
          for (const tier of data.settings.pointTiers) {
            const q = pickForTier(tier);
            if (!q) continue;
            tiles.push({
              tileId: `${sub.id}-${tier}-${side}`,
              subCategoryId: sub.id,
              side,
              points: tier,
              question: q,
              answered: false,
              answeredByTeamId: null,
            });
          }
        }

        // Pack remaining unused questions as backup questions (for SWAP_QUESTION)
        const backupQuestions: EngineQuestion[] = pool
          .filter((q) => !pickedIds.has(q.id))
          .slice(0, data.settings.backupQuestionsPerCategory)
          .map((q) => {
            usedQuestionIds.push(q.id);
            return {
              id: q.id,
              pointsTier: q.pointsTier,
              questionText: q.questionText,
              questionMediaType: q.questionMediaType,
              questionMediaUrl: q.questionMediaUrl,
              answerText: q.answerText,
              answerExplanation: q.answerExplanation,
              answerMediaType: q.answerMediaType,
              answerMediaUrl: q.answerMediaUrl,
              choices: q.choices,
              correctChoiceIndex: q.correctChoiceIndex,
              acceptedAnswers: q.acceptedAnswers,
              hint: q.hint,
              sourceUrl: q.sourceUrl,
            };
          });

        boardCategories.push({
          subCategoryId: sub.id,
          nameAr: sub.nameAr,
          nameEn: sub.nameEn,
          imageUrl: sub.imageUrl,
          isCommunity: sub.isCommunity,
          verificationStatus: sub.verificationStatus,
          ownerTeamId: teamDefs[pair.ownerTeamIndex].id,
          tiles,
          backupQuestions,
        });
      }

      const boardState = createInitialBoardState({
        settings: data.settings,
        teams: teamDefs,
        categories: boardCategories,
      });

      const roomCode =
        data.settings.mode === "ONLINE" || data.settings.mode === "TV_CONTROLLER"
          ? await generateUniqueRoomCode()
          : null;

      let session;
      try {
        session = await prisma.$transaction(async (tx) => {
          if (!config.freeMode) {
            // Atomic credit deduction preventing concurrent double-spend!
            const updatedWallet = await tx.userWallet.updateMany({
              where: { userId: host.id, gameCredits: { gte: 1 } },
              data: { gameCredits: { decrement: 1 } },
            });
            if (updatedWallet.count === 0) {
              throw new Error("INSUFFICIENT_CREDITS");
            }
            const walletAfter = await tx.userWallet.findUnique({
              where: { userId: host.id },
            });
            await tx.creditTransaction.create({
              data: {
                userId: host.id,
                type: CreditTxType.GAME_CONSUME,
                delta: -1,
                balanceAfter: walletAfter?.gameCredits ?? 0,
                reason: `Started game: ${data.name}`,
              },
            });
          }

        const created = await tx.gameSession.create({
          data: {
            name: data.name,
            mode: data.settings.mode as GameMode,
            gradingMode: data.settings.gradingMode as OnlineGradingMode,
            language: data.settings.language as Language,
            roomCode,
            hostUserId: host.id,
            status: GameStatus.IN_PROGRESS,
            settings: data.settings as unknown as Prisma.InputJsonValue,
            boardState: boardState as unknown as Prisma.InputJsonValue,
            teams: {
              create: boardState.teams.map((t, idx) => ({
                id: t.id,
                name: t.name,
                color: t.color,
                orderIndex: idx,
                score: 0,
                selectedCategories: t.selectedCategoryIds,
                lifelines: t.lifelines as unknown as Prisma.InputJsonValue,
              })),
            },
          },
          include: {
            teams: { orderBy: { orderIndex: "asc" } },
          },
        });

        // Register players as participants
        const participantRows: Array<{
          gameSessionId: string;
          teamId: string | null;
          userId: string | null;
          displayName: string;
          isHost: boolean;
        }> = [
          {
            gameSessionId: created.id,
            teamId: null,
            userId: host.id,
            displayName: `${host.firstName} ${host.lastName}`,
            isHost: true,
          },
        ];

        for (const t of teamDefs) {
          for (const playerName of t.players) {
            participantRows.push({
              gameSessionId: created.id,
              teamId: t.id,
              userId: null,
              displayName: playerName,
              isHost: false,
            });
          }
        }

        await tx.gameParticipant.createMany({ data: participantRows });

        // Mark drawn questions as seen by host
        if (usedQuestionIds.length > 0) {
          await tx.userSeenQuestion.createMany({
            data: usedQuestionIds.map((questionId) => ({
              userId: host.id,
              questionId,
            })),
            skipDuplicates: true,
          });
        }

        return created;
      });
      } catch (err) {
        if (err instanceof Error && err.message === "INSUFFICIENT_CREDITS") {
          return reply.status(402).send({
            error: "INSUFFICIENT_CREDITS",
            message: "You need at least 1 game credit to start a new game",
          });
        }
        throw err;
      }

      return reply.status(201).send({
        game: {
          id: session.id,
          name: session.name,
          mode: session.mode,
          gradingMode: session.gradingMode,
          language: session.language,
          roomCode: session.roomCode,
          status: session.status,
          boardState: session.boardState,
          createdAt: session.createdAt,
        },
      });
    }
  );

  // GET /api/games — Host's My Games list ("ألعابي"): BOTH Trivia Board sessions AND all 7 Arcade Party Hub games!
  app.get(
    "/api/games",
    { preHandler: [requireAuth] },
    async (request, reply) => {
      const [sessions, arcadeRows] = await Promise.all([
        prisma.gameSession.findMany({
          where: { hostUserId: request.currentUser!.id },
          include: {
            teams: { orderBy: { orderIndex: "asc" } },
          },
          orderBy: { updatedAt: "desc" },
          take: 50,
        }),
        prisma.arcadeSession.findMany({
          where: { hostUserId: request.currentUser!.id },
          orderBy: { updatedAt: "desc" },
          take: 50,
        }),
      ]);

      const games = sessions.map((s) => {
        const bs = s.boardState as unknown as GameBoardState | null;
        const totalTiles =
          bs?.categories?.reduce((sum, c) => sum + c.tiles.length, 0) ?? 0;
        const answeredTiles = bs?.totalQuestionsAnswered ?? 0;
        const winner = s.winnerTeamId
          ? s.teams.find((t) => t.id === s.winnerTeamId) || null
          : null;

        return {
          id: s.id,
          name: s.name,
          mode: s.mode,
          language: s.language,
          roomCode: s.roomCode,
          status: s.status,
          totalTiles,
          answeredTiles,
          winnerTeamName: winner?.name || null,
          teams: s.teams.map((t) => ({
            id: t.id,
            name: t.name,
            color: t.color,
            score: t.score,
          })),
          createdAt: s.createdAt,
          updatedAt: s.updatedAt,
          finishedAt: s.finishedAt,
        };
      });

      const isArcadeLive = (gameType: string, roomCode: string): boolean => {
        switch (gameType) {
          case "LETTER_RUSH":
            return Boolean(letterRushManager.getRoom(roomCode));
          case "HEX_LETTERS":
            return Boolean(hexLettersManager.getRoom(roomCode));
          case "CODENAMES":
            return Boolean(codenamesManager.getRoom(roomCode));
          case "BLUFF_LOOP":
            return Boolean(bluffLoopManager.getRoom(roomCode));
          case "MILLIONAIRE":
            return Boolean(millionaireManager.getRoom(roomCode));
          case "SPY_LOOP":
            return Boolean(spyLoopManager.getRoom(roomCode));
          case "AUCTION":
            return Boolean(auctionManager.getRoom(roomCode));
          default:
            return false;
        }
      };

      const arcadeGames = arcadeRows.map((a) => ({
        id: a.id,
        roomCode: a.roomCode,
        gameType: a.gameType,
        name: a.name,
        language: a.language,
        status: a.status,
        currentRound: a.currentRound,
        totalRounds: a.totalRounds,
        winnerName: a.winnerName,
        scoreboard: Array.isArray(a.scoreboard)
          ? (a.scoreboard as Array<{ name: string; score: number; color: string }>)
          : [],
        isLive: isArcadeLive(a.gameType, a.roomCode),
        createdAt: a.createdAt,
        updatedAt: a.updatedAt,
        finishedAt: a.finishedAt,
      }));

      return reply.send({ games, arcadeGames });
    }
  );

  // GET /api/games/:id — Fetch full game session to play or resume
  app.get(
    "/api/games/:id",
    { preHandler: [requireAuth] },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const session = await prisma.gameSession.findUnique({
        where: { id },
        include: {
          teams: { orderBy: { orderIndex: "asc" } },
        },
      });

      if (!session) {
        return reply.status(404).send({
          error: "GAME_NOT_FOUND",
          message: "Game session not found",
        });
      }

      if (session.hostUserId !== request.currentUser!.id) {
        return reply.status(403).send({
          error: "FORBIDDEN",
          message: "Only the game host can access this session",
        });
      }

      return reply.send({
        game: {
          id: session.id,
          name: session.name,
          mode: session.mode,
          gradingMode: session.gradingMode,
          language: session.language,
          roomCode: session.roomCode,
          status: session.status,
          boardState: session.boardState,
          winnerTeamId: session.winnerTeamId,
          createdAt: session.createdAt,
          updatedAt: session.updatedAt,
          finishedAt: session.finishedAt,
        },
      });
    }
  );

  // PATCH /api/games/:id/state — Save live state, pause, or finish (validated cleanly; no unmoderated auto-verify bypass!)
  app.patch(
    "/api/games/:id/state",
    { preHandler: [requireAuth] },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const body = request.body as {
        boardState?: GameBoardState;
        status?: "IN_PROGRESS" | "PAUSED" | "FINISHED";
      };

      if (
        !body?.boardState ||
        !Array.isArray(body.boardState.teams) ||
        !Array.isArray(body.boardState.categories)
      ) {
        return reply.status(400).send({
          error: "VALIDATION_ERROR",
          message: "Valid boardState with teams and categories is required",
        });
      }

      const existing = await prisma.gameSession.findUnique({
        where: { id },
      });
      if (!existing) {
        return reply.status(404).send({
          error: "GAME_NOT_FOUND",
          message: "Game session not found",
        });
      }
      if (existing.hostUserId !== request.currentUser!.id) {
        return reply.status(403).send({
          error: "FORBIDDEN",
          message: "Only the game host can update this session",
        });
      }

      const nextBoard = body.boardState;
      const nextStatus: GameStatus =
        nextBoard.phase === "GAME_OVER" || body.status === "FINISHED"
          ? GameStatus.FINISHED
          : body.status === "PAUSED"
            ? GameStatus.PAUSED
            : GameStatus.IN_PROGRESS;

      const wasAlreadyFinished = existing.status === GameStatus.FINISHED;
      const rankings = getRankings(nextBoard);
      const isTie =
        rankings.length >= 2 && rankings[0].score === rankings[1].score;
      const winnerTeamId =
        nextStatus === GameStatus.FINISHED && !isTie
          ? (rankings[0]?.teamId ?? null)
          : null;

      // Trust server-stored category IDs (not client-injected IDs!) for play count analytics
      const storedBoard = existing.boardState as unknown as GameBoardState | null;
      const serverCategoryIds =
        storedBoard?.categories?.map((c) => c.subCategoryId) ?? [];

      const updated = await prisma.$transaction(async (tx) => {
        const saved = await tx.gameSession.update({
          where: { id },
          data: {
            boardState: nextBoard as unknown as Prisma.InputJsonValue,
            status: nextStatus,
            winnerTeamId,
            finishedAt:
              nextStatus === GameStatus.FINISHED
                ? existing.finishedAt || new Date()
                : null,
          },
        });

        // Sync team scores & lifelines into game_teams table
        for (const team of nextBoard.teams) {
          await tx.gameTeam.updateMany({
            where: { id: team.id, gameSessionId: id },
            data: {
              score: team.score,
              lifelines: team.lifelines as unknown as Prisma.InputJsonValue,
            },
          });
        }

        // Increment playCount ONLY when game actually had >= 1 question answered
        if (
          nextStatus === GameStatus.FINISHED &&
          !wasAlreadyFinished &&
          (nextBoard.totalQuestionsAnswered || 0) >= 1 &&
          serverCategoryIds.length > 0
        ) {
          await tx.subCategory.updateMany({
            where: { id: { in: serverCategoryIds } },
            data: { playCount: { increment: 1 } },
          });
        }

        return saved;
      });

      return reply.send({
        game: {
          id: updated.id,
          status: updated.status,
          winnerTeamId: updated.winnerTeamId,
          finishedAt: updated.finishedAt,
        },
      });
    }
  );
}
