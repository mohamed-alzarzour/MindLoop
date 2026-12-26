import { z } from "zod";

export interface LetterRushCategoryDef {
  id: string;
  nameAr: string;
  nameEn: string;
  emoji: string;
  defaultSelected?: boolean;
}

export const LETTER_RUSH_PRESET_CATEGORIES: LetterRushCategoryDef[] = [
  { id: "person", nameAr: "إنسان", nameEn: "Person", emoji: "🧑", defaultSelected: true },
  { id: "animal", nameAr: "حيوان", nameEn: "Animal", emoji: "🦁", defaultSelected: true },
  { id: "plant", nameAr: "نبات", nameEn: "Plant", emoji: "🌿", defaultSelected: true },
  { id: "object", nameAr: "جماد", nameEn: "Object", emoji: "🪑", defaultSelected: true },
  { id: "country", nameAr: "بلاد", nameEn: "Country / City", emoji: "🌍", defaultSelected: true },
  { id: "food", nameAr: "أكلة أو مشروب", nameEn: "Food / Drink", emoji: "🍕" },
  { id: "job", nameAr: "مهنة", nameEn: "Profession", emoji: "👨‍⚕️" },
  { id: "movie", nameAr: "مسلسل أو فيلم", nameEn: "Movie / Series", emoji: "🎬" },
  { id: "sport", nameAr: "رياضة أو نادي", nameEn: "Sport / Club", emoji: "⚽" },
  { id: "brand", nameAr: "ماركة أو سيارة", nameEn: "Brand / Car", emoji: "🚗" },
  { id: "adjective", nameAr: "صفة", nameEn: "Adjective", emoji: "✨" },
];

export const ARABIC_LETTERS_ALL = [
  "أ", "ب", "ت", "ث", "ج", "ح", "خ", "د", "ذ", "ر", "ز", "س", "ش", "ص",
  "ض", "ط", "ظ", "ع", "غ", "ف", "ق", "ك", "ل", "م", "ن", "ه", "و", "ي",
] as const;

export const ARABIC_LETTERS_EASY = [
  "أ", "ب", "ت", "ج", "ح", "خ", "د", "ر", "ز", "س", "ش", "ص",
  "ط", "ع", "غ", "ف", "ق", "ك", "ل", "م", "ن", "ه", "و", "ي",
] as const;

export const ENGLISH_LETTERS_ALL = [
  "A", "B", "C", "D", "E", "F", "G", "H", "I", "J", "K", "L", "M",
  "N", "O", "P", "R", "S", "T", "U", "V", "W",
] as const;

export const letterRushCategorySchema = z.object({
  id: z.string().trim().min(1).max(40),
  nameAr: z.string().trim().min(1).max(40),
  nameEn: z.string().trim().min(1).max(40),
  emoji: z.string().trim().max(8).default("✨"),
});

export const createLetterRushRoomSchema = z
  .object({
    name: z.string().trim().min(2).max(80).default("سباق الحروف"),
    language: z.enum(["AR", "EN"]).default("AR"),
    easyLettersOnly: z.boolean().default(true),
    totalRounds: z.number().int().min(1).max(12).default(5),
    roundSeconds: z.number().int().min(20).max(180).default(60),
    stopCountdownSeconds: z.number().int().min(3).max(15).default(5),
    allowStopButton: z.boolean().default(true),
    uniquePoints: z.number().int().min(2).max(100).default(20),
    duplicatePoints: z.number().int().min(1).max(50).default(10),
    categories: z
      .array(letterRushCategorySchema)
      .min(3)
      .max(8)
      .refine(
        (cats) => new Set(cats.map((c) => c.id)).size === cats.length,
        "Category IDs must be unique"
      ),
  })
  .refine(
    (d) => d.uniquePoints >= d.duplicatePoints,
    "uniquePoints must be >= duplicatePoints"
  );

export type CreateLetterRushRoomInput = z.infer<typeof createLetterRushRoomSchema>;

