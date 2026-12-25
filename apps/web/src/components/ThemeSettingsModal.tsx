"use client";

import { Palette, X } from "lucide-react";
import { useApp } from "@/providers/AppProvider";
import { ThemeGridPicker } from "./ThemeGridPicker";

export function ThemeSettingsModal() {
  const { settingsOpen, setSettingsOpen, t } = useApp();

  if (!settingsOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-sm"
      onClick={() => setSettingsOpen(false)}
    >
      <div
        className="w-full max-w-3xl max-h-[90vh] overflow-y-auto rounded-3xl p-6 border shadow-2xl"
        style={{
          backgroundColor: "var(--ml-surface)",
          borderColor: "var(--ml-border)",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 mb-5">
          <div className="flex items-center gap-3">
            <div
              className="w-10 h-10 rounded-xl flex items-center justify-center"
              style={{
                backgroundColor: "color-mix(in srgb, var(--ml-primary) 18%, transparent)",
                color: "var(--ml-primary)",
              }}
            >
              <Palette className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-extrabold">{t.settings.title}</h2>
              <p className="text-xs mt-0.5" style={{ color: "var(--ml-text-muted)" }}>
                {t.settings.subtitle}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSettingsOpen(false)}
            className="p-2 rounded-xl border transition cursor-pointer"
            style={{
              backgroundColor: "var(--ml-bg-elevated)",
              borderColor: "var(--ml-border)",
              color: "var(--ml-text-muted)",
            }}
            aria-label={t.settings.close}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <ThemeGridPicker showLogoPreview />

        <div className="mt-6 flex justify-end">
          <button
            type="button"
            onClick={() => setSettingsOpen(false)}
            className="ml-btn-primary px-6 py-2.5 text-sm cursor-pointer"
          >
            {t.settings.close}
          </button>
        </div>
      </div>
    </div>
  );
}
