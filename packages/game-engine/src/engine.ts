import { LIFELINES, type GameSettings, type LifelineId } from "@mindloop/shared";
import type {
  ActiveQuestionState,
  BoardCategory,
  EngineTeam,
  GameBoardState,
  TeamRanking,
} from "./types.js";

export class GameEngineError extends Error {
  code: string;
  constructor(code: string, message: string) {
    super(message);
    this.code = code;
  }
}

export const EXTRA_TIME_BONUS_SECONDS = 45;

function applyScoreDelta(
  currentScore: number,
  delta: number,
  allowNegative: boolean
): number {
  const next = currentScore + delta;
  return allowNegative ? next : Math.max(0, next);
}

export function createInitialBoardState(params: {
  settings: GameSettings;
  teams: Array<{
    id: string;
    name: string;
    color: string;
    players?: string[];
    selectedCategoryIds: string[];
    lifelines: LifelineId[];
  }>;
  categories: BoardCategory[];
}): GameBoardState {
  if (params.teams.length < 2) {
    throw new GameEngineError("MIN_TEAMS", "At least 2 teams are required");
  }

  const normalizedTeams: EngineTeam[] = params.teams.map((t) => {
    const deduped = Array.from(new Set(t.lifelines));
    const allowedLifelines = deduped.filter((lf) => {
      if (lf === "EXTRA_TIME" && !params.settings.timerEnabled) {
        return false;
      }
      return params.settings.enabledLifelines.includes(lf);
    });

    return {
      id: t.id,
      name: t.name,
      color: t.color,
      players: t.players || [],
      score: 0,
      selectedCategoryIds: t.selectedCategoryIds,
      lifelines: allowedLifelines
        .slice(0, params.settings.lifelinesPerTeam)
        .map((id) => ({ id, used: false })),
      shieldActive: false,
      doublePointsActive: false,
      pitTargetTeamId: null,
    };
  });

  return {
    phase: "BOARD",
    settings: params.settings,
    teams: normalizedTeams,
    categories: params.categories,
    currentTurnTeamIndex: 0,
    activeQuestion: null,
    lastRoundSummary: null,
    totalQuestionsAnswered: 0,
  };
}

export function getCurrentTurnTeam(state: GameBoardState): EngineTeam {
  return state.teams[state.currentTurnTeamIndex];
}

export function canTeamPickCategory(
  state: GameBoardState,
  teamId: string,
  subCategoryId: string
): boolean {
  if (state.settings.categoryPickRule === "ANY_CATEGORY") return true;
  const team = state.teams.find((t) => t.id === teamId);
  if (!team) return false;
  return team.selectedCategoryIds.includes(subCategoryId);
}

/**
 * Activate a pre-question lifeline (SHIELD, DOUBLE_POINTS, or THE_PIT — ALL MUST be activated BEFORE opening a question).
 * DOUBLE_POINTS and THE_PIT can only be armed by the current turn team right before picking their tile,
 * and are mutually exclusive before the same question for game balance.
 */
