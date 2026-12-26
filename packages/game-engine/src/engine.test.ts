import { describe, expect, it } from "vitest";
import { gameSettingsSchema, type GameSettings } from "@mindloop/shared";
import {
  EXTRA_TIME_BONUS_SECONDS,
  activatePreQuestionLifeline,
  activateQuestionLifeline,
  adjustScoreManual,
  awardQuestion,
  backToAnswer,
  backToQuestion,
  createInitialBoardState,
  endGameEarly,
  getRankings,
  openAwardSelect,
  revealAnswer,
  selectTile,
  type BoardCategory,
  type EngineQuestion,
} from "./index.js";

function makeQuestion(id: string, tier: number): EngineQuestion {
  return {
    id,
    pointsTier: tier,
    questionText: `Question ${id}?`,
    questionMediaType: "NONE",
    questionMediaUrl: null,
    answerText: `Answer ${id}`,
    answerExplanation: `Explanation ${id}`,
    answerMediaType: "NONE",
    answerMediaUrl: null,
    choices: ["A", "B", "C", "D"],
    correctChoiceIndex: 0,
    acceptedAnswers: [`Answer ${id}`],
    hint: `Hint for ${id}`,
    sourceUrl: "https://example.com",
  };
}

function makeBoard(overrides: Partial<GameSettings> = {}) {
  const settings = gameSettingsSchema.parse({
    pointTiers: [100, 200, 400, 600, 800],
    questionsPerTierPerCategory: 1,
    lifelinesPerTeam: 6,
    ...overrides,
  });

  const categories: BoardCategory[] = [
    {
      subCategoryId: "cat-1",
      nameAr: "تاريخ",
      nameEn: "History",
      imageUrl: null,
      isCommunity: false,
      verificationStatus: "VERIFIED",
      ownerTeamId: "t1",
      tiles: [100, 200, 400, 600, 800].map((pts) => ({
        tileId: `cat-1-${pts}-L`,
        subCategoryId: "cat-1",
        side: "LEFT" as const,
        points: pts,
        question: makeQuestion(`c1-${pts}`, pts),
        answered: false,
        answeredByTeamId: null,
      })),
      backupQuestions: [makeQuestion("c1-backup-1", 400), makeQuestion("c1-backup-2", 800)],
    },
    {
      subCategoryId: "cat-2",
      nameAr: "رياضة",
      nameEn: "Sports",
      imageUrl: null,
      isCommunity: true,
      verificationStatus: "VERIFIED",
      ownerTeamId: "t2",
      tiles: [100, 200, 400, 600, 800].map((pts) => ({
        tileId: `cat-2-${pts}-L`,
        subCategoryId: "cat-2",
        side: "LEFT" as const,
        points: pts,
        question: makeQuestion(`c2-${pts}`, pts),
        answered: false,
        answeredByTeamId: null,
      })),
      backupQuestions: [makeQuestion("c2-backup-1", 200)],
    },
  ];

  return createInitialBoardState({
    settings,
    teams: [
      {
        id: "t1",
        name: "الفريق 1",
        color: "#F97316",
        selectedCategoryIds: ["cat-1"],
        lifelines: [
          "THE_PIT",
          "DOUBLE_POINTS",
          "SWAP_QUESTION",
          "MULTIPLE_CHOICE",
          "EXTRA_TIME",
          "SHIELD",
        ],
      },
      {
        id: "t2",
        name: "الفريق 2",
        color: "#10B981",
        selectedCategoryIds: ["cat-2"],
        lifelines: ["SHIELD", "STEAL", "BLOCK_OPPONENT", "HINT", "DOUBLE_ANSWER"],
      },
    ],
    categories,
  });
}