/**
 * Normalizes an Arabic or English word for fair duplicate detection and starting-letter check:
 * - Removes Arabic diacritics (tashkeel) and tatweel
 * - Unifies Alef variants (أ إ آ ٱ -> ا), Taa Marbuta (ة -> ه), Alef Maksura (ى -> ي)
 * - Strips leading Arabic definite article "ال" (if word length > 3) or English "the "
 */
export function normalizeLetterRushWord(
  raw: string,
  lang: "AR" | "EN"
): string {
  let s = raw.trim().toLowerCase();
  if (!s) return "";

  if (lang === "AR") {
    // Strip diacritics, tatweel, and Arabic/Latin punctuation (keep true Arabic letters, digits, spaces)
    const strippedRaw = s
      .replace(/[\u064B-\u065F\u0670\u0640]/g, "")
      .replace(/[^\u0621-\u064A0-9\s]/g, "")
      .replace(/\s+/g, " ")
      .trim();

    // Only treat bare "ال" (NOT "أل"/"إل"/"آل" like ألمانيا/ألعاب/إلهام!) as definite article!
    const hasDefiniteAl = strippedRaw.startsWith("ال") && strippedRaw.length > 3;

    s = strippedRaw
      .replace(/[أإآٱ]/g, "ا")
      .replace(/ة/g, "ه")
      .replace(/ى/g, "ي")
      .replace(/[ئؤ]/g, "ء");

    if (hasDefiniteAl) {
      s = s.slice(2);
    }
    return s;
  }

  s = s
    .replace(/[^a-z0-9\s]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (s.startsWith("the ") && s.length > 4) {
    s = s.slice(4);
  }
  return s;
}

export function normalizeTargetLetter(letter: string, lang: "AR" | "EN"): string {
  const trimmed = letter.trim().toLowerCase();
  if (lang === "AR") {
    return trimmed
      .replace(/[\u064B-\u065F\u0670\u0640]/g, "")
      .replace(/[أإآٱ]/g, "ا")
      .replace(/ة/g, "ه")
      .replace(/ى/g, "ي");
  }
  return trimmed.slice(0, 1);
}

/**
 * Checks whether a submitted word genuinely starts with the round's target letter.
 * Handles bare words ("أسد"), definite-article forms ("الأسد"), AND protects real "ألمانيا/ألعاب" words!
 */
export function wordStartsWithTargetLetter(
  rawWord: string,
  targetLetter: string,
  lang: "AR" | "EN"
): boolean {
  const normTarget = normalizeTargetLetter(targetLetter, lang);
  if (!normTarget) return false;

  const trimmed = rawWord.trim();
  if (!trimmed) return false;

  if (lang === "AR") {
    // Keep ONLY genuine Arabic letters + spaces (blocks punctuation/digits spoofing e.g. "أ؟" or "أ1")
    const lettersRaw = trimmed
      .replace(/[\u064B-\u065F\u0670\u0640]/g, "")
      .replace(/[^\u0621-\u064A\s]/g, "")
      .replace(/\s+/g, " ")
      .trim();

    const compactLen = lettersRaw.replace(/\s/g, "").length;
    if (compactLen < 2) return false;

    const hasDefiniteAl = lettersRaw.startsWith("ال") && lettersRaw.length > 3;
    const cleaned = lettersRaw
      .replace(/[أإآٱ]/g, "ا")
      .replace(/ة/g, "ه")
      .replace(/ى/g, "ي");

    if (cleaned.startsWith(normTarget)) return true;
    if (hasDefiniteAl) {
      return cleaned.slice(2).startsWith(normTarget);
    }
    return false;
  }

  const lettersEn = trimmed
    .toLowerCase()
    .replace(/[^a-z\s]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  const strippedEn =
    lettersEn.startsWith("the ") && lettersEn.length > 4
      ? lettersEn.slice(4)
      : lettersEn;
  if (strippedEn.replace(/\s/g, "").length < 2) return false;
  return strippedEn.startsWith(normTarget);
}

export type LetterRushCellStatus =
  | "UNIQUE"
  | "DUPLICATE"
  | "INVALID_LETTER"
  | "EMPTY"
  | "REJECTED";

export interface LetterRushScoredCell {
  playerId: string;
  categoryId: string;
  rawText: string;
  normalized: string;
  status: LetterRushCellStatus;
  points: number;
  aiNote?: string;
}

export interface LetterRushRoundScoreResult {
  cells: Record<string, Record<string, LetterRushScoredCell>>; // [playerId][categoryId]
  roundTotals: Record<string, number>;
  uniqueCounts: Record<string, number>;
}

/**
 * Pure deterministic scoring engine for a Letter Rush round:
 * - UNIQUE valid word -> uniquePoints (default 20)
 * - DUPLICATE valid word (2+ players wrote same normalized word) -> duplicatePoints (default 10)
 * - EMPTY, wrong starting letter, or REJECTED by Crowd Court / AI -> 0
 */
export function scoreLetterRushRound(params: {
  letter: string;
  language: "AR" | "EN";
  categoryIds: string[];
  playerIds: string[];
  answers: Record<string, Record<string, string>>;
  rejectedKeys: Set<string>;
  acceptedOverrideKeys?: Set<string>;
  aiNotes?: Record<string, string>;
  uniquePoints: number;
  duplicatePoints: number;
}): LetterRushRoundScoreResult {
  const {
    letter,
    language,
    categoryIds,
    playerIds,
    answers,
    rejectedKeys,
    acceptedOverrideKeys = new Set<string>(),
    aiNotes = {},
    uniquePoints,
    duplicatePoints,
  } = params;

  const cells: Record<string, Record<string, LetterRushScoredCell>> = {};
  const roundTotals: Record<string, number> = {};
  const uniqueCounts: Record<string, number> = {};

  for (const pid of playerIds) {
    cells[pid] = {};
    roundTotals[pid] = 0;
    uniqueCounts[pid] = 0;
  }

  for (const catId of categoryIds) {
    // 1. Collect normalized valid answers in this category to count duplicates
    const freq = new Map<string, number>();
    const preParsed = new Map<
      string,
      { raw: string; norm: string; validStart: boolean; rejected: boolean }
    >();

    for (const pid of playerIds) {
      const raw = (answers[pid]?.[catId] || "").trim();
      const norm = normalizeLetterRushWord(raw, language);
      const key = `${pid}:${catId}`;
      const rejected = rejectedKeys.has(key);
      const forceAccepted = acceptedOverrideKeys.has(key);
      const validStart =
        raw.length > 0 &&
        (forceAccepted || wordStartsWithTargetLetter(raw, letter, language));

      preParsed.set(pid, { raw, norm, validStart, rejected });

      if (raw && validStart && !rejected && norm) {
        freq.set(norm, (freq.get(norm) || 0) + 1);
      }
    }

    // 2. Assign score & status to each player's cell
    for (const pid of playerIds) {
      const entry = preParsed.get(pid)!;
      const key = `${pid}:${catId}`;
      let status: LetterRushCellStatus;
      let points = 0;

      if (!entry.raw) {
        status = "EMPTY";
      } else if (entry.rejected) {
        status = "REJECTED";
      } else if (!entry.validStart) {
        status = "INVALID_LETTER";
      } else if ((freq.get(entry.norm) || 0) > 1) {
        status = "DUPLICATE";
        points = duplicatePoints;
      } else {
        status = "UNIQUE";
        points = uniquePoints;
        uniqueCounts[pid] += 1;
      }

      cells[pid][catId] = {
        playerId: pid,
        categoryId: catId,
        rawText: entry.raw,
        normalized: entry.norm,
        status,
        points,
        ...(aiNotes[key] ? { aiNote: aiNotes[key] } : {}),
      };
      roundTotals[pid] += points;
    }
  }

  return { cells, roundTotals, uniqueCounts };
}
