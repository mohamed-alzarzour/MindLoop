import { z } from "zod";
import { normalizeLetterRushWord } from "./letterRush.js";

export const createAuctionRoomSchema = z.object({
  name: z.string().trim().min(2).max(80).default("تحدي المزايدة — عدّد لي"),
  language: z.enum(["AR", "EN"]).default("AR"),
  teamCount: z.union([z.literal(2), z.literal(3), z.literal(4)]).default(2),
  teamNames: z.array(z.string().trim().min(1).max(30)).min(2).max(4).optional(),
  totalRounds: z.number().int().min(2).max(12).default(6),
  namingSeconds: z.number().int().min(15).max(60).default(30),
  minBid: z.number().int().min(2).max(6).default(3),
  maxBid: z.number().int().min(8).max(20).default(15),
});

export type CreateAuctionRoomInput = z.infer<typeof createAuctionRoomSchema>;

export const AUCTION_POINTS_PER_ITEM = 100;

export interface AuctionRoundResult {
  bidderTeamId: string;
  targetBid: number;
  acceptedCount: number;
  succeeded: boolean;
  teamDeltas: Record<string, number>;
}

/**
 * Deterministic scoring for Top 10 Auction ("تحدي المزايدة / عدّد لي"):
 * - If bidding team hits `acceptedCount >= targetBid`: Bidder earns `targetBid * 100` pts!
 * - If bidding team falls short: Challengers share `targetBid * 100` pts (for 2 teams, opponent gets the full `targetBid * 100`!).
 */
export function scoreAuctionRound(params: {
  teamIds: string[];
  bidderTeamId: string;
  targetBid: number;
  acceptedCount: number;
}): AuctionRoundResult {
  const teamDeltas: Record<string, number> = {};
  for (const tid of params.teamIds) {
    teamDeltas[tid] = 0;
  }

  const pot = params.targetBid * AUCTION_POINTS_PER_ITEM;
  const succeeded = params.acceptedCount >= params.targetBid;

  if (succeeded) {
    teamDeltas[params.bidderTeamId] = pot;
  } else {
    const challengers = params.teamIds.filter(
      (id) => id !== params.bidderTeamId
    );
    if (challengers.length > 0) {
      const share = Math.round(pot / challengers.length);
      for (const cid of challengers) {
        teamDeltas[cid] = share;
      }
    }
  }

  return {
    bidderTeamId: params.bidderTeamId,
    targetBid: params.targetBid,
    acceptedCount: params.acceptedCount,
    succeeded,
    teamDeltas,
  };
}

/**
 * Checks whether a typed item automatically matches one of the topic's verified examples
 * (using Arabic/English normalization), while guarding against duplicate entries!
 */
export function matchesAuctionExample(params: {
  text: string;
  examples: string[];
  alreadyNamed: string[];
  language: "AR" | "EN";
}): { isDuplicate: boolean; autoMatched: boolean } {
  const keyOf = (raw: string): string => {
    const norm = normalizeLetterRushWord(raw, params.language);
    if (norm) return norm;
    // Fallback for English brand/app names typed in AR rooms (e.g. "BMW", "WhatsApp", "FIFA")
    return raw.trim().toLowerCase().replace(/\s+/g, " ");
  };

  const key = keyOf(params.text);
  if (!key) return { isDuplicate: false, autoMatched: false };

  const existingKeys = new Set(params.alreadyNamed.map(keyOf));
  if (existingKeys.has(key)) {
    return { isDuplicate: true, autoMatched: false };
  }

  const exampleKeys = new Set(params.examples.map(keyOf));
  return { isDuplicate: false, autoMatched: exampleKeys.has(key) };
}