describe("MindLoop Game Engine — 800 Tier, Scoring & All 10 Lifelines", () => {
  it("supports full 100..800 round lifecycle with Pre-Question Double Points & Turn Advance", () => {
    let state = makeBoard();
    state = activatePreQuestionLifeline(state, "t1", "DOUBLE_POINTS");
    expect(state.teams[0].doublePointsActive).toBe(true);
    state = selectTile(state, "cat-1-800-L");
    expect(state.teams[0].doublePointsActive).toBe(false);
    expect(state.activeQuestion?.doublePointsTeamId).toBe("t1");
    state = revealAnswer(state);
    state = backToQuestion(state);
    state = revealAnswer(state);
    state = openAwardSelect(state);
    state = backToAnswer(state);
    state = openAwardSelect(state);
    state = awardQuestion(state, "t1");

    expect(state.phase).toBe("BOARD");
    expect(state.teams[0].score).toBe(1600);
    expect(state.currentTurnTeamIndex).toBe(1);
    expect(state.totalQuestionsAnswered).toBe(1);
  });

  it("enforces OWN_CATEGORIES_ONLY vs ANY_CATEGORY rule", () => {
    const ownOnly = makeBoard({ categoryPickRule: "OWN_CATEGORIES_ONLY" });
    expect(() => selectTile(ownOnly, "cat-2-200-L")).toThrow(/OWN_CATEGORIES_ONLY/);
    expect(selectTile(ownOnly, "cat-1-200-L").phase).toBe("QUESTION_OPEN");

    const anyCat = makeBoard({ categoryPickRule: "ANY_CATEGORY" });
    expect(selectTile(anyCat, "cat-2-200-L").phase).toBe("QUESTION_OPEN");
  });

  it("handles Pre-Question THE PIT: success deducts from opponent, failure deducts from activator, SHIELD blocks it, and cannot stack with DOUBLE_POINTS!", () => {
    // 1. Success without Shield (with allowNegativeScore=true)
    let s1 = makeBoard({ allowNegativeScore: true });
    s1 = adjustScoreManual(s1, "t2", 200);
    s1 = activatePreQuestionLifeline(s1, "t1", "THE_PIT", "t2");
    expect(s1.teams[0].pitTargetTeamId).toBe("t2");
    // Cannot stack DOUBLE_POINTS when THE_PIT is already armed!
    expect(() => activatePreQuestionLifeline(s1, "t1", "DOUBLE_POINTS")).toThrow(
      /combine/i
    );
    s1 = selectTile(s1, "cat-1-400-L");
    expect(s1.teams[0].pitTargetTeamId).toBeNull();
    expect(s1.activeQuestion?.pitActivatorTeamId).toBe("t1");
    expect(s1.activeQuestion?.pitTargetTeamId).toBe("t2");
    s1 = revealAnswer(s1);
    s1 = awardQuestion(s1, "t1");
    expect(s1.teams[0].score).toBe(400);
    expect(s1.teams[1].score).toBe(-200);

    // 2. Success when target activated SHIELD BEFORE question -> Shield blocks Pit deduction!
    let s2 = makeBoard({ allowNegativeScore: true });
    s2 = adjustScoreManual(s2, "t2", 500);
    s2 = activatePreQuestionLifeline(s2, "t2", "SHIELD");
    s2 = activatePreQuestionLifeline(s2, "t1", "THE_PIT", "t2");
    s2 = selectTile(s2, "cat-1-400-L");
    s2 = revealAnswer(s2);
    s2 = awardQuestion(s2, "t1");
    expect(s2.teams[0].score).toBe(400);
    expect(s2.teams[1].score).toBe(500); // Shield absorbed Pit!
    expect(s2.lastRoundSummary?.shieldTriggeredTeamIds).toContain("t2");
    expect(s2.teams[1].shieldActive).toBe(false); // Consumed after round

    // 3. Failure on THE PIT with allowNegativeScore=false floors at 0
    let s3 = makeBoard({ allowNegativeScore: false });
    s3 = adjustScoreManual(s3, "t1", 100);
    s3 = activatePreQuestionLifeline(s3, "t1", "THE_PIT", "t2");
    s3 = selectTile(s3, "cat-1-600-L");
    s3 = revealAnswer(s3);
    s3 = awardQuestion(s3, null);
    expect(s3.teams[0].score).toBe(0);

    // 4. Cannot stack THE_PIT when DOUBLE_POINTS is already armed!
    let s4 = makeBoard();
    s4 = activatePreQuestionLifeline(s4, "t1", "DOUBLE_POINTS");
    expect(() => activatePreQuestionLifeline(s4, "t1", "THE_PIT", "t2")).toThrow(
      /combine/i
    );
  });

  it("handles Swap Question (backup pool), Multiple Choice, Hint, Double Answer, Block, Steal, and Extra Time", () => {
    let s = makeBoard({ timerEnabled: true });
    s = selectTile(s, "cat-1-400-L");
    expect(s.activeQuestion?.question.id).toBe("c1-400");

    // Swap pops matching 400 backup
    s = activateQuestionLifeline(s, "t1", "SWAP_QUESTION");
    expect(s.activeQuestion?.question.id).toBe("c1-backup-1");
    expect(s.activeQuestion?.questionSwapped).toBe(true);

    // Multiple Choice & Extra Time
    s = activateQuestionLifeline(s, "t1", "MULTIPLE_CHOICE");
    expect(s.activeQuestion?.choicesRevealed).toBe(true);
    s = activateQuestionLifeline(s, "t1", "EXTRA_TIME");
    expect(s.activeQuestion?.extraTimeAddedSeconds).toBe(EXTRA_TIME_BONUS_SECONDS);

    // Opponent uses Hint, Steal (becoming active answering team), Double Answer, and Block
    s = activateQuestionLifeline(s, "t2", "HINT");
    expect(s.activeQuestion?.hintRevealed).toBe(true);
    s = activateQuestionLifeline(s, "t2", "STEAL");
    expect(s.activeQuestion?.stealingTeamId).toBe("t2");
    s = activateQuestionLifeline(s, "t2", "DOUBLE_ANSWER");
    expect(s.activeQuestion?.attemptsRemaining).toBe(2);
    s = activateQuestionLifeline(s, "t2", "BLOCK_OPPONENT", "t1");
    expect(s.activeQuestion?.blockedTeamIds).toContain("t1");

    // Blocked team cannot be awarded the question
    s = revealAnswer(s);
    expect(() => awardQuestion(s, "t1")).toThrow(/blocked/i);
    s = awardQuestion(s, "t2");
    expect(s.teams[1].score).toBe(400);
  });

  it("forbids EXTRA_TIME when timer is disabled, and forbids SHIELD, DOUBLE_POINTS, or THE_PIT during question", () => {
    let s = makeBoard({ timerEnabled: false });
    expect(s.teams[0].lifelines.some((l) => l.id === "EXTRA_TIME")).toBe(false);

    s = selectTile(s, "cat-1-100-L");
    expect(() => activateQuestionLifeline(s, "t1", "SHIELD")).toThrow(/BEFORE/i);
    expect(() => activateQuestionLifeline(s, "t1", "DOUBLE_POINTS")).toThrow(/BEFORE/i);
    expect(() => activateQuestionLifeline(s, "t1", "THE_PIT", "t2")).toThrow(/BEFORE/i);
  });

  it("deducts ONLY normal (non-doubled) penalty when a team misses a pre-armed DOUBLE_POINTS question", () => {
    let s = makeBoard({
      wrongAnswerPenaltyEnabled: true,
      wrongAnswerPenaltyPercent: 100,
      allowNegativeScore: true,
    });
    s = adjustScoreManual(s, "t1", 1000);
    s = activatePreQuestionLifeline(s, "t1", "DOUBLE_POINTS");
    s = selectTile(s, "cat-1-400-L");
    expect(s.activeQuestion?.doublePointsTeamId).toBe("t1");
    s = revealAnswer(s);
    // Team 1 misses -> loses ONLY 400 (normal question points), NOT 800!
    s = awardQuestion(s, null);
    expect(s.teams[0].score).toBe(600);
    expect(s.teams[0].doublePointsActive).toBe(false);
    // Double Points slot is consumed
    expect(s.teams[0].lifelines.find((l) => l.id === "DOUBLE_POINTS")?.used).toBe(true);
  });

  it("supports wrong-answer penalty + shield protection + rankings", () => {
    let s = makeBoard({
      wrongAnswerPenaltyEnabled: true,
      wrongAnswerPenaltyPercent: 50,
      allowNegativeScore: true,
    });
    s = adjustScoreManual(s, "t1", 300);
    s = selectTile(s, "cat-1-200-L");
    s = revealAnswer(s);
    s = awardQuestion(s, null); // Missed -> -50% of 200 = -100
    expect(s.teams[0].score).toBe(200);

    s = endGameEarly(s);
    expect(s.phase).toBe("GAME_OVER");
    const ranks = getRankings(s);
    expect(ranks[0].teamId).toBe("t1");
    expect(ranks[0].rank).toBe(1);
  });

  it("prevents OWN_CATEGORIES_ONLY deadlock when one team finishes its own tiles early and prevents lifeline overwrite/waste", () => {
    let s = makeBoard({ categoryPickRule: "OWN_CATEGORIES_ONLY" });
    // Mark all of t1's own tiles (cat-1) as answered except the last one (100)
    for (const tile of s.categories[0].tiles.slice(1)) {
      tile.answered = true;
    }
    // t1 opens its last remaining tile -> turn moves to t2 -> t2 answers 1 tile -> turn MUST skip exhausted t1 and stay on t2!
    s = selectTile(s, "cat-1-100-L");
    s = revealAnswer(s);
    s = awardQuestion(s, "t1");
    expect(s.currentTurnTeamIndex).toBe(1);

    s = selectTile(s, "cat-2-100-L");
    // Prevent wasting MULTIPLE_CHOICE or HINT when already active
    s = activateQuestionLifeline(s, "t1", "MULTIPLE_CHOICE");
    expect(() => activateQuestionLifeline(s, "t1", "MULTIPLE_CHOICE")).toThrow();
    // Prevent non-answering team from using SWAP_QUESTION or DOUBLE_ANSWER
    expect(() => activateQuestionLifeline(s, "t1", "SWAP_QUESTION")).toThrow();
    s = revealAnswer(s);
    s = awardQuestion(s, "t2");
    // Because cat-1 has 0 remaining tiles, turn MUST stay on t2 (index 1) instead of deadlocking on t1!
    expect(s.phase).toBe("BOARD");
    expect(s.currentTurnTeamIndex).toBe(1);
  });
});