export function activatePreQuestionLifeline(
  state: GameBoardState,
  teamId: string,
  lifelineId: LifelineId,
  targetTeamId?: string
): GameBoardState {
  if (state.phase !== "BOARD") {
    throw new GameEngineError(
      "INVALID_PHASE",
      "Pre-question lifelines can only be activated on the board before opening a question"
    );
  }
  if (
    lifelineId !== "SHIELD" &&
    lifelineId !== "DOUBLE_POINTS" &&
    lifelineId !== "THE_PIT"
  ) {
    throw new GameEngineError(
      "NOT_PRE_QUESTION",
      "Only Shield, Double Points, and The Pit can be activated before a question opens"
    );
  }

  const teamIdx = state.teams.findIndex((t) => t.id === teamId);
  if (teamIdx === -1) {
    throw new GameEngineError("TEAM_NOT_FOUND", "Team not found");
  }

  const team = state.teams[teamIdx];

  if (lifelineId === "SHIELD") {
    if (team.shieldActive) {
      throw new GameEngineError("SHIELD_ALREADY_ACTIVE", "Shield is already active");
    }
    const slotIdx = team.lifelines.findIndex(
      (l) => l.id === "SHIELD" && !l.used
    );
    if (slotIdx === -1) {
      throw new GameEngineError("LIFELINE_UNAVAILABLE", "Shield lifeline not available");
    }

    const nextTeams = state.teams.map((t, i) => {
      if (i !== teamIdx) return t;
      return {
        ...t,
        shieldActive: true,
        lifelines: t.lifelines.map((l, li) =>
          li === slotIdx ? { ...l, used: true } : l
        ),
      };
    });

    return { ...state, teams: nextTeams };
  }

  // DOUBLE_POINTS & THE_PIT — must be armed by the active turn team before picking a tile, mutually exclusive!
  const currentTurnTeam = getCurrentTurnTeam(state);
  if (team.id !== currentTurnTeam.id) {
    throw new GameEngineError(
      "NOT_YOUR_TURN",
      lifelineId === "THE_PIT"
        ? "The Pit can only be activated by the team whose turn it is before choosing a question"
        : "Double Points can only be activated by the team whose turn it is before choosing a question"
    );
  }

  if (lifelineId === "DOUBLE_POINTS") {
    if (team.doublePointsActive) {
      throw new GameEngineError(
        "DOUBLE_POINTS_ALREADY_ACTIVE",
        "Double Points is already armed for the next question"
      );
    }
    if (team.pitTargetTeamId) {
      throw new GameEngineError(
        "PRE_QUESTION_CONFLICT",
        "Cannot combine Double Points and The Pit before the same question"
      );
    }
    const slotIdx = team.lifelines.findIndex(
      (l) => l.id === "DOUBLE_POINTS" && !l.used
    );
    if (slotIdx === -1) {
      throw new GameEngineError(
        "LIFELINE_UNAVAILABLE",
        "Double Points lifeline not available"
      );
    }

    const nextTeams = state.teams.map((t, i) => {
      if (i !== teamIdx) return t;
      return {
        ...t,
        doublePointsActive: true,
        lifelines: t.lifelines.map((l, li) =>
          li === slotIdx ? { ...l, used: true } : l
        ),
      };
    });

    return {
      ...state,
      teams: nextTeams,
    };
  }

  // THE_PIT pre-question activation
  if (team.pitTargetTeamId) {
    throw new GameEngineError(
      "THE_PIT_ALREADY_ACTIVE",
      "The Pit is already armed for the next question"
    );
  }
  if (team.doublePointsActive) {
    throw new GameEngineError(
      "PRE_QUESTION_CONFLICT",
      "Cannot combine The Pit and Double Points before the same question"
    );
  }
  if (!targetTeamId || targetTeamId === teamId) {
    throw new GameEngineError(
      "TARGET_REQUIRED",
      "The Pit requires selecting an opponent team"
    );
  }
  if (!state.teams.some((t) => t.id === targetTeamId)) {
    throw new GameEngineError("TARGET_NOT_FOUND", "Target opponent team not found");
  }
  const pitSlotIdx = team.lifelines.findIndex(
    (l) => l.id === "THE_PIT" && !l.used
  );
  if (pitSlotIdx === -1) {
    throw new GameEngineError(
      "LIFELINE_UNAVAILABLE",
      "The Pit lifeline not available"
    );
  }

  const nextTeams = state.teams.map((t, i) => {
    if (i !== teamIdx) return t;
    return {
      ...t,
      pitTargetTeamId: targetTeamId,
      lifelines: t.lifelines.map((l, li) =>
        li === pitSlotIdx ? { ...l, used: true } : l
      ),
    };
  });

  return {
    ...state,
    teams: nextTeams,
  };
}

/**
 * Open a tile from the board to begin a question round.
 */
