import { z } from "zod";

export type MillionaireDifficulty = "EASY" | "MEDIUM" | "HARD";
export type MillionaireGameMode = "SURVIVAL" | "PARTY_POINTS";
export type MillionaireLifelineKey =
  | "FIFTY_FIFTY"
  | "ASK_AUDIENCE"
  | "PHONE_FRIEND";

export const createMillionaireRoomSchema = z.object({
  name: z.string().trim().min(2).max(80).default("من سيربح المليون الجماعي"),
  language: z.enum(["AR", "EN"]).default("AR"),
  mode: z.enum(["SURVIVAL", "PARTY_POINTS"]).default("SURVIVAL"),
  totalQuestions: z
    .union([z.literal(9), z.literal(12), z.literal(15)])
    .default(12),
  questionSeconds: z.number().int().min(15).max(60).default(25),
});

export type CreateMillionaireRoomInput = z.infer<
  typeof createMillionaireRoomSchema
>;

export interface MillionaireLadderStep {
  stepNumber: number; // 1-indexed
  prize: number;
  difficulty: MillionaireDifficulty;
  isSafeHaven: boolean;
}

const LADDER_PRIZES: Record<9 | 12 | 15, readonly number[]> = {
  9: [1000, 2000, 5000, 10000, 25000, 50000, 125000, 500000, 1000000],
  12: [
    500, 1000, 2000, 5000, 10000, 20000, 50000, 100000, 250000, 500000, 750000,
    1000000,
  ],
  15: [
    100, 200, 300, 500, 1000, 2000, 4000, 8000, 16000, 32000, 64000, 125000,
    250000, 500000, 1000000,
  ],
};

const SAFE_HAVENS: Record<9 | 12 | 15, readonly number[]> = {
  9: [3, 6],
  12: [4, 8],
  15: [5, 10],
};

export function getMillionaireLadder(
  totalQuestions: 9 | 12 | 15
): MillionaireLadderStep[] {
  const prizes = LADDER_PRIZES[totalQuestions];
  const havens = SAFE_HAVENS[totalQuestions];
  const third = totalQuestions / 3;

  return prizes.map((prize, idx) => {
    const stepNumber = idx + 1;
    const difficulty: MillionaireDifficulty =
      stepNumber <= third
        ? "EASY"
        : stepNumber <= third * 2
          ? "MEDIUM"
          : "HARD";
    return {
      stepNumber,
      prize,
      difficulty,
      isSafeHaven: havens.includes(stepNumber),
    };
  });
}

/**
 * Computes the guaranteed Safe Haven payout if a player gets a question wrong
 * after having already cleared `clearedStepNumber` rungs (0 if failed on Q1).
 */
export function getSafeHavenPayout(
  totalQuestions: 9 | 12 | 15,
  clearedStepNumber: number
): number {
  const ladder = getMillionaireLadder(totalQuestions);
  let safe = 0;
  for (const step of ladder) {
    if (step.isSafeHaven && clearedStepNumber >= step.stepNumber) {
      safe = step.prize;
    }
  }
  return safe;
}

/**
 * Picks 2 distinct wrong option indices to remove for 50:50 lifeline.
 */
export function computeFiftyFiftyRemovals(correctIndex: number): number[] {
  const wrongIndices = [0, 1, 2, 3].filter((i) => i !== correctIndex);
  // Shuffle wrong indices
  for (let i = wrongIndices.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [wrongIndices[i], wrongIndices[j]] = [wrongIndices[j], wrongIndices[i]];
  }
  return wrongIndices.slice(0, 2).sort((a, b) => a - b);
}

/**
 * Generates realistic Ask-the-Audience percentages [A, B, C, D] summing to 100,
 * respecting any already-eliminated 50:50 choices (those stay strictly at 0%).
 */
export function generateAudiencePoll(
  correctIndex: number,
  difficulty: MillionaireDifficulty,
  eliminatedIndices: number[] = []
): [number, number, number, number] {
  const activeIndices = [0, 1, 2, 3].filter(
    (i) => !eliminatedIndices.includes(i)
  );
  const poll: [number, number, number, number] = [0, 0, 0, 0];

  const baseTruth =
    difficulty === "EASY"
      ? 68 + Math.floor(Math.random() * 16) // 68..83%
      : difficulty === "MEDIUM"
        ? 48 + Math.floor(Math.random() * 18) // 48..65%
        : 36 + Math.floor(Math.random() * 18); // 36..53%

  const truthPct =
    activeIndices.length <= 2 ? Math.min(86, baseTruth + 12) : baseTruth;
  poll[correctIndex] = truthPct;

  const others = activeIndices.filter((i) => i !== correctIndex);
  let remaining = 100 - truthPct;

  for (let i = 0; i < others.length; i++) {
    const optIdx = others[i];
    if (i === others.length - 1) {
      poll[optIdx] = remaining;
    } else {
      const share = Math.max(
        1,
        Math.floor(remaining * (0.25 + Math.random() * 0.45))
      );
      poll[optIdx] = share;
      remaining -= share;
    }
  }

  return poll;
}

/**
 * Fast-finger bonus points for answering swiftly (used in PARTY_POINTS and as tie-breaker in SURVIVAL).
 */
export function computeMillionaireSpeedBonus(
  rungPrize: number,
  responseMs: number,
  questionSeconds: number
): number {
  const maxMs = Math.max(1000, questionSeconds * 1000);
  const clamped = Math.max(0, Math.min(maxMs, responseMs));
  const speedRatio = 1 - clamped / maxMs; // 1.0 = instant, 0.0 = buzzer
  // Up to 20% of rung prize (rounded cleanly to nearest 10)
  return Math.round((rungPrize * 0.2 * speedRatio) / 10) * 10;
}

export function formatMillionaireMoney(amount: number): string {
  return `$${amount.toLocaleString("en-US")}`;
}
