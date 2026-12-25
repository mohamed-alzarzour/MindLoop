import { z } from "zod";
import { ALL_LIFELINE_IDS } from "./lifelines.js";

export const languageSchema = z.enum(["AR", "EN"]);

export const themeKeySchema = z.enum([
  "ember-midnight",
  "royal-oasis",
  "arcade-pulse",
  "studio-crimson",
  "cobalt-crown",
]);

export const colorModeSchema = z.enum(["dark", "light"]);

export const userRoleSchema = z.enum(["PLAYER", "ADMIN", "SUPER_ADMIN"]);

export const safeImageRefSchema = z
  .string()
  .trim()
  .max(500)
  .refine((v) => {
    if (v.startsWith("//")) return false;
    if (/^\/(images|uploads)\/[A-Za-z0-9._/-]+$/i.test(v)) return true;
    try {
      const u = new URL(v);
      return u.protocol === "http:" || u.protocol === "https:";
    } catch {
      return false;
    }
  }, "Must be a valid http(s) URL or built-in /images or /uploads path");

export const safeHttpUrlSchema = z
  .string()
  .trim()
  .max(500)
  .refine((v) => {
    if (!v) return true;
    try {
      const u = new URL(v);
      return u.protocol === "http:" || u.protocol === "https:";
    } catch {
      return false;
    }
  }, "Must be a valid http(s) URL");

export const safeBirthDateSchema = z
  .string()
  .trim()
  .max(32)
  .refine((v) => {
    if (!v) return true;
    const d = new Date(v);
    if (Number.isNaN(d.getTime())) return false;
    const y = d.getUTCFullYear();
    return y >= 1915 && y <= new Date().getUTCFullYear();
  }, "Invalid birth date");

export const registerSchema = z.object({
  firstName: z.string().trim().min(2).max(50),
  lastName: z.string().trim().min(2).max(50),
  email: z.string().trim().email().toLowerCase(),
  password: z.string().min(8).max(128),
  phoneCountryCode: z.string().trim().max(10).optional().default("+965"),
  phoneNumber: z.string().trim().max(25).optional(),
  birthDate: safeBirthDateSchema.optional(),
  preferredLang: languageSchema.optional().default("AR"),
});

export const loginSchema = z.object({
  email: z.string().trim().email().toLowerCase(),
  password: z.string().min(1),
});

export const updateProfileSchema = z.object({
  firstName: z.string().trim().min(2).max(50).optional(),
  lastName: z.string().trim().min(2).max(50).optional(),
  phoneCountryCode: z.string().trim().max(10).optional(),
  phoneNumber: z.string().trim().max(25).nullable().optional(),
  birthDate: safeBirthDateSchema.nullable().optional(),
  avatarUrl: safeImageRefSchema.nullable().optional(),
  preferredLang: languageSchema.optional(),
  preferredTheme: themeKeySchema.optional(),
  preferredMode: colorModeSchema.optional(),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(8).max(128),
});

// STRICT: Only SUPER_ADMIN creates ADMIN accounts (no SUPPORT role)
export const createStaffSchema = z.object({
  firstName: z.string().trim().min(2).max(50),
  lastName: z.string().trim().min(2).max(50),
  email: z.string().trim().email().toLowerCase(),
  password: z.string().min(8).max(128),
  role: z.literal("ADMIN").default("ADMIN"),
});

export const adminUpdateUserSchema = z.object({
  firstName: z.string().trim().min(2).max(50).optional(),
  lastName: z.string().trim().min(2).max(50).optional(),
  phoneCountryCode: z.string().trim().max(10).nullable().optional(),
  phoneNumber: z.string().trim().max(25).nullable().optional(),
  emailVerified: z.boolean().optional(),
  phoneVerified: z.boolean().optional(),
  isActive: z.boolean().optional(),
  role: z.enum(["PLAYER", "ADMIN"]).optional(),
});

export const transferCreditsSchema = z.object({
  targetUserId: z.string().uuid(),
  delta: z
    .number()
    .int()
    .min(-500)
    .max(500)
    .refine((n) => n !== 0, "Delta cannot be zero"),
  reason: z.string().trim().min(3).max(300),
});

export const communityQuestionInputSchema = z.object({
  pointsTier: z.union([
    z.literal(100),
    z.literal(200),
    z.literal(400),
    z.literal(600),
    z.literal(800),
  ]),
  questionText: z.string().trim().min(5).max(500),
  answerText: z.string().trim().min(1).max(300),
  answerExplanation: z.string().trim().max(500).optional(),
  choices: z.array(z.string().trim().min(1).max(200)).length(4).optional(),
  correctChoiceIndex: z.number().int().min(0).max(3).optional(),
  hint: z.string().trim().max(250).optional(),
  sourceUrl: safeHttpUrlSchema.optional().or(z.literal("")),
});