export function selectTile(
  state: GameBoardState,
  tileId: string
): GameBoardState {
  if (state.phase !== "BOARD") {
    throw new GameEngineError("INVALID_PHASE", "Cannot select tile outside BOARD phase");
  }

  const currentTeam = getCurrentTurnTeam(state);
  let targetCategory: BoardCategory | undefined;
  let targetTileIndex = -1;

  for (const cat of state.categories) {
    const idx = cat.tiles.findIndex((t) => t.tileId === tileId);
    if (idx !== -1) {
      targetCategory = cat;
      targetTileIndex = idx;
      break;
    }
  }

  if (!targetCategory || targetTileIndex === -1) {
    throw new GameEngineError("TILE_NOT_FOUND", "Board tile not found");
  }

  const tile = targetCategory.tiles[targetTileIndex];
  if (tile.answered) {
    throw new GameEngineError("TILE_ALREADY_ANSWERED", "This question has already been played");
  }

  if (!canTeamPickCategory(state, currentTeam.id, targetCategory.subCategoryId)) {
    throw new GameEngineError(
      "CATEGORY_NOT_ALLOWED",
      "In OWN_CATEGORIES_ONLY mode, you can only pick from your own team's categories"
    );
  }

  const armedDouble = Boolean(currentTeam.doublePointsActive);
  const armedPitTarget = currentTeam.pitTargetTeamId || null;

  const initialLog: string[] = [];
  if (armedDouble) initialLog.push(`${currentTeam.name}:DOUBLE_POINTS`);
  if (armedPitTarget) initialLog.push(`${currentTeam.name}:THE_PIT->${armedPitTarget}`);

  const activeQuestion: ActiveQuestionState = {
    tileId: tile.tileId,
    subCategoryId: targetCategory.subCategoryId,
    categoryNameAr: targetCategory.nameAr,
    categoryNameEn: targetCategory.nameEn,
    points: tile.points,
    question: tile.question,
    choosingTeamId: currentTeam.id,
    activeAnsweringTeamId: currentTeam.id,
    doublePointsTeamId: armedDouble ? currentTeam.id : null,
    doubleAnswerTeamId: null,
    attemptsRemaining: 1,
    pitActivatorTeamId: armedPitTarget ? currentTeam.id : null,
    pitTargetTeamId: armedPitTarget,
    blockedTeamIds: [],
    stealingTeamId: null,
    choicesRevealed: false,
    hintRevealed: false,
    extraTimeAddedSeconds: 0,
    questionSwapped: false,
    actionLog: initialLog,
  };

  // Consume the pre-armed doublePointsActive / pitTargetTeamId flags now that the question is opened
  const nextTeams =
    armedDouble || armedPitTarget
      ? state.teams.map((t) =>
          t.id === currentTeam.id
            ? { ...t, doublePointsActive: false, pitTargetTeamId: null }
            : t
        )
      : state.teams;

  return {
    ...state,
    phase: "QUESTION_OPEN",
    teams: nextTeams,
    activeQuestion,
    lastRoundSummary: null,
  };
}

/**
 * Activate any of the 9 during-question lifelines while a question is open.
 */
