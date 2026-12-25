import { z } from "zod";

export const SPY_LOOP_CATEGORY_IDS = [
  "food",
  "animals",
  "places",
  "objects",
  "sports",
  "countries",
  "jobs",
] as const;

export type SpyLoopCategoryId = (typeof SPY_LOOP_CATEGORY_IDS)[number];

export const createSpyLoopRoomSchema = z.object({
  name: z.string().trim().min(2).max(80).default("سهرة برا السالفة"),
  language: z.enum(["AR", "EN"]).default("AR"),
  categoryId: z.union([z.literal("ALL"), z.enum(SPY_LOOP_CATEGORY_IDS)]).default("ALL"),
  totalRounds: z.number().int().min(1).max(10).default(5),
  spyCount: z.union([z.literal(1), z.literal(2)]).default(1),
  discussionSeconds: z.number().int().min(30).max(300).default(120),
  voteSeconds: z.number().int().min(15).max(90).default(35),
  spyGuessSeconds: z.number().int().min(15).max(60).default(25),
  showCategoryToSpy: z.boolean().default(true),
});

export type CreateSpyLoopRoomInput = z.infer<typeof createSpyLoopRoomSchema>;

export const SPY_INSIDER_CATCH_POINTS = 100;
export const SPY_ESCAPE_VOTE_POINTS = 100;
export const SPY_WORD_GUESS_POINTS = 150;

export interface SpyVoteTally {
  votesByTarget: Record<string, string[]>; // targetPlayerId -> voterPlayerIds[]
  mostVotedPlayerIds: string[];
  maxVotes: number;
  spyCaughtByMajority: boolean;
}

export interface SpyRoundScoreSummary {
  spyIds: string[];
  secretWord: string;
  spyGuessedWord: string | null;
  spyGuesses?: Record<string, string>;
  spyGuessedCorrectly: boolean;
  voteTally: SpyVoteTally;
  playerRoundDeltas: Record<string, number>;
  insiderCatchIds: string[];
}

/**
 * Tallies votes and determines whether the group successfully caught a Spy
 * (strict plurality: a spy is uniquely the most-voted player, or all top-tied players are spies).
 */
export function tallySpyVotes(params: {
  votes: Record<string, string>; // voterId -> targetPlayerId
  spyIds: string[];
}): SpyVoteTally {
  const votesByTarget: Record<string, string[]> = {};
  for (const [voterId, targetId] of Object.entries(params.votes)) {
    if (!votesByTarget[targetId]) votesByTarget[targetId] = [];
    votesByTarget[targetId].push(voterId);
  }

  let maxVotes = 0;
  for (const voters of Object.values(votesByTarget)) {
    if (voters.length > maxVotes) maxVotes = voters.length;
  }

  const mostVotedPlayerIds =
    maxVotes > 0
      ? Object.entries(votesByTarget)
          .filter(([, voters]) => voters.length === maxVotes)
          .map(([targetId]) => targetId)
      : [];

  const spyCaughtByMajority =
    mostVotedPlayerIds.length > 0 &&
    mostVotedPlayerIds.every((id) => params.spyIds.includes(id));

  return {
    votesByTarget,
    mostVotedPlayerIds,
    maxVotes,
    spyCaughtByMajority,
  };
}

/**
 * Deterministic scoring for Spy / Imposter Loop ("برا السالفة"):
 * - Every non-spy who voted for a real spy -> +100 pts
 * - If spies escaped majority vote -> each spy -> +100 pts
 * - If spy correctly picks the secret word from the 8 category options -> each spy -> +150 pts
 */
export function scoreSpyRound(params: {
  playerIds: string[];
  spyIds: string[];
  votes: Record<string, string>;
  secretWord: string;
  spyGuessedWord: string | null;
  spyGuesses?: Record<string, string>;
}): SpyRoundScoreSummary {
  const tally = tallySpyVotes({ votes: params.votes, spyIds: params.spyIds });
  const playerRoundDeltas: Record<string, number> = {};
  const insiderCatchIds: string[] = [];

  for (const pid of params.playerIds) {
    playerRoundDeltas[pid] = 0;
  }

  // Reward every insider who accurately spotted a spy!
  for (const [voterId, targetId] of Object.entries(params.votes)) {
    if (!params.spyIds.includes(voterId) && params.spyIds.includes(targetId)) {
      playerRoundDeltas[voterId] =
        (playerRoundDeltas[voterId] || 0) + SPY_INSIDER_CATCH_POINTS;
      insiderCatchIds.push(voterId);
    }
  }

  const normalizedSecret = params.secretWord.trim().toLowerCase();
  const perSpyGuesses: Record<string, string> = { ...(params.spyGuesses || {}) };
  if (params.spyGuessedWord && Object.keys(perSpyGuesses).length === 0) {
    for (const sid of params.spyIds) {
      perSpyGuesses[sid] = params.spyGuessedWord;
    }
  }

  let anySpyGuessedCorrectly = false;
  for (const spyId of params.spyIds) {
    // Individual escape credit: a spy is only "caught" if they are in mostVotedPlayerIds while majority caught spy!
    const thisSpyCaught =
      tally.spyCaughtByMajority && tally.mostVotedPlayerIds.includes(spyId);
    if (!thisSpyCaught) {
      playerRoundDeltas[spyId] =
        (playerRoundDeltas[spyId] || 0) + SPY_ESCAPE_VOTE_POINTS;
    }
    const guess = perSpyGuesses[spyId];
    if (guess && guess.trim().toLowerCase() === normalizedSecret) {
      anySpyGuessedCorrectly = true;
      playerRoundDeltas[spyId] =
        (playerRoundDeltas[spyId] || 0) + SPY_WORD_GUESS_POINTS;
    }
  }

  return {
    spyIds: params.spyIds,
    secretWord: params.secretWord,
    spyGuessedWord:
      params.spyGuessedWord ||
      Object.values(perSpyGuesses)[0] ||
      null,
    spyGuesses: perSpyGuesses,
    spyGuessedCorrectly: anySpyGuessedCorrectly,
    voteTally: tally,
    playerRoundDeltas,
    insiderCatchIds,
  };
}

/**
 * Generates balanced Q&A question pairs so every player both asks and answers during Discussion!
 */
export function buildDiscussionPairs(
  playerIds: string[]
): Array<{ askerId: string; targetId: string }> {
  if (playerIds.length < 2) return [];
  const shuffled = [...playerIds];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  const pairs: Array<{ askerId: string; targetId: string }> = [];
  for (let i = 0; i < shuffled.length; i++) {
    const askerId = shuffled[i];
    const targetId = shuffled[(i + 1) % shuffled.length];
    pairs.push({ askerId, targetId });
  }
  return pairs;
}