// Community categories: NO user cover image upload/picker & ALWAYS PENDING_VERIFICATION for Admin review!
export const createCommunityCategorySchema = z.object({
  mainCategoryId: z.string().uuid(),
  nameAr: z.string().trim().min(2).max(80),
  nameEn: z.string().trim().min(2).max(80).optional(),
  descriptionAr: z.string().trim().max(300).optional(),
  descriptionEn: z.string().trim().max(300).optional(),
  language: languageSchema.default("AR"),
  questions: z.array(communityQuestionInputSchema).min(12).max(40),
});

// Regular users can also propose 1-12 new questions to ANY existing verified category (Admin reviews before publishing!)
export const submitCommunityQuestionsSchema = z.object({
  subCategoryId: z.string().uuid(),
  language: languageSchema.default("AR"),
  questions: z.array(communityQuestionInputSchema).min(1).max(12),
});

export const aiGenerateQuestionsSchema = z.object({
  subCategoryId: z.string().uuid(),
  language: languageSchema.default("AR"),
  pointsTier: z.union([
    z.literal(100),
    z.literal(200),
    z.literal(400),
    z.literal(600),
    z.literal(800),
  ]),
  count: z.number().int().min(1).max(12).default(4),
  topicFocus: z.string().trim().max(200).optional(),
  useWebSearch: z.boolean().default(true),
});

export const createQuestionReportSchema = z.object({
  questionId: z.string().uuid(),
  gameSessionId: z.string().uuid().optional(),
  reason: z.string().trim().min(3).max(200),
  details: z.string().trim().max(600).optional(),
  suggestedAnswer: z.string().trim().max(300).optional(),
});

export const resolveReportSchema = z.object({
  decision: z.enum(["RESOLVED", "DISMISSED"]),
  resolutionNote: z.string().trim().min(2).max(500),
  updatedAnswerText: z.string().trim().min(1).max(300).optional(),
  updatedQuestionText: z.string().trim().min(5).max(500).optional(),
  issueRefund: z.boolean().default(false),
  refundCredits: z.number().int().min(1).max(5).default(1),
});

export const lifelineIdSchema = z.enum(ALL_LIFELINE_IDS as [string, ...string[]]);

export const gameSettingsSchema = z.object({
  mode: z.enum(["SHARED_SCREEN", "ONLINE", "TV_CONTROLLER"]).default("SHARED_SCREEN"),
  gradingMode: z.enum(["HOST_MODERATED", "AUTO_JUDGED"]).default("HOST_MODERATED"),
  language: languageSchema.default("AR"),
  categoriesPerTeam: z.number().int().min(1).max(6).default(3),
  categoryPickRule: z.enum(["ANY_CATEGORY", "OWN_CATEGORIES_ONLY"]).default("ANY_CATEGORY"),
  pointTiers: z
    .array(z.number().int().positive())
    .min(2)
    .max(6)
    .transform((arr) => Array.from(new Set(arr)).sort((a, b) => a - b))
    .refine((arr) => arr.length >= 2, "At least 2 distinct point tiers required")
    .default([100, 200, 400, 600, 800]),
  questionsPerTierPerCategory: z.number().int().min(1).max(2).default(2),
  backupQuestionsPerCategory: z.number().int().min(0).max(4).default(2),
  timerEnabled: z.boolean().default(true),
  timerSeconds: z.number().int().min(10).max(180).default(45),
  wrongAnswerPenaltyEnabled: z.boolean().default(false),
  wrongAnswerPenaltyPercent: z.number().int().min(25).max(100).default(100),
  allowNegativeScore: z.boolean().default(false),
  lifelinesPerTeam: z.number().int().min(0).max(6).default(3),
  enabledLifelines: z
    .array(lifelineIdSchema)
    .transform((arr) => Array.from(new Set(arr)))
    .default([
      "DOUBLE_ANSWER",
      "THE_PIT",
      "MULTIPLE_CHOICE",
      "SWAP_QUESTION",
      "DOUBLE_POINTS",
      "BLOCK_OPPONENT",
      "EXTRA_TIME",
      "HINT",
      "SHIELD",
      "STEAL",
    ]),
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;
export type CreateStaffInput = z.infer<typeof createStaffSchema>;
export type AdminUpdateUserInput = z.infer<typeof adminUpdateUserSchema>;
export type TransferCreditsInput = z.infer<typeof transferCreditsSchema>;
export type GameSettings = z.infer<typeof gameSettingsSchema>;

export interface AuthUserDTO {
  id: string;
  email: string;
  emailVerified: boolean;
  firstName: string;
  lastName: string;
  phoneCountryCode: string | null;
  phoneNumber: string | null;
  phoneVerified: boolean;
  birthDate: string | null;
  avatarUrl: string | null;
  role: "PLAYER" | "ADMIN" | "SUPER_ADMIN";
  preferredLang: "AR" | "EN";
  preferredTheme:
    | "ember-midnight"
    | "royal-oasis"
    | "arcade-pulse"
    | "studio-crimson"
    | "cobalt-crown";
  preferredMode: "dark" | "light";
  gameCredits: number;
  lastLoginAt: string | null;
  createdAt: string;
}