export function activateQuestionLifeline(
  state: GameBoardState,
  teamId: string,
  lifelineId: LifelineId,
  targetTeamId?: string
): GameBoardState {
  if (state.phase !== "QUESTION_OPEN" || !state.activeQuestion) {
    throw new GameEngineError(
      "INVALID_PHASE",
      "Lifelines can only be used while a question is open"
    );
  }

  if (lifelineId === "SHIELD") {
    throw new GameEngineError(
      "SHIELD_BEFORE_ONLY",
      "Shield must be activated BEFORE opening the question"
    );
  }

  if (lifelineId === "DOUBLE_POINTS") {
    throw new GameEngineError(
      "DOUBLE_POINTS_BEFORE_ONLY",
      "Double Points must be activated BEFORE choosing the question"
    );
  }

  if (lifelineId === "THE_PIT") {
    throw new GameEngineError(
      "THE_PIT_BEFORE_ONLY",
      "The Pit must be activated BEFORE choosing the question"
    );
  }

  const def = LIFELINES[lifelineId];
  if (def.requiresTimer && !state.settings.timerEnabled) {
    throw new GameEngineError(
      "TIMER_DISABLED",
      "Extra Time / Call a Friend is only available when the timer is enabled"
    );
  }

  const teamIdx = state.teams.findIndex((t) => t.id === teamId);
  if (teamIdx === -1) {
    throw new GameEngineError("TEAM_NOT_FOUND", "Team not found");
  }
  const team = state.teams[teamIdx];

  const slotIdx = team.lifelines.findIndex(
    (l) => l.id === lifelineId && !l.used
  );
  if (slotIdx === -1) {
    throw new GameEngineError(
      "LIFELINE_UNAVAILABLE",
      `Lifeline ${lifelineId} is not available for ${team.name}`
    );
  }

  const aq = { ...state.activeQuestion, actionLog: [...state.activeQuestion.actionLog] };
  let nextCategories = state.categories;

  if (aq.blockedTeamIds.includes(teamId)) {
    throw new GameEngineError("TEAM_BLOCKED", "Blocked teams cannot use lifelines this round");
  }

  switch (lifelineId) {
    case "DOUBLE_ANSWER": {
      if (teamId !== aq.activeAnsweringTeamId) {
        throw new GameEngineError(
          "NOT_ACTIVE_TEAM",
          "Double Answer can only be used by the active answering team"
        );
      }
      if (aq.doubleAnswerTeamId) {
        throw new GameEngineError(
          "LIFELINE_ALREADY_ACTIVE",
          "Double Answer is already active on this question"
        );
      }
      aq.doubleAnswerTeamId = teamId;
      aq.attemptsRemaining = 2;
      aq.actionLog.push(`${team.name}:DOUBLE_ANSWER`);
      break;
    }

    case "MULTIPLE_CHOICE": {
      if (aq.choicesRevealed) {
        throw new GameEngineError(
          "ALREADY_REVEALED",
          "Multiple choice options are already visible"
        );
      }
      if (aq.question.choices.length < 2) {
        throw new GameEngineError(
          "NO_CHOICES",
          "This question does not have multiple-choice options"
        );
      }
      aq.choicesRevealed = true;
      aq.actionLog.push(`${team.name}:MULTIPLE_CHOICE`);
      break;
    }

    case "HINT": {
      if (aq.hintRevealed) {
        throw new GameEngineError(
          "ALREADY_REVEALED",
          "Hint is already revealed for this question"
        );
      }
      if (!aq.question.hint) {
        throw new GameEngineError("NO_HINT", "This question does not have a hint");
      }
      aq.hintRevealed = true;
      aq.actionLog.push(`${team.name}:HINT`);
      break;
    }

    case "EXTRA_TIME": {
      if (teamId !== aq.activeAnsweringTeamId) {
        throw new GameEngineError(
          "NOT_ACTIVE_TEAM",
          "Extra Time can only be used by the active answering team"
        );
      }
      aq.extraTimeAddedSeconds += EXTRA_TIME_BONUS_SECONDS;
      aq.actionLog.push(`${team.name}:EXTRA_TIME:+${EXTRA_TIME_BONUS_SECONDS}s`);
      break;
    }

    case "BLOCK_OPPONENT": {
      if (!targetTeamId || targetTeamId === teamId) {
        throw new GameEngineError(
          "TARGET_REQUIRED",
          "Block Opponent requires selecting an opponent team"
        );
      }
      if (!state.teams.some((t) => t.id === targetTeamId)) {
        throw new GameEngineError("TARGET_NOT_FOUND", "Target opponent team not found");
      }
      if (!aq.blockedTeamIds.includes(targetTeamId)) {
        aq.blockedTeamIds = [...aq.blockedTeamIds, targetTeamId];
      }
      aq.actionLog.push(`${team.name}:BLOCK_OPPONENT->${targetTeamId}`);
      break;
    }

    case "STEAL": {
      if (aq.stealingTeamId) {
        throw new GameEngineError(
          "LIFELINE_ALREADY_ACTIVE",
          "This question has already been stolen"
        );
      }
      if (teamId === aq.choosingTeamId) {
        throw new GameEngineError(
          "CANNOT_STEAL_OWN",
          "Only an opponent team can steal the question"
        );
      }
      aq.stealingTeamId = teamId;
      aq.activeAnsweringTeamId = teamId;
      aq.actionLog.push(`${team.name}:STEAL`);
      break;
    }

    case "SWAP_QUESTION": {
      if (teamId !== aq.activeAnsweringTeamId) {
        throw new GameEngineError(
          "NOT_ACTIVE_TEAM",
          "Swap Question can only be used by the active answering team"
        );
      }
      const catIdx = state.categories.findIndex(
        (c) => c.subCategoryId === aq.subCategoryId
      );
      if (catIdx === -1) {
        throw new GameEngineError("CATEGORY_NOT_FOUND", "Category not found");
      }
      const cat = state.categories[catIdx];
      if (cat.backupQuestions.length === 0) {
        throw new GameEngineError(
          "NO_BACKUP_QUESTIONS",
          "No backup questions remaining in this category"
        );
      }

      // Prefer matching tier backup, otherwise take first available backup
      let backupIdx = cat.backupQuestions.findIndex(
        (q) => q.pointsTier === aq.points
      );
      if (backupIdx === -1) backupIdx = 0;

      const replacement = cat.backupQuestions[backupIdx];
      const remainingBackups = cat.backupQuestions.filter((_, i) => i !== backupIdx);

      nextCategories = state.categories.map((c, ci) => {
        if (ci !== catIdx) return c;
        return {
          ...c,
          backupQuestions: remainingBackups,
          tiles: c.tiles.map((t) =>
            t.tileId === aq.tileId ? { ...t, question: replacement } : t
          ),
        };
      });

      aq.question = replacement;
      aq.questionSwapped = true;
      aq.choicesRevealed = false;
      aq.hintRevealed = false;
      aq.actionLog.push(`${team.name}:SWAP_QUESTION`);
      break;
    }
  }

  const nextTeams = state.teams.map((t, i) => {
    if (i !== teamIdx) return t;
    return {
      ...t,
      lifelines: t.lifelines.map((l, li) =>
        li === slotIdx ? { ...l, used: true } : l
      ),
    };
  });

  return {
    ...state,
    teams: nextTeams,
    categories: nextCategories,
    activeQuestion: aq,
  };
}

