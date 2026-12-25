import { z } from "zod";
import { normalizeLetterRushWord } from "./letterRush.js";

export type HexTeamId = "RED" | "GREEN";
export type HexCellOwner = HexTeamId | null;

export interface HexCell {
  index: number; // 0..24
  row: number; // 0..4
  col: number; // 0..4
  letter: string;
  owner: HexCellOwner;
}

export const HEX_GRID_SIZE = 5;

export const HEX_ARABIC_POOL = [
  "أ", "ب", "ت", "ث", "ج", "ح", "خ", "د", "ذ", "ر", "ز", "س", "ش", "ص",
  "ض", "ط", "ع", "غ", "ف", "ق", "ك", "ل", "م", "ن", "ه", "و", "ي",
] as const;

export const HEX_ENGLISH_POOL = [
  "A", "B", "C", "D", "E", "F", "G", "H", "I", "J", "K", "L", "M",
  "N", "O", "P", "Q", "R", "S", "T", "U", "V", "W", "Y", "Z",
] as const;

export const createHexLettersRoomSchema = z.object({
  name: z.string().trim().min(2).max(80).default("سهرة خلية الحروف"),
  language: z.enum(["AR", "EN"]).default("AR"),
  redTeamName: z.string().trim().min(1).max(32).default("الفريق الأحمر"),
  greenTeamName: z.string().trim().min(1).max(32).default("الفريق الأخضر"),
  playStyle: z.enum(["BUZZER", "FAST_TYPING"]).default("BUZZER"),
  buzzAnswerSeconds: z.number().int().min(5).max(30).default(12),
  questionSeconds: z.number().int().min(15).max(90).default(35),
});

export type CreateHexLettersRoomInput = z.infer<
  typeof createHexLettersRoomSchema
>;

function shuffleArray<T>(items: readonly T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function generateHexBoard(language: "AR" | "EN"): HexCell[] {
  const pool = language === "EN" ? HEX_ENGLISH_POOL : HEX_ARABIC_POOL;
  const picked = shuffleArray(pool).slice(0, HEX_GRID_SIZE * HEX_GRID_SIZE);

  const cells: HexCell[] = [];
  for (let row = 0; row < HEX_GRID_SIZE; row++) {
    for (let col = 0; col < HEX_GRID_SIZE; col++) {
      const index = row * HEX_GRID_SIZE + col;
      cells.push({
        index,
        row,
        col,
        letter: picked[index],
        owner: null,
      });
    }
  }
  return cells;
}

/**
 * Returns valid 6-connected neighbor coordinates for an odd-r offset hex grid
 * (odd rows shifted right by half a hex width).
 */
export function getHexNeighbors(
  row: number,
  col: number,
  size = HEX_GRID_SIZE
): Array<{ row: number; col: number }> {
  const evenRowOffsets = [
    [0, -1],
    [0, 1],
    [-1, -1],
    [-1, 0],
    [1, -1],
    [1, 0],
  ];
  const oddRowOffsets = [
    [0, -1],
    [0, 1],
    [-1, 0],
    [-1, 1],
    [1, 0],
    [1, 1],
  ];

  const offsets = row % 2 === 0 ? evenRowOffsets : oddRowOffsets;
  const neighbors: Array<{ row: number; col: number }> = [];

  for (const [dr, dc] of offsets) {
    const nr = row + dr;
    const nc = col + dc;
    if (nr >= 0 && nr < size && nc >= 0 && nc < size) {
      neighbors.push({ row: nr, col: nc });
    }
  }
  return neighbors;
}

/**
 * BFS pathfinder detecting whether RED connected Top (row 0) <-> Bottom (row 4)
 * OR GREEN connected Left (col 0) <-> Right (col 4).
 * Returns the exact winning cell indices in order so the TV can illuminate the golden path!
 */
export function findHexWinningPath(
  cells: HexCell[],
  team: HexTeamId,
  size = HEX_GRID_SIZE
): number[] | null {
  const ownerAt = (r: number, c: number) => cells[r * size + c]?.owner;

  const queue: number[] = [];
  const parent = new Map<number, number | null>();

  // Seed BFS from starting edge
  for (let i = 0; i < size; i++) {
    const startRow = team === "RED" ? 0 : i;
    const startCol = team === "RED" ? i : 0;
    if (ownerAt(startRow, startCol) === team) {
      const idx = startRow * size + startCol;
      queue.push(idx);
      parent.set(idx, null);
    }
  }

  let head = 0;
  while (head < queue.length) {
    const currIdx = queue[head++];
    const r = Math.floor(currIdx / size);
    const c = currIdx % size;

    const reachedGoal = team === "RED" ? r === size - 1 : c === size - 1;
    if (reachedGoal) {
      const path: number[] = [];
      let trace: number | null | undefined = currIdx;
      while (trace !== null && trace !== undefined) {
        path.push(trace);
        trace = parent.get(trace);
      }
      return path.reverse();
    }

    for (const n of getHexNeighbors(r, c, size)) {
      const nIdx = n.row * size + n.col;
      if (!parent.has(nIdx) && ownerAt(n.row, n.col) === team) {
        parent.set(nIdx, currIdx);
        queue.push(nIdx);
      }
    }
  }

  return null;
}

function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  const dp: number[] = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= n; j++) {
      const temp = dp[j];
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + cost);
      prev = temp;
    }
  }
  return dp[n];
}

/**
 * Smart bilingual matcher for Hex Letters typed answers (Arabic hamza/taa marbuta/ال tolerant
 * + true Levenshtein edit distance <= 1 for 5+ character words).
 */
export function matchHexAnswer(
  submitted: string,
  answerText: string,
  acceptedAnswers: string[],
  language: "AR" | "EN"
): boolean {
  const normSub = normalizeLetterRushWord(submitted, language);
  if (!normSub || normSub.length < 2) return false;

  const candidates = [answerText, ...acceptedAnswers]
    .map((a) => normalizeLetterRushWord(a, language))
    .filter(Boolean);

  for (const cand of candidates) {
    if (normSub === cand) return true;
    if (cand.length >= 5 && Math.abs(normSub.length - cand.length) <= 1) {
      if (levenshtein(normSub, cand) <= 1) return true;
    }
  }
  return false;
}
