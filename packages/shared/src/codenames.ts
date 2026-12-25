import { z } from "zod";
import { normalizeLetterRushWord } from "./letterRush.js";

export type CodenamesTeam = "RED" | "BLUE";
export type CodenamesPlayerRole = "SPYMASTER" | "OPERATIVE";
export type CodenamesCardRole = "RED" | "BLUE" | "NEUTRAL" | "ASSASSIN";
export type CodenamesPublicCardRole = CodenamesCardRole | "HIDDEN";

export interface CodenamesCard {
  index: number; // 0..24
  word: string;
  role: CodenamesCardRole;
  revealed: boolean;
  revealedByTeam: CodenamesTeam | null;
}

export interface CodenamesClueEntry {
  round: number;
  team: CodenamesTeam;
  word: string;
  count: number; // 0 means unlimited (∞)
  givenBy: string;
}

export const createCodenamesRoomSchema = z.object({
  name: z.string().trim().min(2).max(80).default("سهرة كود نيمز"),
  language: z.enum(["AR", "EN"]).default("AR"),
  redTeamName: z.string().trim().min(1).max(32).default("الفريق الأحمر"),
  blueTeamName: z.string().trim().min(1).max(32).default("الفريق الأزرق"),
  turnSeconds: z.number().int().min(0).max(180).default(90), // 0 = no timer
});

export type CreateCodenamesRoomInput = z.infer<
  typeof createCodenamesRoomSchema
>;

function shuffle<T>(arr: readonly T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Generates a fresh 5x5 Codenames board:
 * - Starting team gets 9 cards
 * - Second team gets 8 cards
 * - 7 Neutral bystanders
 * - 1 Assassin card (instant loss!)
 */
export function generateCodenamesBoard(
  wordPool: readonly string[],
  startingTeam?: CodenamesTeam
): { cards: CodenamesCard[]; startingTeam: CodenamesTeam } {
  const starter: CodenamesTeam =
    startingTeam ?? (Math.random() < 0.5 ? "RED" : "BLUE");
  const second: CodenamesTeam = starter === "RED" ? "BLUE" : "RED";

  const uniqueWords = Array.from(new Set(wordPool));
  if (uniqueWords.length < 25) {
    throw new Error("Codenames word pool needs at least 25 unique words");
  }

  const chosenWords = shuffle(uniqueWords).slice(0, 25);
  const roles: CodenamesCardRole[] = shuffle([
    ...Array<CodenamesCardRole>(9).fill(starter),
    ...Array<CodenamesCardRole>(8).fill(second),
    ...Array<CodenamesCardRole>(7).fill("NEUTRAL"),
    "ASSASSIN",
  ]);

  const cards: CodenamesCard[] = chosenWords.map((word, index) => ({
    index,
    word,
    role: roles[index],
    revealed: false,
    revealedByTeam: null,
  }));

  return { cards, startingTeam: starter };
}

/**
 * Validates that a Spymaster's clue is a single word and does NOT match
 * any unrevealed word currently sitting on the 5x5 board!
 */
export function validateCodenamesClue(params: {
  clueWord: string;
  cards: CodenamesCard[];
  language: "AR" | "EN";
}): { ok: boolean; error?: string } {
  const trimmed = params.clueWord.trim();
  if (trimmed.length < 2 || trimmed.length > 30) {
    return {
      ok: false,
      error:
        params.language === "AR"
          ? "اكتب كلمة تلميح واحدة صحيحة"
          : "Enter a valid single clue word",
    };
  }
  if (/\s/.test(trimmed)) {
    return {
      ok: false,
      error:
        params.language === "AR"
          ? "يجب أن يكون التلميح كلمة واحدة فقط بدون مسافات!"
          : "Clue must be a single word with no spaces!",
    };
  }

  const normClue = normalizeLetterRushWord(trimmed, params.language);
  if (!normClue || normClue.length < 2) {
    return {
      ok: false,
      error:
        params.language === "AR"
          ? "يجب كتابة التلميح بحروف عربية صحيحة!"
          : "Clue must use valid English letters!",
    };
  }

  for (const card of params.cards) {
    if (card.revealed) continue;
    const normCard = normalizeLetterRushWord(card.word, params.language);
    if (!normCard) continue;
    if (
      normClue === normCard ||
      (normClue.length >= 3 && normCard.includes(normClue)) ||
      (normCard.length >= 3 && normClue.includes(normCard))
    ) {
      return {
        ok: false,
        error:
          params.language === "AR"
            ? `ممنوع! التلميح يطابق أو يحتوي كلمة موجودة على اللوحة («${card.word}»)`
            : `Illegal clue — matches or contains board word "${card.word}"!`,
      };
    }
  }

  return { ok: true };
}
