export type ThemeKey =
  | "ember-midnight"
  | "royal-oasis"
  | "arcade-pulse"
  | "studio-crimson"
  | "cobalt-crown";

export type ColorModeKey = "dark" | "light";

export type PrismaThemeEnum =
  | "EMBER_MIDNIGHT"
  | "ROYAL_OASIS"
  | "ARCADE_PULSE"
  | "STUDIO_CRIMSON"
  | "COBALT_CROWN";

export type PrismaColorModeEnum = "DARK" | "LIGHT";

export interface ThemePaletteTokens {
  bg: string;
  bgElevated: string;
  surface: string;
  surfaceHover: string;
  border: string;
  primary: string;
  primaryHover: string;
  primaryForeground: string;
  accent: string;
  accentForeground: string;
  pop: string;
  text: string;
  textMuted: string;
  success: string;
  danger: string;
  logoGradientStart: string;
  logoGradientMid: string;
  logoGradientEnd: string;
  logoSpark: string;
  logoWordmark: string;
}

export interface ThemeDefinition {
  id: ThemeKey;
  prismaEnum: PrismaThemeEnum;
  nameAr: string;
  nameEn: string;
  taglineAr: string;
  taglineEn: string;
  swatches: [string, string, string, string, string];
  dark: ThemePaletteTokens;
  light: ThemePaletteTokens;
}

