export type LifelineId =
  | "DOUBLE_ANSWER"
  | "THE_PIT"
  | "MULTIPLE_CHOICE"
  | "SWAP_QUESTION"
  | "DOUBLE_POINTS"
  | "BLOCK_OPPONENT"
  | "EXTRA_TIME"
  | "HINT"
  | "SHIELD"
  | "STEAL";

export type LifelineTiming = "BEFORE_QUESTION" | "DURING_QUESTION" | "BOTH";

export interface LifelineDefinition {
  id: LifelineId;
  nameAr: string;
  nameEn: string;
  descriptionAr: string;
  descriptionEn: string;
  timing: LifelineTiming;
  requiresTimer: boolean;
  requiresTargetTeam: boolean;
  icon: string;
}

export const LIFELINES: Record<LifelineId, LifelineDefinition> = {
  DOUBLE_ANSWER: {
    id: "DOUBLE_ANSWER",
    nameAr: "جاوب جوابين",
    nameEn: "Double Answer",
    descriptionAr: "يمنح الفريق محاولتين للإجابة على نفس السؤال.",
    descriptionEn: "Gives your team two answer attempts on the current question.",
    timing: "DURING_QUESTION",
    requiresTimer: false,
    requiresTargetTeam: false,
    icon: "CopyPlus",
  },
  THE_PIT: {
    id: "THE_PIT",
    nameAr: "الحفرة (قبل السؤال)",
    nameEn: "The Pit (Pre-Pick)",
    descriptionAr:
      "تُفعَّل قبل اختيار السؤال (ضربة حظ!): اختر خصماً — إذا جاوبت صح تأخذ النقاط وتخصمها منه، وإذا أخطأت تُخصم منك. لا تُدمج مع دبل النقاط.",
    descriptionEn:
      "Must be activated before choosing a question: target an opponent — answer right to gain & deduct from them; miss and you lose points. Cannot stack with Double Points.",
    timing: "BEFORE_QUESTION",
    requiresTimer: false,
    requiresTargetTeam: true,
    icon: "Flame",
  },
  MULTIPLE_CHOICE: {
    id: "MULTIPLE_CHOICE",
    nameAr: "خيارات",
    nameEn: "4 Choices",
    descriptionAr: "يكشف 4 اختيارات للسؤال الحالي لتسهيل الإجابة.",
    descriptionEn: "Reveals 4 multiple-choice options for the current question.",
    timing: "DURING_QUESTION",
    requiresTimer: false,
    requiresTargetTeam: false,
    icon: "ListChecks",
  },
  SWAP_QUESTION: {
    id: "SWAP_QUESTION",
    nameAr: "تبديل السؤال",
    nameEn: "Swap Question",
    descriptionAr: "يستبدل السؤال الحالي بسؤال احتياطي من نفس الفئة ونفس النقاط.",
    descriptionEn: "Replaces the current question with a backup from the same category & tier.",
    timing: "DURING_QUESTION",
    requiresTimer: false,
    requiresTargetTeam: false,
    icon: "RefreshCw",
  },
  DOUBLE_POINTS: {
    id: "DOUBLE_POINTS",
    nameAr: "دبل النقاط (قبل السؤال)",
    nameEn: "Double Points (2x — Pre-Pick)",
    descriptionAr:
      "يُفعَّل قبل اختيار السؤال (ضربة حظ!): تضاعف النقاط عند الإجابة الصحيحة، وعند الخطأ يُخصم العادي فقط بدون تدبيل. لا تُدمج مع الحفرة.",
    descriptionEn:
      "Must be activated before choosing a question (high-stakes luck!): 2x points if correct; wrong-answer penalty stays normal. Cannot stack with The Pit.",
    timing: "BEFORE_QUESTION",
    requiresTimer: false,
    requiresTargetTeam: false,
    icon: "Zap",
  },
  BLOCK_OPPONENT: {
    id: "BLOCK_OPPONENT",
    nameAr: "تجميد خصم",
    nameEn: "Block Opponent",
    descriptionAr: "يمنع فريقاً محدداً من الإجابة أو خطف هذا السؤال.",
    descriptionEn: "Blocks a chosen opponent team from answering or stealing this question.",
    timing: "DURING_QUESTION",
    requiresTimer: false,
    requiresTargetTeam: true,
    icon: "Snowflake",
  },
  EXTRA_TIME: {
    id: "EXTRA_TIME",
    nameAr: "اتصال بصديق / وقت إضافي",
    nameEn: "Call a Friend / +Time",
    descriptionAr: "يضيف 45 ثانية إضافية للمؤقت (متاح عند تفعيل الوقت).",
    descriptionEn: "Adds 45 extra seconds to the timer (available when timer is enabled).",
    timing: "DURING_QUESTION",
    requiresTimer: true,
    requiresTargetTeam: false,
    icon: "PhoneCall",
  },
  HINT: {
    id: "HINT",
    nameAr: "تلميح",
    nameEn: "Hint",
    descriptionAr: "يعرض تلميحاً مساعداً للسؤال بدون كشف الإجابة.",
    descriptionEn: "Reveals a helpful clue for the current question.",
    timing: "DURING_QUESTION",
    requiresTimer: false,
    requiresTargetTeam: false,
    icon: "Lightbulb",
  },
  SHIELD: {
    id: "SHIELD",
    nameAr: "درع الحماية",
    nameEn: "Shield",
    descriptionAr: "يُفعَّل قبل فتح السؤال لحماية الفريق من خصم النقاط أو هجوم الحفرة.",
    descriptionEn: "Activated before opening a question to block penalties or The Pit.",
    timing: "BEFORE_QUESTION",
    requiresTimer: false,
    requiresTargetTeam: false,
    icon: "ShieldCheck",
  },
  STEAL: {
    id: "STEAL",
    nameAr: "سرقة السؤال",
    nameEn: "Steal Question",
    descriptionAr: "يمنح فريقك أولوية الإجابة على سؤال اختاره فريق خصم.",
    descriptionEn: "Steals first-answer priority on an opponent's chosen question.",
    timing: "DURING_QUESTION",
    requiresTimer: false,
    requiresTargetTeam: false,
    icon: "HandMetal",
  },
};

export const LIFELINE_LIST: LifelineDefinition[] = Object.values(LIFELINES);
export const ALL_LIFELINE_IDS: LifelineId[] = Object.keys(LIFELINES) as LifelineId[];
