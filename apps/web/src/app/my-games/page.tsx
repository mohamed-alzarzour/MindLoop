"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  Gamepad2,
  Play,
  Radio,
  Sparkles,
  Trophy,
} from "lucide-react";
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

type ArcadeGameType =
  | "LETTER_RUSH"
  | "HEX_LETTERS"
  | "CODENAMES"
  | "BLUFF_LOOP"
  | "MILLIONAIRE"
  | "SPY_LOOP"
  | "AUCTION";

interface SavedArcadeItem {
  id: string;
  roomCode: string;
  gameType: ArcadeGameType;
  name: string;
  language: string;
  status: "SETUP" | "CATEGORY_PICK" | "IN_PROGRESS" | "PAUSED" | "FINISHED";
  currentRound: number;
  totalRounds: number;
  winnerName: string | null;
  scoreboard: Array<{ name: string; score: number; color: string }>;
  isLive: boolean;
  createdAt: string;
  updatedAt: string;
  finishedAt: string | null;
}

const ARCADE_META: Record<
  ArcadeGameType,
  { slug: string; nameAr: string; nameEn: string; image: string }
> = {
  LETTER_RUSH: {
    slug: "letter-rush",
    nameAr: "سباق الحروف (إنسان حيوان)",
    nameEn: "Letter Rush Live",
    image: "/images/games/letter-rush.jpg",
  },
  HEX_LETTERS: {
    slug: "hex-letters",
    nameAr: "خلية الحروف (5×5)",
    nameEn: "Hex Letters (5×5)",
    image: "/images/games/hex-letters.jpg",
  },
  CODENAMES: {
    slug: "codenames",
    nameAr: "كود نيمز (العملاء السريون)",
    nameEn: "Codenames Live",
    image: "/images/games/codenames.jpg",
  },
  BLUFF_LOOP: {
    slug: "bluff-loop",
    nameAr: "كشف الكذب (Bluff Loop)",
    nameEn: "Bluff Loop",
    image: "/images/games/bluff-loop.jpg",
  },
  MILLIONAIRE: {
    slug: "millionaire",
    nameAr: "من سيربح المليون",
    nameEn: "Millionaire Arena",
    image: "/images/games/millionaire.jpg",
  },
  SPY_LOOP: {
    slug: "spy-loop",
    nameAr: "برا السالفة (الجاسوس)",
    nameEn: "Spy / Imposter Loop",
    image: "/images/games/spy-loop.jpg",
  },
  AUCTION: {
    slug: "auction",
    nameAr: "تحدي المزايدة (Top 10)",
    nameEn: "Top 10 Auction",
    image: "/images/games/top-ten-auction.jpg",
  },
};

type FilterTab = "ALL" | "TRIVIA" | "ARCADE";

