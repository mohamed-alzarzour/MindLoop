import { z } from "zod";
import { normalizeLetterRushWord } from "./letterRush.js";

export const createBluffLoopRoomSchema = z.object({
  name: z.string().trim().min(2).max(80).default("سهرة الفخ والكذّاب"),
  language: z.enum(["AR", "EN"]).default("AR"),
  totalRounds: z.number().int().min(2).max(10).default(5),
  writeSeconds: z.number().int().min(20).max(120).default(45),
  voteSeconds: z.number().int().min(15).max(90).default(30),
  doubleFinalRound: z.boolean().default(true),
});

export type CreateBluffLoopRoomInput = z.infer<typeof createBluffLoopRoomSchema>;

export interface BluffOption {
  id: string;
  text: string;
  isTruth: boolean;
  authorPlayerIds: string[]; // empty if truth or auto-decoy
  isDecoyBot: boolean;
}

export interface BluffRevealOption extends BluffOption {
  voterPlayerIds: string[];
  authorNames: string[];
  voterNames: string[];
}

export interface BluffRoundScoreSummary {
  multiplier: number;
  truthPoints: number;
  foolPointsPerVictim: number;
  playerRoundDeltas: Record<string, number>;
  fooledCountDelta: Record<string, number>;
  foundTruthIds: string[];
  options: BluffRevealOption[];
}

export const BLUFF_TRUTH_BASE_POINTS = 500;
export const BLUFF_FOOL_BASE_POINTS = 250;

/**
 * Checks if a player's submitted lie accidentally matches the real answer!
 */
export function lieMatchesRealTruth(params: {
  lieText: string;
  truthText: string;
  acceptedTruths: string[];
  language: "AR" | "EN";
}): boolean {
  const normLie = normalizeLetterRushWord(params.lieText, params.language);
  if (!normLie) return false;
  const truths = [params.truthText, ...params.acceptedTruths]
    .map((t) => normalizeLetterRushWord(t, params.language))
    .filter(Boolean);
  return truths.includes(normLie);
}

function shuffle<T>(arr: readonly T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Combines the real truth + all submitted player lies (merging normalized duplicates
 * so two players who wrote the same lie share credit!) + fallback decoys if < 3 options.
 */
export function buildBluffOptions(params: {
  truthText: string;
  language: "AR" | "EN";
  playerLies: Record<string, string>; // playerId -> lie text
  fallbackDecoys: string[];
}): BluffOption[] {
  const options: BluffOption[] = [
    {
      id: "opt-truth",
      text: params.truthText.trim(),
      isTruth: true,
      authorPlayerIds: [],
      isDecoyBot: false,
    },
  ];

  const byNorm = new Map<string, BluffOption>();
  byNorm.set(
    normalizeLetterRushWord(params.truthText, params.language),
    options[0]
  );

  let idx = 1;
  for (const [playerId, rawLie] of Object.entries(params.playerLies)) {
    const trimmed = rawLie.trim();
    if (!trimmed) continue;
    const norm = normalizeLetterRushWord(trimmed, params.language);
    if (!norm) continue;

    const existing = byNorm.get(norm);
    if (existing) {
      if (!existing.isTruth && !existing.authorPlayerIds.includes(playerId)) {
        existing.authorPlayerIds.push(playerId);
      }
      continue;
    }

    const opt: BluffOption = {
      id: `opt-lie-${idx++}`,
      text: trimmed,
      isTruth: false,
      authorPlayerIds: [playerId],
      isDecoyBot: false,
    };
    options.push(opt);
    byNorm.set(norm, opt);
  }

  // Ensure at least 3 total choices (for 2-player rooms or if someone didn't type in time!)
  let decoyIdx = 1;
  for (const dec of params.fallbackDecoys) {
    if (options.length >= 4) break;
    const norm = normalizeLetterRushWord(dec, params.language);
    if (!norm || byNorm.has(norm)) continue;
    const opt: BluffOption = {
      id: `opt-decoy-${decoyIdx++}`,
      text: dec.trim(),
      isTruth: false,
      authorPlayerIds: [],
      isDecoyBot: true,
    };
    options.push(opt);
    byNorm.set(norm, opt);
  }

  return shuffle(options);
}

/**
 * Deterministic scoring for Bluff Loop:
 * - Picking the real TRUTH -> +500 * multiplier
 * - Every player who picks YOUR lie -> +250 * multiplier to each author of that lie!
 */
export function scoreBluffRound(params: {
  options: BluffOption[];
  votes: Record<string, string>; // voterPlayerId -> optionId
  playerNames: Record<string, string>;
  isFinalDouble: boolean;
}): BluffRoundScoreSummary {
  const multiplier = params.isFinalDouble ? 2 : 1;
  const truthPoints = BLUFF_TRUTH_BASE_POINTS * multiplier;
  const foolPointsPerVictim = BLUFF_FOOL_BASE_POINTS * multiplier;

  const playerRoundDeltas: Record<string, number> = {};
  const fooledCountDelta: Record<string, number> = {};
  const foundTruthIds: string[] = [];

  for (const pid of Object.keys(params.playerNames)) {
    playerRoundDeltas[pid] = 0;
    fooledCountDelta[pid] = 0;
  }

  const votesByOption = new Map<string, string[]>();
  for (const [voterId, optionId] of Object.entries(params.votes)) {
    const arr = votesByOption.get(optionId) || [];
    arr.push(voterId);
    votesByOption.set(optionId, arr);
  }

  const revealOptions: BluffRevealOption[] = params.options.map((opt) => {
    const voterIds = votesByOption.get(opt.id) || [];

    if (opt.isTruth) {
      for (const vid of voterIds) {
        playerRoundDeltas[vid] = (playerRoundDeltas[vid] || 0) + truthPoints;
        foundTruthIds.push(vid);
      }
    } else if (opt.authorPlayerIds.length > 0) {
      // Credit authors for every OTHER player fooled by their lie!
      const validVictims = voterIds.filter(
        (vid) => !opt.authorPlayerIds.includes(vid)
      );
      for (const authorId of opt.authorPlayerIds) {
        playerRoundDeltas[authorId] =
          (playerRoundDeltas[authorId] || 0) +
          validVictims.length * foolPointsPerVictim;
        fooledCountDelta[authorId] =
          (fooledCountDelta[authorId] || 0) + validVictims.length;
      }
    }

    return {
      ...opt,
      voterPlayerIds: voterIds,
      authorNames: opt.authorPlayerIds.map((id) => params.playerNames[id] || ""),
      voterNames: voterIds.map((id) => params.playerNames[id] || ""),
    };
  });

  // Sort reveal: most-voted traps first, then real truth last for maximum suspense!
  revealOptions.sort((a, b) => {
    if (a.isTruth) return 1;
    if (b.isTruth) return -1;
    return b.voterPlayerIds.length - a.voterPlayerIds.length;
  });

  return {
    multiplier,
    truthPoints,
    foolPointsPerVictim,
    playerRoundDeltas,
    fooledCountDelta,
    foundTruthIds,
    options: revealOptions,
  };
}
