"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CheckCircle2, Gamepad2, Play, Trophy } from "lucide-react";
import { useApp } from "@/providers/AppProvider";
import { apiFetch } from "@/lib/api";

interface SavedGameItem {
  id: string;
  name: string;
  mode: string;
  language: string;
  roomCode?: string | null;
  status: "SETUP" | "CATEGORY_PICK" | "IN_PROGRESS" | "PAUSED" | "FINISHED";
  totalTiles: number;
  answeredTiles: number;
  winnerTeamName: string | null;
  teams: Array<{ id: string; name: string; color: string; score: number }>;
  createdAt: string;
  updatedAt: string;
  finishedAt: string | null;
}

export default function MyGamesPage() {
  const { locale, user, authLoading } = useApp();
  const isAr = locale === "ar";
  const [games, setGames] = useState<SavedGameItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) {
      setLoading(false);
      return;
    }
    apiFetch<{ games: SavedGameItem[] }>("/api/games")
      .then((res) => setGames(res.games))
      .catch(() => setGames([]))
      .finally(() => setLoading(false));
  }, [user]);

  if (authLoading || loading) {
    return (
      <div className="max-w-5xl mx-auto px-4 py-16 text-center" style={{ color: "var(--ml-text-muted)" }}>
        ...
      </div>
    );
  }

  if (!user) {
    return (
      <div className="max-w-md mx-auto px-4 py-16 text-center">
        <div className="ml-card p-8 space-y-4">
          <p className="font-bold">
            {isAr ? "سجّل دخولك لعرض ألعابك المحفوظة واستكمالها" : "Sign in to view and resume your saved games"}
          </p>
          <Link href="/login" className="ml-btn-primary inline-block px-6 py-2.5 text-sm">
            {isAr ? "دخول" : "Sign In"}
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-10 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-black flex items-center gap-2.5">
            <Gamepad2 className="w-7 h-7" style={{ color: "var(--ml-primary)" }} />
            {isAr ? "ألعابي" : "My Games"}
          </h1>
          <p className="text-xs mt-1" style={{ color: "var(--ml-text-muted)" }}>
            {isAr
              ? "استكمل الألعاب غير المكتملة في أي وقت أو استعرض نتائج ألعابك السابقة"
              : "Resume paused games right where you left off or review completed matches"}
          </p>
        </div>

        <Link href="/play" className="ml-btn-primary px-5 py-2.5 text-sm">
          + {isAr ? "لعبة جديدة" : "New Game"}
        </Link>
      </div>

      {games.length === 0 ? (
        <div className="ml-card p-10 text-center space-y-4">
          <p className="font-bold" style={{ color: "var(--ml-text-muted)" }}>
            {isAr ? "لم تبدأ أي لعبة بعد — ابدأ أول سهرة الآن!" : "No games played yet — start your first match!"}
          </p>
          <Link href="/play" className="ml-btn-primary inline-block px-6 py-2.5 text-sm">
            {isAr ? "إنشاء غرفة جديدة" : "Create Room"}
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {games.map((g) => {
            const isFinished = g.status === "FINISHED";
            const progress =
              g.totalTiles > 0
                ? Math.round((g.answeredTiles / g.totalTiles) * 100)
                : 0;

            return (
              <div
                key={g.id}
                className="ml-card p-6 flex flex-col justify-between gap-4"
                style={{
                  borderColor: isFinished
                    ? "color-mix(in srgb, var(--ml-success) 50%, transparent)"
                    : "color-mix(in srgb, var(--ml-primary) 50%, transparent)",
                }}
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-lg font-extrabold truncate">{g.name}</h2>
                    <span
                      className="text-xs font-bold px-3 py-1 rounded-full shrink-0 inline-flex items-center gap-1"
                      style={{
                        backgroundColor: isFinished
                          ? "color-mix(in srgb, var(--ml-success) 16%, transparent)"
                          : "color-mix(in srgb, var(--ml-primary) 16%, transparent)",
                        color: isFinished ? "var(--ml-success)" : "var(--ml-primary)",
                      }}
                    >
                      {isFinished ? (
                        <>
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          {isAr ? "مكتملة" : "Completed"}
                        </>
                      ) : (
                        <>
                          <Play className="w-3.5 h-3.5" />
                          {isAr ? "قيد اللعب" : "In Progress"} ({progress}%)
                        </>
                      )}
                    </span>
                  </div>

                  {isFinished && g.winnerTeamName && (
                    <div
                      className="text-xs font-bold flex items-center gap-1.5"
                      style={{ color: "var(--ml-accent)" }}
                    >
                      <Trophy className="w-4 h-4" />
                      {isAr ? "الفائز:" : "Winner:"} {g.winnerTeamName}
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-2">
                    {g.teams.map((tm) => (
                      <div
                        key={tm.id}
                        className="ml-card-elevated px-3 py-2 flex items-center justify-between text-xs"
                      >
                        <span className="font-bold flex items-center gap-1.5 truncate">
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: tm.color }}
                          />
                          {tm.name}
                        </span>
                        <span className="font-black" style={{ color: "var(--ml-accent)" }}>
                          {tm.score}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-between pt-3 border-t" style={{ borderColor: "var(--ml-border)" }}>
                  <span className="text-[11px]" style={{ color: "var(--ml-text-muted)" }}>
                    {g.answeredTiles}/{g.totalTiles} {isAr ? "سؤال" : "questions"}
                    {g.mode === "TV_CONTROLLER" && g.roomCode ? ` • 📺 TV (${g.roomCode})` : ""}
                  </span>
                  <Link
                    href={
                      g.mode === "TV_CONTROLLER" && g.roomCode
                        ? `/tv/${g.roomCode}`
                        : `/game/${g.id}`
                    }
                    className={
                      isFinished
                        ? "ml-btn-secondary px-4 py-2 text-xs"
                        : "ml-btn-primary px-5 py-2 text-xs inline-flex items-center gap-1.5"
                    }
                  >
                    {isFinished
                      ? isAr
                        ? "عرض النتيجة"
                        : "View Summary"
                      : g.mode === "TV_CONTROLLER"
                        ? isAr
                          ? "فتح شاشة العرض (QR)"
                          : "Open TV Screen (QR)"
                        : isAr
                          ? "أكمل اللعب"
                          : "Resume Game"}
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
