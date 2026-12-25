"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import {
  DEFAULT_COLOR_MODE,
  DEFAULT_THEME,
  THEMES,
  type AuthUserDTO,
  type ColorModeKey,
  type ThemeKey,
} from "@mindloop/shared";
import { apiFetch } from "@/lib/api";
import { messages, type Locale, type Messages } from "@/lib/i18n";

interface AppContextValue {
  theme: ThemeKey;
  mode: ColorModeKey;
  locale: Locale;
  dir: "rtl" | "ltr";
  t: Messages;
  user: AuthUserDTO | null;
  authLoading: boolean;
  freeMode: boolean;
  settingsOpen: boolean;
  setSettingsOpen: (open: boolean) => void;
  setTheme: (theme: ThemeKey) => void;
  setMode: (mode: ColorModeKey) => void;
  toggleMode: () => void;
  setLocale: (locale: Locale) => void;
  refreshUser: () => Promise<void>;
  setUserDirect: (user: AuthUserDTO | null) => void;
  logout: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

const STORAGE_THEME = "mindloop_theme";
const STORAGE_MODE = "mindloop_mode";
const STORAGE_LOCALE = "mindloop_locale";

function applyPaletteToDom(theme: ThemeKey, mode: ColorModeKey, locale: Locale) {
  if (typeof document === "undefined") return;
  const palette = THEMES[theme][mode];
  const root = document.documentElement;

  root.style.setProperty("--ml-bg", palette.bg);
  root.style.setProperty("--ml-bg-elevated", palette.bgElevated);
  root.style.setProperty("--ml-surface", palette.surface);
  root.style.setProperty("--ml-surface-hover", palette.surfaceHover);
  root.style.setProperty("--ml-border", palette.border);
  root.style.setProperty("--ml-primary", palette.primary);
  root.style.setProperty("--ml-primary-hover", palette.primaryHover);
  root.style.setProperty("--ml-primary-fg", palette.primaryForeground);
  root.style.setProperty("--ml-accent", palette.accent);
  root.style.setProperty("--ml-accent-fg", palette.accentForeground);
  root.style.setProperty("--ml-pop", palette.pop);
  root.style.setProperty("--ml-text", palette.text);
  root.style.setProperty("--ml-text-muted", palette.textMuted);
  root.style.setProperty("--ml-success", palette.success);
  root.style.setProperty("--ml-danger", palette.danger);
  root.style.setProperty("--ml-logo-start", palette.logoGradientStart);
  root.style.setProperty("--ml-logo-mid", palette.logoGradientMid);
  root.style.setProperty("--ml-logo-end", palette.logoGradientEnd);
  root.style.setProperty("--ml-logo-spark", palette.logoSpark);
  root.style.setProperty("--ml-logo-wordmark", palette.logoWordmark);

  root.dataset.theme = theme;
  root.dataset.mode = mode;
  root.lang = locale;
  root.dir = locale === "ar" ? "rtl" : "ltr";
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = useState<ThemeKey>(DEFAULT_THEME);
  const [mode, setModeState] = useState<ColorModeKey>(DEFAULT_COLOR_MODE);
  const [locale, setLocaleState] = useState<Locale>("ar");
  const [user, setUser] = useState<AuthUserDTO | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [freeMode, setFreeMode] = useState(true);
  const [settingsOpen, setSettingsOpen] = useState(false);

  // Hydrate saved preferences from localStorage first
  useEffect(() => {
    try {
      const savedTheme = localStorage.getItem(STORAGE_THEME) as ThemeKey | null;
      const savedMode = localStorage.getItem(STORAGE_MODE) as ColorModeKey | null;
      const savedLocale = localStorage.getItem(STORAGE_LOCALE) as Locale | null;

      const resolvedTheme =
        savedTheme && THEMES[savedTheme] ? savedTheme : DEFAULT_THEME;
      const resolvedMode =
        savedMode === "dark" || savedMode === "light"
          ? savedMode
          : DEFAULT_COLOR_MODE;
      const resolvedLocale =
        savedLocale === "ar" || savedLocale === "en" ? savedLocale : "ar";

      setThemeState(resolvedTheme);
      setModeState(resolvedMode);
      setLocaleState(resolvedLocale);
      applyPaletteToDom(resolvedTheme, resolvedMode, resolvedLocale);
    } catch {
      applyPaletteToDom(DEFAULT_THEME, DEFAULT_COLOR_MODE, "ar");
    }
  }, []);

  // Re-apply CSS variables whenever theme/mode/locale changes
  useEffect(() => {
    applyPaletteToDom(theme, mode, locale);
  }, [theme, mode, locale]);

  const refreshUser = useCallback(async () => {
    try {
      const data = await apiFetch<{ user: AuthUserDTO; freeMode: boolean }>(
        "/api/auth/me"
      );
      setUser(data.user);
      setFreeMode(data.freeMode);

      // Sync user's saved account preferences
      const uTheme = data.user.preferredTheme;
      const uMode = data.user.preferredMode;
      const uLocale: Locale = data.user.preferredLang === "EN" ? "en" : "ar";
      setThemeState(uTheme);
      setModeState(uMode);
      setLocaleState(uLocale);
      localStorage.setItem(STORAGE_THEME, uTheme);
      localStorage.setItem(STORAGE_MODE, uMode);
      localStorage.setItem(STORAGE_LOCALE, uLocale);
    } catch {
      setUser(null);
    } finally {
      setAuthLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshUser();
  }, [refreshUser]);

  const syncPrefsToServer = useCallback(
    (patch: {
      preferredTheme?: ThemeKey;
      preferredMode?: ColorModeKey;
      preferredLang?: "AR" | "EN";
    }) => {
      if (!user) return;
      void apiFetch<{ user: AuthUserDTO }>("/api/auth/profile", {
        method: "PATCH",
        body: JSON.stringify(patch),
      })
        .then((res) => setUser(res.user))
        .catch(() => {
          // Silently ignore background preference sync failures
        });
    },
    [user]
  );

  const setTheme = useCallback(
    (nextTheme: ThemeKey) => {
      setThemeState(nextTheme);
      localStorage.setItem(STORAGE_THEME, nextTheme);
      syncPrefsToServer({ preferredTheme: nextTheme });
    },
    [syncPrefsToServer]
  );

  const setMode = useCallback(
    (nextMode: ColorModeKey) => {
      setModeState(nextMode);
      localStorage.setItem(STORAGE_MODE, nextMode);
      syncPrefsToServer({ preferredMode: nextMode });
    },
    [syncPrefsToServer]
  );

  const toggleMode = useCallback(() => {
    setMode(mode === "dark" ? "light" : "dark");
  }, [mode, setMode]);

  const setLocale = useCallback(
    (nextLocale: Locale) => {
      setLocaleState(nextLocale);
      localStorage.setItem(STORAGE_LOCALE, nextLocale);
      syncPrefsToServer({ preferredLang: nextLocale === "en" ? "EN" : "AR" });
    },
    [syncPrefsToServer]
  );

  const setUserDirect = useCallback((nextUser: AuthUserDTO | null) => {
    setUser(nextUser);
    if (nextUser) {
      setThemeState(nextUser.preferredTheme);
      setModeState(nextUser.preferredMode);
      const uLoc: Locale = nextUser.preferredLang === "EN" ? "en" : "ar";
      setLocaleState(uLoc);
      localStorage.setItem(STORAGE_THEME, nextUser.preferredTheme);
      localStorage.setItem(STORAGE_MODE, nextUser.preferredMode);
      localStorage.setItem(STORAGE_LOCALE, uLoc);
    }
  }, []);

  const logout = useCallback(async () => {
    try {
      await apiFetch("/api/auth/logout", { method: "POST" });
    } finally {
      setUser(null);
    }
  }, []);

  const value = useMemo<AppContextValue>(
    () => ({
      theme,
      mode,
      locale,
      dir: locale === "ar" ? "rtl" : "ltr",
      t: messages[locale],
      user,
      authLoading,
      freeMode,
      settingsOpen,
      setSettingsOpen,
      setTheme,
      setMode,
      toggleMode,
      setLocale,
      refreshUser,
      setUserDirect,
      logout,
    }),
    [
      theme,
      mode,
      locale,
      user,
      authLoading,
      freeMode,
      settingsOpen,
      setTheme,
      setMode,
      toggleMode,
      setLocale,
      refreshUser,
      setUserDirect,
      logout,
    ]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used inside AppProvider");
  return ctx;
}