export function revealAnswer(state: GameBoardState): GameBoardState {
  if (state.phase !== "QUESTION_OPEN" || !state.activeQuestion) {
    throw new GameEngineError("INVALID_PHASE", "No open question to reveal");
  }
  return { ...state, phase: "ANSWER_REVEAL" };
}

export function backToQuestion(state: GameBoardState): GameBoardState {
  if (state.phase !== "ANSWER_REVEAL" || !state.activeQuestion) {
    throw new GameEngineError("INVALID_PHASE", "Cannot return to question from current phase");
  }
  return { ...state, phase: "QUESTION_OPEN" };
}

export function openAwardSelect(state: GameBoardState): GameBoardState {
  if (state.phase !== "ANSWER_REVEAL" || !state.activeQuestion) {
    throw new GameEngineError("INVALID_PHASE", "Must reveal answer before awarding points");
  }
  return { ...state, phase: "AWARD_SELECT" };
}

export function backToAnswer(state: GameBoardState): GameBoardState {
  if (state.phase !== "AWARD_SELECT" || !state.activeQuestion) {
    throw new GameEngineError("INVALID_PHASE", "Cannot return to answer from current phase");
  }
  return { ...state, phase: "ANSWER_REVEAL" };
}

/**
 * Award points for the active question (or null for "Nobody") and resolve
 * The Pit, Double Points, Shield, Wrong-Answer Penalty, and Negative Score rules.
 */