export default function MyGamesPage() {
  const { locale, user, authLoading } = useApp();
  const isAr = locale === "ar";
  const [games, setGames] = useState<SavedGameItem[]>([]);
  const [arcadeGames, setArcadeGames] = useState<SavedArcadeItem[]>([]);
  const [filter, setFilter] = useState<FilterTab>("ALL");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) {
      setLoading(false);
      return;
    }
    apiFetch<{ games: SavedGameItem[]; arcadeGames?: SavedArcadeItem[] }>(
      "/api/games"
    )
      .then((res) => {
        setGames(res.games || []);
        setArcadeGames(res.arcadeGames || []);
      })
      .catch(() => {
        setGames([]);
        setArcadeGames([]);
      })
      .finally(() => setLoading(false));
  }, [user]);

  const mergedItems = useMemo(() => {
    const triviaEntries =
      filter === "ARCADE"
        ? []
        : games.map((g) => ({
            kind: "TRIVIA" as const,
            updatedAt: g.updatedAt,
            data: g,
          }));

    const arcadeEntries =
      filter === "TRIVIA"
        ? []
        : arcadeGames.map((a) => ({
            kind: "ARCADE" as const,
            updatedAt: a.updatedAt,
            data: a,
          }));

    return [...triviaEntries, ...arcadeEntries].sort(
      (a, b) =>
        new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
    );
  }, [games, arcadeGames, filter]);

  if (authLoading || loading) {
    return (
      <div
        className="max-w-5xl mx-auto px-4 py-16 text-center"
        style={{ color: "var(--ml-text-muted)" }}
      >
        ...
      </div>
    );
  }

  if (!user) {
    return (
      <div className="max-w-md mx-auto px-4 py-16 text-center">
        <div className="ml-card p-8 space-y-4">
          <p className="font-bold">
            {isAr
              ? "سجّل دخولك لعرض ألعابك المحفوظة واستكمالها"
              : "Sign in to view and resume your saved games"}
          </p>
          <Link
            href="/login"
            className="ml-btn-primary inline-block px-6 py-2.5 text-sm"
          >
            {isAr ? "دخول" : "Sign In"}
          </Link>
        </div>
      </div>
    );
  }

  const totalCount = games.length + arcadeGames.length;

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
              ? "جميع ألعابك المحفوظة في تحدي الفئات وصالة الألعاب الجماعية — استكمل أو استعرض النتائج في أي وقت"
              : "All your saved Trivia Board and Party Hub matches — resume live rooms or review final scores"}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link href="/arcade" className="ml-btn-secondary px-4 py-2.5 text-xs font-bold">
            {isAr ? "صالة الألعاب" : "Party Hub"}
          </Link>
          <Link href="/play" className="ml-btn-primary px-5 py-2.5 text-sm">
            + {isAr ? "لعبة جديدة" : "New Game"}
          </Link>
        </div>
      </div>

      {/* Filter Tabs */}
      {totalCount > 0 && (
        <div className="flex flex-wrap gap-2">
          {(
            [
              {
                id: "ALL",
                label: isAr
                  ? `الكل (${totalCount})`
                  : `All (${totalCount})`,
              },
              {
                id: "TRIVIA",
                label: isAr
                  ? `تحدي الفئات (${games.length})`
                  : `Trivia Board (${games.length})`,
              },
              {
                id: "ARCADE",
                label: isAr
                  ? `صالة الألعاب (${arcadeGames.length})`
                  : `Party Hub (${arcadeGames.length})`,
              },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setFilter(t.id)}
              className="px-4 py-2 rounded-xl text-xs font-extrabold border transition cursor-pointer"
              style={{
                backgroundColor:
                  filter === t.id ? "var(--ml-primary)" : "var(--ml-surface)",
                borderColor:
                  filter === t.id ? "var(--ml-primary)" : "var(--ml-border)",
                color:
                  filter === t.id ? "var(--ml-primary-fg)" : "var(--ml-text-muted)",
              }}
            >
              {t.label}
            </button>
          ))}
        </div>
      )}

      {mergedItems.length === 0 ? (
        <div className="ml-card p-10 text-center space-y-4">
          <p className="font-bold" style={{ color: "var(--ml-text-muted)" }}>
            {isAr
              ? "لم تبدأ أي لعبة في هذا القسم بعد — ابدأ أول سهرة الآن!"
              : "No games saved here yet — start your first match!"}
          </p>
          <div className="flex flex-wrap justify-center gap-3">
            <Link href="/play" className="ml-btn-primary px-6 py-2.5 text-sm">
              {isAr ? "تحدي الفئات" : "Trivia Board"}
            </Link>
            <Link href="/arcade" className="ml-btn-secondary px-6 py-2.5 text-sm">
              {isAr ? "صالة الألعاب (7 ألعاب)" : "Party Hub (7 Games)"}
            </Link>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {mergedItems.map((entry) => {
            if (entry.kind === "TRIVIA") {
              const g = entry.data;
              const isFinished = g.status === "FINISHED";
              const progress =
                g.totalTiles > 0
                  ? Math.round((g.answeredTiles / g.totalTiles) * 100)
                  : 0;

              return (
                <div
                  key={`trivia-${g.id}`}
                  className="ml-card p-6 flex flex-col justify-between gap-4"
                  style={{
                    borderColor: isFinished
                      ? "color-mix(in srgb, var(--ml-success) 50%, transparent)"
                      : "color-mix(in srgb, var(--ml-primary) 50%, transparent)",
                  }}
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div
                          className="text-[10px] font-black uppercase tracking-wider"
                          style={{ color: "var(--ml-primary)" }}
                        >
                          {isAr ? "تحدي الفئات (100–800)" : "Trivia Board (100–800)"}
                        </div>
                        <h2 className="text-lg font-extrabold truncate">
                          {g.name}
                        </h2>
                      </div>
                      <span
                        className="text-xs font-bold px-3 py-1 rounded-full shrink-0 inline-flex items-center gap-1"
                        style={{
                          backgroundColor: isFinished
                            ? "color-mix(in srgb, var(--ml-success) 16%, transparent)"
                            : "color-mix(in srgb, var(--ml-primary) 16%, transparent)",
                          color: isFinished
                            ? "var(--ml-success)"
                            : "var(--ml-primary)",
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
                          <span
                            className="font-black"
                            style={{ color: "var(--ml-accent)" }}
                          >
                            {tm.score}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div
                    className="flex items-center justify-between pt-3 border-t"
                    style={{ borderColor: "var(--ml-border)" }}
                  >
                    <span
                      className="text-[11px]"
                      style={{ color: "var(--ml-text-muted)" }}
                    >
                      {g.answeredTiles}/{g.totalTiles}{" "}
                      {isAr ? "سؤال" : "questions"}
                      {g.mode === "TV_CONTROLLER" && g.roomCode
                        ? ` • TV (${g.roomCode})`
                        : ""}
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
            }

            // ARCADE PARTY HUB MATCH CARD
            const a = entry.data;
            const meta = ARCADE_META[a.gameType];
            const isFinished = a.status === "FINISHED";

            return (
              <div
                key={`arcade-${a.id}`}
                className="ml-card overflow-hidden flex flex-col justify-between"
                style={{
                  borderColor: a.isLive
                    ? "color-mix(in srgb, var(--ml-accent) 60%, transparent)"
                    : isFinished
                      ? "color-mix(in srgb, var(--ml-success) 45%, transparent)"
                      : "var(--ml-border)",
                }}
              >
                <div className="p-6 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={meta.image}
                        alt={isAr ? meta.nameAr : meta.nameEn}
                        className="w-12 h-12 rounded-xl object-cover shrink-0 border"
                        style={{ borderColor: "var(--ml-border)" }}
                      />
                      <div className="min-w-0">
                        <div
                          className="text-[10px] font-black flex items-center gap-1"
                          style={{ color: "var(--ml-accent)" }}
                        >
                          <Sparkles className="w-3 h-3" />
                          {isAr ? meta.nameAr : meta.nameEn}
                        </div>
                        <h2 className="text-base font-extrabold truncate">
                          {a.name}
                        </h2>
                      </div>
                    </div>

                    <span
                      className="text-[11px] font-bold px-2.5 py-1 rounded-full shrink-0 inline-flex items-center gap-1"
                      style={{
                        backgroundColor: a.isLive
                          ? "color-mix(in srgb, var(--ml-accent) 18%, transparent)"
                          : isFinished
                            ? "color-mix(in srgb, var(--ml-success) 16%, transparent)"
                            : "var(--ml-bg-elevated)",
                        color: a.isLive
                          ? "var(--ml-accent)"
                          : isFinished
                            ? "var(--ml-success)"
                            : "var(--ml-text-muted)",
                      }}
                    >
                      {a.isLive ? (
                        <>
                          <Radio className="w-3 h-3 animate-pulse" />
                          {isAr ? "غرفة حية" : "Live"}
                        </>
                      ) : isFinished ? (
                        <>
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          {isAr ? "مكتملة" : "Completed"}
                        </>
                      ) : (
                        isAr ? "منتهية" : "Ended"
                      )}
                    </span>
                  </div>

                  {a.winnerName && (
                    <div
                      className="text-xs font-bold flex items-center gap-1.5"
                      style={{ color: "var(--ml-accent)" }}
                    >
                      <Trophy className="w-4 h-4" />
                      {isAr ? "الفائز:" : "Winner:"} {a.winnerName}
                    </div>
                  )}

                  {a.scoreboard.length > 0 ? (
                    <div className="grid grid-cols-2 gap-2">
                      {a.scoreboard.slice(0, 6).map((p, idx) => (
                        <div
                          key={`${p.name}-${idx}`}
                          className="ml-card-elevated px-3 py-2 flex items-center justify-between text-xs"
                        >
                          <span className="font-bold flex items-center gap-1.5 truncate">
                            <span
                              className="w-2.5 h-2.5 rounded-full shrink-0"
                              style={{ backgroundColor: p.color }}
                            />
                            {p.name}
                          </span>
                          <span
                            className="font-black"
                            style={{ color: "var(--ml-accent)" }}
                          >
                            {p.score}
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p
                      className="text-xs"
                      style={{ color: "var(--ml-text-muted)" }}
                    >
                      {isAr
                        ? "لم ينضم لاعبون بعد لهذه الغرفة"
                        : "No players joined this room yet"}
                    </p>
                  )}
                </div>

                <div
                  className="px-6 py-3.5 flex items-center justify-between border-t"
                  style={{ borderColor: "var(--ml-border)" }}
                >
                  <span
                    className="text-[11px] font-mono"
                    style={{ color: "var(--ml-text-muted)" }}
                  >
                    {a.roomCode} • {isAr ? "جولة" : "Rd"} {a.currentRound}/
                    {a.totalRounds}
                  </span>
                  {a.isLive ? (
                    <Link
                      href={`/arcade/${meta.slug}/tv/${a.roomCode}`}
                      className="ml-btn-primary px-4 py-2 text-xs inline-flex items-center gap-1.5"
                    >
                      <Play className="w-3.5 h-3.5" />
                      {isAr ? "العودة لشاشة اللعبة" : "Open Live TV"}
                    </Link>
                  ) : (
                    <Link
                      href={`/arcade/${meta.slug}`}
                      className="ml-btn-secondary px-4 py-2 text-xs"
                    >
                      {isAr ? "العب مجدداً" : "Play Again"}
                    </Link>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
