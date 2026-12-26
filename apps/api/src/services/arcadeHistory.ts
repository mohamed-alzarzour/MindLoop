import {
  ArcadeGameType,
  GameStatus,
  Language,
  Prisma,
} from "@prisma/client";
import { prisma } from "../lib/prisma.js";

export interface ArcadeScoreboardEntry {
  name: string;
  score: number;
  color: string;
}

export interface PersistArcadeSessionInput {
  roomCode: string;
  gameType: ArcadeGameType;
  hostUserId: string;
  name: string;
  language: "AR" | "EN";
  status: "IN_PROGRESS" | "FINISHED";
  currentRound: number;
  totalRounds: number;
  winnerName: string | null;
  scoreboard: ArcadeScoreboardEntry[];
}

// Tracks last persisted snapshot hash per roomCode so rapid live broadcasts (e.g. typing drafts)
// do NOT cause redundant database writes when nothing saved actually changed.
const lastSnapshotHash = new Map<string, string>();

export function persistArcadeSession(input: PersistArcadeSessionInput): void {
  const code = input.roomCode.trim().toUpperCase();
  const snapshotKey = JSON.stringify([
    input.status,
    input.currentRound,
    input.totalRounds,
    input.winnerName,
    input.scoreboard,
  ]);

  if (lastSnapshotHash.get(code) === snapshotKey) {
    return;
  }
  lastSnapshotHash.set(code, snapshotKey);

  // Prevent unbounded growth of dedupe cache across long-running servers
  if (lastSnapshotHash.size > 1000) {
    const firstKey = lastSnapshotHash.keys().next().value;
    if (firstKey) lastSnapshotHash.delete(firstKey);
  }

  const finishedAt = input.status === "FINISHED" ? new Date() : null;

  void prisma.arcadeSession
    .upsert({
      where: { roomCode: code },
      create: {
        roomCode: code,
        gameType: input.gameType,
        hostUserId: input.hostUserId,
        name: input.name,
        language: input.language as Language,
        status: input.status as GameStatus,
        currentRound: input.currentRound,
        totalRounds: input.totalRounds,
        winnerName: input.winnerName,
        scoreboard: input.scoreboard as unknown as Prisma.InputJsonValue,
        finishedAt,
      },
      update: {
        name: input.name,
        status: input.status as GameStatus,
        currentRound: input.currentRound,
        totalRounds: input.totalRounds,
        winnerName: input.winnerName,
        scoreboard: input.scoreboard as unknown as Prisma.InputJsonValue,
        ...(finishedAt ? { finishedAt } : {}),
      },
    })
    .catch((err) => {
      // Allow retry next state change if write transiently failed
      lastSnapshotHash.delete(code);
      if (process.env.NODE_ENV !== "test") {
        console.error("[ArcadeHistory] persist failed for", code, err);
      }
    });
}