export function awardQuestion(
  state: GameBoardState,
  winnerTeamId: string | null
): GameBoardState {
  if (
    (state.phase !== "AWARD_SELECT" && state.phase !== "ANSWER_REVEAL") ||
    !state.activeQuestion
  ) {
    throw new GameEngineError("INVALID_PHASE", "No active question to award");
  }

  const aq = state.activeQuestion;
  if (winnerTeamId && aq.blockedTeamIds.includes(winnerTeamId)) {
    throw new GameEngineError(
      "TEAM_BLOCKED",
      "Cannot award points to a team blocked this round"
    );
  }
  if (winnerTeamId && !state.teams.some((t) => t.id === winnerTeamId)) {
    throw new GameEngineError("TEAM_NOT_FOUND", "Winner team not found");
  }

  const basePoints = aq.points;
  const allowNeg = state.settings.allowNegativeScore;
  const deltas: Record<string, number> = {};
  const shieldTriggered = new Set<string>();

  for (const t of state.teams) deltas[t.id] = 0;

  const getTeam = (id: string) => state.teams.find((t) => t.id === id)!;

  // 1. Winner gains points (2x if that winner activated DOUBLE_POINTS)
  if (winnerTeamId) {
    const multiplier = aq.doublePointsTeamId === winnerTeamId ? 2 : 1;
    deltas[winnerTeamId] += basePoints * multiplier;
  }

  // 2. Resolve THE PIT if active
  if (aq.pitActivatorTeamId && aq.pitTargetTeamId) {
    const activator = getTeam(aq.pitActivatorTeamId);
    const target = getTeam(aq.pitTargetTeamId);

    if (winnerTeamId === activator.id) {
      // Activator succeeded -> deduct from target unless target has Shield!
      if (target.shieldActive) {
        shieldTriggered.add(target.id);
      } else {
        deltas[target.id] -= basePoints;
      }
    } else {
      // Activator failed -> activator loses points unless activator has Shield!
      if (activator.shieldActive) {
        shieldTriggered.add(activator.id);
      } else {
        deltas[activator.id] -= basePoints;
      }
    }
  } else if (
    state.settings.wrongAnswerPenaltyEnabled &&
    winnerTeamId !== aq.activeAnsweringTeamId
  ) {
    // 3. Normal wrong-answer penalty on active answering team (if enabled in settings)
    const activeTeam = getTeam(aq.activeAnsweringTeamId);
    if (activeTeam.shieldActive) {
      shieldTriggered.add(activeTeam.id);
    } else {
      const penalty = Math.round(
        (basePoints * state.settings.wrongAnswerPenaltyPercent) / 100
      );
      deltas[activeTeam.id] -= penalty;
    }
  }

  // Apply score deltas and consume shields/double flags for the round
  const nextTeams = state.teams.map((t) => {
    const delta = deltas[t.id] || 0;
    const nextScore = applyScoreDelta(t.score, delta, allowNeg);
    // Any shield activated before this question expires after this question resolves
    return {
      ...t,
      score: nextScore,
      shieldActive: false,
      doublePointsActive: false,
      pitTargetTeamId: null,
    };
  });

  // Mark tile as answered
  const nextCategories = state.categories.map((cat) => {
    if (cat.subCategoryId !== aq.subCategoryId) return cat;
    return {
      ...cat,
      tiles: cat.tiles.map((tile) =>
        tile.tileId === aq.tileId
          ? { ...tile, answered: true, answeredByTeamId: winnerTeamId }
          : tile
      ),
    };
  });

  // Determine next team with available tiles (prevents permanent deadlock in OWN_CATEGORIES_ONLY mode!)
  const hasPlayableTileForTeam = (team: EngineTeam) =>
    nextCategories.some(
      (cat) =>
        (state.settings.categoryPickRule === "ANY_CATEGORY" ||
          team.selectedCategoryIds.includes(cat.subCategoryId)) &&
        cat.tiles.some((tile) => !tile.answered)
    );

  let nextTurnIdx = (state.currentTurnTeamIndex + 1) % nextTeams.length;
  let foundPlayableTurn = false;
  for (let offset = 1; offset <= nextTeams.length; offset++) {
    const candidateIdx = (state.currentTurnTeamIndex + offset) % nextTeams.length;
    if (hasPlayableTileForTeam(nextTeams[candidateIdx])) {
      nextTurnIdx = candidateIdx;
      foundPlayableTurn = true;
      break;
    }
  }

  const isGameOver = !foundPlayableTurn;

  return {
    ...state,
    phase: isGameOver ? "GAME_OVER" : "BOARD",
    teams: nextTeams,
    categories: nextCategories,
    currentTurnTeamIndex: nextTurnIdx,
    activeQuestion: null,
    totalQuestionsAnswered: state.totalQuestionsAnswered + 1,
    lastRoundSummary: {
      tileId: aq.tileId,
      winnerTeamId,
      scoreDeltas: deltas,
      shieldTriggeredTeamIds: Array.from(shieldTriggered),
    },
  };
}

/**
 * Manual score +/- override button on team score cards (matching mockups).
 */
export function adjustScoreManual(
  state: GameBoardState,
  teamId: string,
  delta: number
): GameBoardState {
  const exists = state.teams.some((t) => t.id === teamId);
  if (!exists) {
    throw new GameEngineError("TEAM_NOT_FOUND", "Team not found");
  }

  return {
    ...state,
    teams: state.teams.map((t) =>
      t.id === teamId
        ? {
            ...t,
            score: applyScoreDelta(t.score, delta, state.settings.allowNegativeScore),
          }
        : t
    ),
  };
}

export function endGameEarly(state: GameBoardState): GameBoardState {
  return {
    ...state,
    phase: "GAME_OVER",
    activeQuestion: null,
  };
}

export function getRankings(state: GameBoardState): TeamRanking[] {
  const sorted = [...state.teams].sort((a, b) => b.score - a.score);
  let currentRank = 1;
  return sorted.map((team, idx) => {
    if (idx > 0 && team.score < sorted[idx - 1].score) {
      currentRank = idx + 1;
    }
    return {
      teamId: team.id,
      name: team.name,
      color: team.color,
      score: team.score,
      rank: currentRank,
    };
  });
}