export const THEMES: Record<ThemeKey, ThemeDefinition> = {
  "ember-midnight": {
    id: "ember-midnight",
    prismaEnum: "EMBER_MIDNIGHT",
    nameAr: "جمر الليل",
    nameEn: "Ember Midnight",
    taglineAr: "كحلي ليلي عميق مع برتقالي متوهج وذهبي دافئ",
    taglineEn: "Deep midnight navy with glowing burnt orange and warm gold",
    swatches: ["#0E111D", "#181C2E", "#F97316", "#FBBF24", "#FAF7F2"],
    dark: {
      bg: "#0E111D",
      bgElevated: "#141829",
      surface: "#181C2E",
      surfaceHover: "#222741",
      border: "#2A304D",
      primary: "#F97316",
      primaryHover: "#EA580C",
      primaryForeground: "#FFFFFF",
      accent: "#FBBF24",
      accentForeground: "#14182B",
      pop: "#FB923C",
      text: "#F8FAFC",
      textMuted: "#94A3B8",
      success: "#10B981",
      danger: "#EF4444",
      logoGradientStart: "#F97316",
      logoGradientMid: "#FB923C",
      logoGradientEnd: "#FBBF24",
      logoSpark: "#FEF08A",
      logoWordmark: "#F8FAFC",
    },
    light: {
      bg: "#FAF7F2",
      bgElevated: "#F3EDE2",
      surface: "#FFFFFF",
      surfaceHover: "#F8F3EB",
      border: "#E7DFD3",
      primary: "#EA580C",
      primaryHover: "#C2410C",
      primaryForeground: "#FFFFFF",
      accent: "#D97706",
      accentForeground: "#FFFFFF",
      pop: "#F97316",
      text: "#14182B",
      textMuted: "#5B6478",
      success: "#059669",
      danger: "#DC2626",
      logoGradientStart: "#14182B",
      logoGradientMid: "#EA580C",
      logoGradientEnd: "#F59E0B",
      logoSpark: "#EA580C",
      logoWordmark: "#14182B",
    },
  },
  "royal-oasis": {
    id: "royal-oasis",
    prismaEnum: "ROYAL_OASIS",
    nameAr: "ليالي الواحة",
    nameEn: "Royal Oasis",
    taglineAr: "زمردي وتيل فاخر مع لمسات الذهب الصحراوي",
    taglineEn: "Modern emerald teal paired with warm desert gold",
    swatches: ["#091518", "#0F766E", "#10B981", "#EAB308", "#F7F8F5"],
    dark: {
      bg: "#091518",
      bgElevated: "#0D1E23",
      surface: "#112429",
      surfaceHover: "#18333A",
      border: "#1F3F47",
      primary: "#10B981",
      primaryHover: "#059669",
      primaryForeground: "#042018",
      accent: "#EAB308",
      accentForeground: "#1A1503",
      pop: "#34D399",
      text: "#F0FDF4",
      textMuted: "#8BB3AD",
      success: "#10B981",
      danger: "#F43F5E",
      logoGradientStart: "#10B981",
      logoGradientMid: "#34D399",
      logoGradientEnd: "#EAB308",
      logoSpark: "#FEF08A",
      logoWordmark: "#F0FDF4",
    },
    light: {
      bg: "#F7F8F5",
      bgElevated: "#EEF2EC",
      surface: "#FFFFFF",
      surfaceHover: "#F2F6F3",
      border: "#DCE5DF",
      primary: "#0F766E",
      primaryHover: "#115E59",
      primaryForeground: "#FFFFFF",
      accent: "#CA8A04",
      accentForeground: "#FFFFFF",
      pop: "#10B981",
      text: "#0F1F24",
      textMuted: "#4E686F",
      success: "#059669",
      danger: "#E11D48",
      logoGradientStart: "#0F1F24",
      logoGradientMid: "#0F766E",
      logoGradientEnd: "#CA8A04",
      logoSpark: "#CA8A04",
      logoWordmark: "#0F1F24",
    },
  },
  "arcade-pulse": {
    id: "arcade-pulse",
    prismaEnum: "ARCADE_PULSE",
    nameAr: "نبض الأركيد",
    nameEn: "Arcade Pulse",
    taglineAr: "بنفسجي كهربائي وسماوي نيون بطاقة تحدي عالية",
    taglineEn: "Electric violet, neon cyan, and coral arcade energy",
    swatches: ["#0D0B1E", "#8B5CF6", "#06B6D4", "#F43F5E", "#F5F3FF"],
    dark: {
      bg: "#0D0B1E",
      bgElevated: "#14102B",
      surface: "#1A1636",
      surfaceHover: "#241F4A",
      border: "#2E275E",
      primary: "#8B5CF6",
      primaryHover: "#7C3AED",
      primaryForeground: "#FFFFFF",
      accent: "#06B6D4",
      accentForeground: "#062028",
      pop: "#F43F5E",
      text: "#F8FAFC",
      textMuted: "#A5A2C9",
      success: "#10B981",
      danger: "#F43F5E",
      logoGradientStart: "#8B5CF6",
      logoGradientMid: "#06B6D4",
      logoGradientEnd: "#F43F5E",
      logoSpark: "#67E8F9",
      logoWordmark: "#F8FAFC",
    },
    light: {
      bg: "#F5F3FF",
      bgElevated: "#EDE9FE",
      surface: "#FFFFFF",
      surfaceHover: "#F8F6FF",
      border: "#DDD6FE",
      primary: "#6D28D9",
      primaryHover: "#5B21B6",
      primaryForeground: "#FFFFFF",
      accent: "#0891B2",
      accentForeground: "#FFFFFF",
      pop: "#E11D48",
      text: "#1E1B4B",
      textMuted: "#5B568A",
      success: "#059669",
      danger: "#E11D48",
      logoGradientStart: "#1E1B4B",
      logoGradientMid: "#6D28D9",
      logoGradientEnd: "#0891B2",
      logoSpark: "#E11D48",
      logoWordmark: "#1E1B4B",
    },
  },
  "studio-crimson": {
    id: "studio-crimson",
    prismaEnum: "STUDIO_CRIMSON",
    nameAr: "استوديو الياقوت",
    nameEn: "Studio Crimson",
    taglineAr: "أجواء برامج المسابقات الجريئة بالياقوتي والسماوي",
    taglineEn: "Bold game-show crimson coral with crisp studio contrast",
    swatches: ["#111318", "#EF4444", "#F97316", "#38BDF8", "#F8FAFC"],
    dark: {
      bg: "#111318",
      bgElevated: "#171A21",
      surface: "#1C1F28",
      surfaceHover: "#262A36",
      border: "#2E3342",
      primary: "#EF4444",
      primaryHover: "#DC2626",
      primaryForeground: "#FFFFFF",
      accent: "#38BDF8",
      accentForeground: "#082032",
      pop: "#F97316",
      text: "#F9FAFB",
      textMuted: "#9CA3AF",
      success: "#10B981",
      danger: "#F87171",
      logoGradientStart: "#EF4444",
      logoGradientMid: "#F97316",
      logoGradientEnd: "#38BDF8",
      logoSpark: "#FDE047",
      logoWordmark: "#F9FAFB",
    },
    light: {
      bg: "#F8FAFC",
      bgElevated: "#F1F5F9",
      surface: "#FFFFFF",
      surfaceHover: "#F8FAFC",
      border: "#E2E8F0",
      primary: "#DC2626",
      primaryHover: "#B91C1C",
      primaryForeground: "#FFFFFF",
      accent: "#0284C7",
      accentForeground: "#FFFFFF",
      pop: "#EA580C",
      text: "#0F172A",
      textMuted: "#475569",
      success: "#059669",
      danger: "#DC2626",
      logoGradientStart: "#0F172A",
      logoGradientMid: "#DC2626",
      logoGradientEnd: "#EA580C",
      logoSpark: "#0284C7",
      logoWordmark: "#0F172A",
    },
  },
  "cobalt-crown": {
    id: "cobalt-crown",
    prismaEnum: "COBALT_CROWN",
    nameAr: "تاج الكوبالت",
    nameEn: "Cobalt Crown",
    taglineAr: "أزرق ملكي كلاسيكي مع ذهبي البطولات",
    taglineEn: "Classic royal cobalt blue paired with championship gold",
    swatches: ["#0B192C", "#1D4ED8", "#3B82F6", "#F59E0B", "#F8FAFC"],
    dark: {
      bg: "#0B192C",
      bgElevated: "#0F223D",
      surface: "#13294B",
      surfaceHover: "#1B3763",
      border: "#224578",
      primary: "#F59E0B",
      primaryHover: "#D97706",
      primaryForeground: "#0B192C",
      accent: "#3B82F6",
      accentForeground: "#FFFFFF",
      pop: "#60A5FA",
      text: "#F8FAFC",
      textMuted: "#93B0D4",
      success: "#10B981",
      danger: "#F43F5E",
      logoGradientStart: "#3B82F6",
      logoGradientMid: "#60A5FA",
      logoGradientEnd: "#F59E0B",
      logoSpark: "#FEF08A",
      logoWordmark: "#F8FAFC",
    },
    light: {
      bg: "#F8FAFC",
      bgElevated: "#EFF6FF",
      surface: "#FFFFFF",
      surfaceHover: "#F1F5FD",
      border: "#DBEAFE",
      primary: "#1D4ED8",
      primaryHover: "#1E40AF",
      primaryForeground: "#FFFFFF",
      accent: "#D97706",
      accentForeground: "#FFFFFF",
      pop: "#2563EB",
      text: "#0B192C",
      textMuted: "#475E7C",
      success: "#059669",
      danger: "#DC2626",
      logoGradientStart: "#0B192C",
      logoGradientMid: "#1D4ED8",
      logoGradientEnd: "#D97706",
      logoSpark: "#D97706",
      logoWordmark: "#0B192C",
    },
  },
};

export const THEME_LIST: ThemeDefinition[] = Object.values(THEMES);

export const DEFAULT_THEME: ThemeKey = "studio-crimson";
export const DEFAULT_COLOR_MODE: ColorModeKey = "dark";

export function prismaThemeToKey(value?: string | null): ThemeKey {
  switch (value) {
    case "EMBER_MIDNIGHT":
      return "ember-midnight";
    case "ROYAL_OASIS":
      return "royal-oasis";
    case "ARCADE_PULSE":
      return "arcade-pulse";
    case "COBALT_CROWN":
      return "cobalt-crown";
    case "STUDIO_CRIMSON":
    default:
      return "studio-crimson";
  }
}

export function themeKeyToPrisma(key: ThemeKey): PrismaThemeEnum {
  return THEMES[key].prismaEnum;
}
