"use client";

import { useEffect, useState } from "react";
import { Coins, Sparkles } from "lucide-react";
import { useApp } from "@/providers/AppProvider";
import { apiFetch } from "@/lib/api";

interface PackageItem {
  id: string;
  slug: string;
  nameAr: string;
  nameEn: string;
  descriptionAr: string | null;
  descriptionEn: string | null;
  gameCredits: number;
  priceCents: number;
  currency: string;
}

export default function PackagesPage() {
  const { t, locale } = useApp();
  const [packages, setPackages] = useState<PackageItem[]>([]);
  const [freeMode, setFreeMode] = useState(true);

  useEffect(() => {
    apiFetch<{ packages: PackageItem[]; freeMode: boolean }>(
      "/api/catalog/packages"
    )
      .then((res) => {
        setPackages(res.packages);
        setFreeMode(res.freeMode);
      })
      .catch(() => {});
  }, []);

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-12 space-y-8">
      <div className="text-center max-w-2xl mx-auto space-y-3">
        <h1 className="text-3xl font-black">{t.packages.title}</h1>
        <p className="text-sm" style={{ color: "var(--ml-text-muted)" }}>
          {t.packages.subtitle}
        </p>
        {freeMode && (
          <div
            className="inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-bold border"
            style={{
              backgroundColor: "color-mix(in srgb, var(--ml-success) 14%, transparent)",
              borderColor: "color-mix(in srgb, var(--ml-success) 40%, transparent)",
              color: "var(--ml-success)",
            }}
          >
            <Sparkles className="w-4 h-4" />
            {t.packages.freeBanner}
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {packages.map((pkg, idx) => (
          <div
            key={pkg.id}
            className="ml-card p-6 flex flex-col justify-between gap-5"
            style={{
              borderColor: idx === 1 ? "var(--ml-primary)" : "var(--ml-border)",
            }}
          >
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span
                  className="w-10 h-10 rounded-xl flex items-center justify-center"
                  style={{
                    backgroundColor: "color-mix(in srgb, var(--ml-accent) 18%, transparent)",
                    color: "var(--ml-accent)",
                  }}
                >
                  <Coins className="w-5 h-5" />
                </span>
                <span
                  className="text-xs font-extrabold px-3 py-1 rounded-full"
                  style={{
                    backgroundColor: "var(--ml-bg-elevated)",
                    color: "var(--ml-primary)",
                  }}
                >
                  {pkg.gameCredits} {t.packages.gamesCount}
                </span>
              </div>
              <h2 className="text-xl font-extrabold">
                {locale === "ar" ? pkg.nameAr : pkg.nameEn}
              </h2>
              <p className="text-xs leading-relaxed" style={{ color: "var(--ml-text-muted)" }}>
                {locale === "ar" ? pkg.descriptionAr : pkg.descriptionEn}
              </p>
            </div>

            <div className="space-y-3 pt-4 border-t" style={{ borderColor: "var(--ml-border)" }}>
              <div className="text-2xl font-black" dir="ltr">
                {(pkg.priceCents / 1000).toFixed(3)}{" "}
                <span className="text-sm font-bold" style={{ color: "var(--ml-text-muted)" }}>
                  {pkg.currency}
                </span>
              </div>
              <button
                type="button"
                disabled
                className="ml-btn-secondary w-full py-2.5 text-xs opacity-70"
              >
                {t.packages.chooseSoon}
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
