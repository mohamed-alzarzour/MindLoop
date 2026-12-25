"use client";

import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  Gamepad2,
  QrCode,
  Users,
  Zap,
} from "lucide-react";
import { useApp } from "@/providers/AppProvider";
import { MINDLOOP_GAMES } from "@/lib/gamesCatalog";

export default function PartyGameHubPage() {
  const { locale } = useApp();
  const isAr = locale === "ar";
  const Arrow = isAr ? ArrowLeft : ArrowRight;

  return (
    <div className="ml-arena-bg min-h-[calc(100vh-4rem)] py-10 px-4 sm:px-6">
      <div className="max-w-7xl mx-auto space-y-10">
        {/* Hero Header */}
        <div className="text-center space-y-3 max-w-3xl mx-auto ml-pop-in">
          <span
            className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full text-xs font-black border"
            style={{
              backgroundColor:
                "color-mix(in srgb, var(--ml-primary) 15%, transparent)",
              borderColor:
                "color-mix(in srgb, var(--ml-primary) 45%, transparent)",
              color: "var(--ml-primary)",
            }}
          >
            <Gamepad2 className="w-4 h-4" />
            {isAr ? "صالة ألعاب MindLoop الجماعية" : "MindLoop Party Game Hub"}
          </span>
          <h1 className="text-3xl sm:text-5xl font-black leading-tight">
            {isAr
              ? "8 ألعاب جماعية جاهزة لسهرتكم!"
              : "8 Live Party Games Ready for Tonight!"}
          </h1>
          <p
            className="text-sm sm:text-base"
            style={{ color: "var(--ml-text-muted)" }}
          >
            {isAr
              ? "افتح اللعبة على التلفزيون أو الكمبيوتر، امسح الـ QR بجوالك، وابدأ التحدي مباشرة مع الشلة والعائلة."
              : "Launch any game on your TV or laptop, scan the QR with your phones, and play live together."}
          </p>
        </div>

        {/* ALL 8 GAMES WITH FULL 16:9 REALISTIC EDITORIAL ARTWORK (ZERO EMOJI LOGOS!) */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {MINDLOOP_GAMES.map((game) => (
            <div
              key={game.id}
              className="ml-card-game overflow-hidden flex flex-col justify-between border-2 group"
              style={{
                borderColor: `color-mix(in srgb, ${game.accentColor} 55%, var(--ml-border))`,
                boxShadow: `0 22px 50px -28px ${game.accentColor}88`,
              }}
            >
              <div>
                {/* Full-bleed 16:9 Photorealistic Game Artwork */}
                <div className="relative aspect-[16/9] w-full overflow-hidden bg-black/40">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={game.image}
                    alt={isAr ? game.titleAr : game.titleEn}
                    className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-black/10" />

                  <div className="absolute top-3 start-3 end-3 flex items-center justify-between gap-2">
                    <span
                      className="px-3 py-1 rounded-full text-[11px] font-black text-white shadow"
                      style={{ backgroundColor: game.accentColor }}
                    >
                      {isAr ? game.badgeAr : game.badgeEn}
                    </span>
                    <span
                      className="px-2.5 py-1 rounded-full text-[11px] font-bold backdrop-blur-md text-white inline-flex items-center gap-1 border border-white/15"
                      style={{ backgroundColor: "rgba(10, 12, 22, 0.72)" }}
                    >
                      <QrCode className="w-3 h-3" />
                      {isAr ? game.playersAr : game.playersEn}
                    </span>
                  </div>

                  <h2 className="absolute bottom-3 start-4 end-4 text-xl sm:text-2xl font-black text-white drop-shadow-md">
                    {isAr ? game.titleAr : game.titleEn}
                  </h2>
                </div>

                {/* Game Description & Clean Feature Chips */}
                <div className="p-5 space-y-4">
                  <p
                    className="text-xs sm:text-sm leading-relaxed"
                    style={{ color: "var(--ml-text-muted)" }}
                  >
                    {isAr ? game.descriptionAr : game.descriptionEn}
                  </p>

                  <div className="flex flex-wrap gap-1.5 text-[11px] font-bold">
                    {(isAr ? game.highlightsAr : game.highlightsEn).map((tag) => (
                      <span
                        key={tag}
                        className="px-2.5 py-1 rounded-xl border"
                        style={{
                          backgroundColor: "var(--ml-bg-elevated)",
                          borderColor: "var(--ml-border)",
                        }}
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              {/* Action Footer */}
              <div className="px-5 pb-5 pt-1 flex gap-2">
                <Link
                  href={game.href}
                  className="ml-btn-primary flex-1 py-3 px-4 text-sm inline-flex items-center justify-center gap-2"
                >
                  <Zap className="w-4 h-4" />
                  {isAr ? game.ctaAr : game.ctaEn}
                  <Arrow className="w-4 h-4" />
                </Link>
                <Link
                  href="/join"
                  className="ml-btn-secondary py-3 px-3.5 text-sm inline-flex items-center justify-center"
                  title={isAr ? "انضم بكود غرفة" : "Join Room Code"}
                >
                  <Users className="w-4 h-4" />
                </Link>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
