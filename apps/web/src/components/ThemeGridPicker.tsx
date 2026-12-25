"use client";

import { Check, Globe, Moon, Sun } from "lucide-react";
import { THEME_LIST } from "@mindloop/shared";
import { useApp } from "@/providers/AppProvider";
import { MindLoopLogo } from "./MindLoopLogo";

export function ThemeGridPicker({ showLogoPreview = true }: { showLogoPreview?: boolean }) {
  const { theme, mode, locale, t, setTheme, setMode, setLocale, user } = useApp();

  return (
    <div className="space-y-6">
      {showLogoPreview && (
        <div
          className="flex flex-col sm:flex-row items-center justify-between gap-4 rounded-2xl p-4 border"
          style={{
            backgroundColor: "var(--ml-bg-elevated)",
            borderColor: "var(--ml-border)",
          }}
        >
          <MindLoopLogo size="md" />
          <div className="flex flex-wrap items-center gap-2">
            {/* Dark / Light Switch */}
            <div
              className="inline-flex rounded-xl p-1 border"
              style={{
                backgroundColor: "var(--ml-surface)",
                borderColor: "var(--ml-border)",
              }}
            >
              <button
                type="button"
                onClick={() => setMode("dark")}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-semibold transition cursor-pointer"
                style={{
                  backgroundColor: mode === "dark" ? "var(--ml-primary)" : "transparent",
                  color: mode === "dark" ? "var(--ml-primary-fg)" : "var(--ml-text-muted)",
                }}
              >
                <Moon className="w-4 h-4" />
                {t.settings.dark}
              </button>
              <button
                type="button"
                onClick={() => setMode("light")}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-semibold transition cursor-pointer"
                style={{
                  backgroundColor: mode === "light" ? "var(--ml-primary)" : "transparent",
                  color: mode === "light" ? "var(--ml-primary-fg)" : "var(--ml-text-muted)",
                }}
              >
                <Sun className="w-4 h-4" />
                {t.settings.light}
              </button>
            </div>

            {/* Language Switch */}
            <div
              className="inline-flex rounded-xl p-1 border"
              style={{
                backgroundColor: "var(--ml-surface)",
                borderColor: "var(--ml-border)",
              }}
            >
              <button
                type="button"
                onClick={() => setLocale("ar")}
                className="flex items-center gap-1 px-3 py-1.5 rounded-lg text-sm font-semibold transition cursor-pointer"
                style={{
                  backgroundColor: locale === "ar" ? "var(--ml-accent)" : "transparent",
                  color: locale === "ar" ? "var(--ml-accent-fg)" : "var(--ml-text-muted)",
                }}
              >
                <Globe className="w-3.5 h-3.5" />
                عربي
              </button>
              <button
                type="button"
                onClick={() => setLocale("en")}
                className="flex items-center gap-1 px-3 py-1.5 rounded-lg text-sm font-semibold transition cursor-pointer"
                style={{
                  backgroundColor: locale === "en" ? "var(--ml-accent)" : "transparent",
                  color: locale === "en" ? "var(--ml-accent-fg)" : "var(--ml-text-muted)",
                }}
              >
                EN
              </button>
            </div>
          </div>
        </div>
      )}

      <div>
        <h3 className="text-sm font-bold mb-3" style={{ color: "var(--ml-text-muted)" }}>
          {t.settings.themes}
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {THEME_LIST.map((item) => {
            const active = theme === item.id;
            const preview = item[mode];
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTheme(item.id)}
                className="text-start rounded-2xl p-3.5 border-2 transition-all cursor-pointer group"
                style={{
                  backgroundColor: preview.bg,
                  borderColor: active ? preview.primary : preview.border,
                  boxShadow: active
                    ? `0 0 0 3px ${preview.primary}33`
                    : "none",
                }}
              >
                {/* Mini preview card */}
                <div
                  className="rounded-xl p-3 mb-3 border flex items-center justify-between gap-2"
                  style={{
                    backgroundColor: preview.surface,
                    borderColor: preview.border,
                  }}
                >
                  <div className="flex items-center gap-1.5">
                    {[100, 200, 400].map((pts) => (
                      <span
                        key={pts}
                        className="text-[10px] font-bold px-2 py-0.5 rounded-md"
                        style={{
                          backgroundColor:
                            pts === 400 ? preview.primary : preview.bgElevated,
                          color:
                            pts === 400 ? preview.primaryForeground : preview.text,
                        }}
                      >
                        {pts}
                      </span>
                    ))}
                  </div>
                  <span
                    className="w-5 h-5 rounded-full flex items-center justify-center shrink-0"
                    style={{
                      backgroundColor: active ? preview.primary : preview.border,
                      color: preview.primaryForeground,
                    }}
                  >
                    {active && <Check className="w-3.5 h-3.5" />}
                  </span>
                </div>

                {/* Theme name & swatches */}
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div
                      className="font-bold text-sm"
                      style={{ color: preview.text }}
                    >
                      {locale === "ar" ? item.nameAr : item.nameEn}
                    </div>
                    <div
                      className="text-[11px] line-clamp-1 mt-0.5"
                      style={{ color: preview.textMuted }}
                    >
                      {locale === "ar" ? item.taglineAr : item.taglineEn}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 mt-3">
                  {item.swatches.map((hex) => (
                    <span
                      key={hex}
                      className="w-5 h-5 rounded-full border"
                      style={{
                        backgroundColor: hex,
                        borderColor: preview.border,
                      }}
                      title={hex}
                    />
                  ))}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {user && (
        <p className="text-xs flex items-center gap-1.5" style={{ color: "var(--ml-success)" }}>
          <Check className="w-4 h-4" />
          {t.settings.savedToAccount}
        </p>
      )}
    </div>
  );
}
