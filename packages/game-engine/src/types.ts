import type { GameSettings, LifelineId } from "@mindloop/shared";

export type GamePhase =
  | "BOARD"
  | "QUESTION_OPEN"
  | "ANSWER_REVEAL"
  | "AWARD_SELECT"
  | "GAME_OVER";

export interface EngineQuestion {
  id: string;
  pointsTier: number;
  questionText: string;
  questionMediaType: "NONE" | "IMAGE" | "AUDIO" | "VIDEO";
  questionMediaUrl: string | null;
  answerText: string;
  answerExplanation: string | null;
  answerMediaType: "NONE" | "IMAGE" | "AUDIO" | "VIDEO";
  answerMediaUrl: string | null;
  choices: string[];
  correctChoiceIndex: number | null;
  acceptedAnswers: string[];
  hint: string | null;
  sourceUrl: string | null;
}

export interface BoardTile {
  tileId: string;
  subCategoryId: string;
  side: "LEFT" | "RIGHT";
  points: number;
  question: EngineQuestion;
  answered: boolean;
  answeredByTeamId: string | null;
}

export interface BoardCategory {
  subCategoryId: string;
  nameAr: string;
  nameEn: string;
  imageUrl: string | null;
  isCommunity: boolean;
  verificationStatus: string;
  ownerTeamId: string;
  tiles: BoardTile[];
  backupQuestions: EngineQuestion[];
}

export interface TeamLifelineSlot {
  id: LifelineId;
  used: boolean;
}

export interface EngineTeam {
  id: string;
  name: string;
  color: string;
  players: string[];
  score: number;
  selectedCategoryIds: string[];
  lifelines: TeamLifelineSlot[];
  shieldActive: boolean;
  doublePointsActive?: boolean;
  pitTargetTeamId?: string | null;
}

export interface ActiveQuestionState {
  tileId: string;
  subCategoryId: string;
  categoryNameAr: string;
  categoryNameEn: string;
  points: number;
  question: EngineQuestion;
  choosingTeamId: string;
  activeAnsweringTeamId: string;
  doublePointsTeamId: string | null;
  doubleAnswerTeamId: string | null;
  attemptsRemaining: number;
  pitActivatorTeamId: string | null;
  pitTargetTeamId: string | null;
  blockedTeamIds: string[];
  stealingTeamId: string | null;
  choicesRevealed: boolean;
  hintRevealed: boolean;
  extraTimeAddedSeconds: number;
  questionSwapped: boolean;
  actionLog: string[];
}

export interface RoundSummary {
  tileId: string;
  winnerTeamId: string | null;
  scoreDeltas: Record<string, number>;
  shieldTriggeredTeamIds: string[];
}

export interface GameBoardState {
  phase: GamePhase;
  settings: GameSettings;
  teams: EngineTeam[];
  categories: BoardCategory[];
  currentTurnTeamIndex: number;
  activeQuestion: ActiveQuestionState | null;
  lastRoundSummary: RoundSummary | null;
  totalQuestionsAnswered: number;
}

export interface TeamRanking {
  teamId: string;
  name: string;
  color: string;
  score: number;
  rank: number;
}
