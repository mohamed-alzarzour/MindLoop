"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Clock,
  Flame,
  Plus,
  Rocket,
  Shield,
  Sparkles,
  Swords,
  Trash2,
  X,
  Zap,
} from "lucide-react";
import { LIFELINE_LIST, type LifelineId } from "@mindloop/shared";
import { useApp } from "@/providers/AppProvider";
import { MindLoopLogo } from "@/components/MindLoopLogo";
import { ApiError, apiFetch, resolveMediaUrl } from "@/lib/api";
import { CATEGORY_COVER_BY_SLUG } from "@/lib/presets";

interface SubCatItem {
  id: string;
  slug: string;
  nameAr: string;
  nameEn: string;
  descriptionAr: string | null;
  descriptionEn: string | null;
  imageUrl?: string | null;
  isCommunity: boolean;
  verificationStatus: string;
  creatorName: string | null;
  questionCount: number;
}

interface MainCatItem {
  id: string;
  slug: string;
  nameAr: string;
  nameEn: string;
  subCategories: SubCatItem[];
}

interface DraftTeam {
  tempId: string;
  name: string;
  emblem: string;
  color: string;
  players: string[];
  selectedCategoryIds: string[];
  lifelines: LifelineId[];
}

const TEAM_COLORS = [
  "#EF4444",
  "#38BDF8",
  "#10B981",
  "#F59E0B",
  "#8B5CF6",
  "#F97316",
];

const EMBLEMS = ["🔥", "⚡", "👑", "🦁", "🚀", "🐉", "🦅", "🎯"];

const ALL_POINT_TIERS = [100, 200, 400, 600, 800] as const;

const DEFAULT_TEAM_LIFELINES: LifelineId[] = [
  "THE_PIT",
  "DOUBLE_POINTS",
  "MULTIPLE_CHOICE",
];

export default function PlaySetupPage() {
  const router = useRouter();
  const { t, locale, user, authLoading } = useApp();
  const isAr = locale === "ar";

  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [catalog, setCatalog] = useState<MainCatItem[]>([]);
  const [activeMainFilter, setActiveMainFilter] = useState<string>("ALL");
  const [sourceFilter, setSourceFilter] = useState<"ALL" | "OFFICIAL" | "COMMUNITY">("ALL");

  // Teams Arena (Step 1)
  const [teams, setTeams] = useState<DraftTeam[]>([
    {
      tempId: "team-1",
      name: "الصقور",
      emblem: "🔥",
      color: TEAM_COLORS[0],
      players: [],
      selectedCategoryIds: [],
      lifelines: [...DEFAULT_TEAM_LIFELINES],
    },
    {
      tempId: "team-2",
      name: "العاصفة",
      emblem: "⚡",
      color: TEAM_COLORS[1],
      players: [],
      selectedCategoryIds: [],
      lifelines: ["SHIELD", "SWAP_QUESTION", "HINT"],
    },
  ]);
  const [playerInputs, setPlayerInputs] = useState<Record<string, string>>({});

  // Game Rules (Step 2)
  const [gameName, setGameName] = useState("");
  const [playMode, setPlayMode] = useState<
    "SHARED_SCREEN" | "TV_CONTROLLER" | "ONLINE"
  >("SHARED_SCREEN");
  const [gradingMode, setGradingMode] = useState<
    "HOST_MODERATED" | "AUTO_JUDGED"
  >("AUTO_JUDGED");
  const [gameLang, setGameLang] = useState<"AR" | "EN">("AR");
  const [categoriesPerTeam, setCategoriesPerTeam] = useState(2);
  const [categoryPickRule, setCategoryPickRule] = useState<
    "ANY_CATEGORY" | "OWN_CATEGORIES_ONLY"
  >("ANY_CATEGORY");
  const [selectedTiers, setSelectedTiers] = useState<number[]>([
    100, 200, 400, 600, 800,
  ]);
  const [questionsPerTier, setQuestionsPerTier] = useState<1 | 2>(2);
  const [timerEnabled, setTimerEnabled] = useState(true);
  const [timerSeconds, setTimerSeconds] = useState(45);
  const [wrongPenaltyEnabled, setWrongPenaltyEnabled] = useState(false);
  const [wrongPenaltyPercent, setWrongPenaltyPercent] = useState<50 | 100>(100);
  const [allowNegativeScore, setAllowNegativeScore] = useState(false);
  const [lifelinesPerTeam, setLifelinesPerTeam] = useState(3);
  const [editingLifelineTeamId, setEditingLifelineTeamId] = useState("team-1");

  // Step 3: Category Picker
  const [pickingTeamIndex, setPickingTeamIndex] = useState(0);

  // Submission
  const [creating, setCreating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    setGameLang(locale === "en" ? "EN" : "AR");
  }, [locale]);

  useEffect(() => {
    apiFetch<{ categories: MainCatItem[] }>(
      `/api/catalog/categories?lang=${gameLang}`
    )
      .then((res) => setCatalog(res.categories))
      .catch(() => setCatalog([]));
  }, [gameLang]);

  useEffect(() => {
    if (!timerEnabled) {
      setTeams((prev) =>
        prev.map((team) => ({
          ...team,
          lifelines: team.lifelines.filter((lf) => lf !== "EXTRA_TIME"),
        }))
      );
    }
  }, [timerEnabled]);

  const allSubCats = useMemo(
    () => catalog.flatMap((m) => m.subCategories),
    [catalog]
  );

  const visibleSubCats = useMemo(() => {
    const base =
      activeMainFilter === "ALL"
        ? allSubCats
        : catalog.find((m) => m.id === activeMainFilter)?.subCategories || [];
    return base.filter((s) => {
      if (s.questionCount < 12) return false;
      if (sourceFilter === "OFFICIAL") return !s.isCommunity;
      if (sourceFilter === "COMMUNITY") return s.isCommunity;
      return true;
    });
  }, [activeMainFilter, allSubCats, catalog, sourceFilter]);

  const allPickedIds = useMemo(
    () => new Set(teams.flatMap((t) => t.selectedCategoryIds)),
    [teams]
  );

  const allTeamsFilledCategories = teams.every(
    (team) => team.selectedCategoryIds.length === categoriesPerTeam
  );

  if (authLoading) return null;

  // Friendly, vibrant arena login prompt when logged out
  if (!user) {
    return (
      <div className="ml-arena-bg min-h-[calc(100vh-4rem)] flex items-center justify-center px-4 py-14">
        <div className="ml-card p-9 max-w-md w-full text-center space-y-6 ml-pop-in border-2" style={{ borderColor: "color-mix(in srgb, var(--ml-primary) 50%, var(--ml-border))" }}>
          <div className="flex justify-center">
            <MindLoopLogo size="md" stacked animated />
          </div>
          <div className="space-y-2">
            <h1 className="text-2xl font-black">
              {isAr ? "جاهز تفتح ساحة التحدي؟" : "Ready to Host the Arena?"}
            </h1>
            <p className="text-sm leading-relaxed" style={{ color: "var(--ml-text-muted)" }}>
              {t.play.loginNeededDesc}
            </p>
          </div>
          <div className="flex flex-col sm:flex-row justify-center gap-3">
            <Link href="/login" className="ml-btn-primary px-7 py-3 text-sm">
              {t.nav.login}
            </Link>
            <Link href="/register" className="ml-btn-secondary px-7 py-3 text-sm">
              {t.nav.register}
            </Link>
          </div>
          <Link
            href="/join"
            className="inline-block text-xs font-bold underline"
            style={{ color: "var(--ml-accent)" }}
          >
            {isAr ? "أو ادخل غرفة أونلاين كضيف بدون حساب" : "Or join an online room as Guest"}
          </Link>
        </div>
      </div>
    );
  }

  const applyTeamPreset = (count: number) => {
    const presetNamesAr = ["الصقور", "العاصفة", "الأسود", "الملوك"];
    const presetNamesEn = ["Falcons", "Storm", "Lions", "Royals"];
    const next: DraftTeam[] = Array.from({ length: count }).map((_, i) => {
      const existing = teams[i];
      if (existing) return existing;
      return {
        tempId: `team-preset-${i + 1}-${Date.now()}`,
        name: isAr ? presetNamesAr[i] : presetNamesEn[i],
        emblem: EMBLEMS[i % EMBLEMS.length],
        color: TEAM_COLORS[i % TEAM_COLORS.length],
        players: [],
        selectedCategoryIds: [],
        lifelines: DEFAULT_TEAM_LIFELINES.slice(0, lifelinesPerTeam),
      };
    });
    setTeams(next);
    setEditingLifelineTeamId(next[0].tempId);
    setPickingTeamIndex(0);
  };

  const addTeam = () => {
    if (teams.length >= 6) return;
    const idx = teams.length;
    setTeams((prev) => [
      ...prev,
      {
        tempId: `team-${Date.now()}`,
        name: isAr ? `الفريق ${idx + 1}` : `Team ${idx + 1}`,
        emblem: EMBLEMS[idx % EMBLEMS.length],
        color: TEAM_COLORS[idx % TEAM_COLORS.length],
        players: [],
        selectedCategoryIds: [],
        lifelines: DEFAULT_TEAM_LIFELINES.slice(0, lifelinesPerTeam),
      },
    ]);
  };

  const removeTeam = (tempId: string) => {
    if (teams.length <= 2) return;
    setTeams((prev) => prev.filter((x) => x.tempId !== tempId));
  };

  const addPlayerToTeam = (tempId: string) => {
    const name = (playerInputs[tempId] || "").trim();
    if (!name) return;
    setTeams((prev) =>
      prev.map((tm) =>
        tm.tempId === tempId ? { ...tm, players: [...tm.players, name] } : tm
      )
    );
    setPlayerInputs((prev) => ({ ...prev, [tempId]: "" }));
  };

  const toggleTier = (tier: number) => {
    setSelectedTiers((prev) => {
      if (prev.includes(tier)) {
        if (prev.length <= 2) return prev;
        return prev.filter((x) => x !== tier);
      }
      return [...prev, tier].sort((a, b) => a - b);
    });
  };

  const toggleLifelineForTeam = (tempId: string, lfId: LifelineId) => {
    setTeams((prev) =>
      prev.map((team) => {
        if (team.tempId !== tempId) return team;
        if (team.lifelines.includes(lfId)) {
          return {
            ...team,
            lifelines: team.lifelines.filter((x) => x !== lfId),
          };
        }
        if (team.lifelines.length >= lifelinesPerTeam) return team;
        return { ...team, lifelines: [...team.lifelines, lfId] };
      })
    );
  };

  const toggleCategoryForActiveTeam = (subCatId: string) => {
    const currentTeam = teams[pickingTeamIndex] || teams[0];
    if (!currentTeam) return;

    if (currentTeam.selectedCategoryIds.includes(subCatId)) {
      setTeams((prev) =>
        prev.map((team, i) =>
          i === pickingTeamIndex
            ? {
                ...team,
                selectedCategoryIds: team.selectedCategoryIds.filter(
                  (id) => id !== subCatId
                ),
              }
            : team
        )
      );
      return;
    }

    if (allPickedIds.has(subCatId)) return;
    if (currentTeam.selectedCategoryIds.length >= categoriesPerTeam) return;

    const updatedLength = currentTeam.selectedCategoryIds.length + 1;
    setTeams((prev) =>
      prev.map((team, i) =>
        i === pickingTeamIndex
          ? {
              ...team,
              selectedCategoryIds: [...team.selectedCategoryIds, subCatId],
            }
          : team
      )
    );

    if (updatedLength >= categoriesPerTeam) {
      const nextIdx = teams.findIndex(
        (tm, idx) =>
          idx !== pickingTeamIndex &&
          tm.selectedCategoryIds.length < categoriesPerTeam
      );
      if (nextIdx !== -1) setPickingTeamIndex(nextIdx);
    }
  };

  const handleStartGame = async () => {
    setErrorMsg(null);
    setCreating(true);
    try {
      const res = await apiFetch<{
        game: { id: string; mode: string; roomCode: string | null };
      }>("/api/games", {
        method: "POST",
        body: JSON.stringify({
          name:
            gameName.trim() ||
            (isAr ? "تحدي MindLoop" : "MindLoop Showdown"),
          settings: {
            mode: playMode,
            gradingMode,
            language: gameLang,
            categoriesPerTeam,
            categoryPickRule,
            pointTiers: selectedTiers,
            questionsPerTierPerCategory: questionsPerTier,
            backupQuestionsPerCategory: 2,
            timerEnabled,
            timerSeconds,
            wrongAnswerPenaltyEnabled: wrongPenaltyEnabled,
            wrongAnswerPenaltyPercent: wrongPenaltyPercent,
            allowNegativeScore,
            lifelinesPerTeam,
          },
          teams: teams.map((team) => ({
            name: `${team.emblem} ${team.name}`.trim(),
            color: team.color,
            players: team.players,
            selectedCategoryIds: team.selectedCategoryIds,
            lifelines: team.lifelines.slice(0, lifelinesPerTeam),
          })),
        }),
      });
      if (playMode === "TV_CONTROLLER" && res.game.roomCode) {
        router.push(`/tv/${res.game.roomCode}`);
      } else {
        router.push(`/game/${res.game.id}`);
      }
    } catch (err) {
      if (err instanceof ApiError && err.code === "EMAIL_NOT_VERIFIED") {
        setErrorMsg(
          isAr
            ? "يرجى تأكيد بريدك الإلكتروني أولاً (من الرسالة المرسلة لك أو من أعلى الصفحة) لإنشاء غرف الأونلاين أو التلفزيون+QR. يمكنك اللعب بوضع الشاشة الواحدة مباشرة!"
            : "Please verify your email address first to host Online or TV+QR rooms. You can still play Shared Screen right away!"
        );
      } else {
        setErrorMsg(
          err instanceof ApiError ? err.message : "Failed to create game"
        );
      }
    } finally {
      setCreating(false);
    }
  };

  const stepItems = [
    { num: 1, icon: "⚔️", label: isAr ? "حلبة الفرق" : "VS Teams" },
    { num: 2, icon: "⚡", label: isAr ? "التكتيك والوسائل" : "Rules & Power-Ups" },
    { num: 3, icon: "🎯", label: isAr ? "معرض الفئات" : "Category Deck" },
    { num: 4, icon: "🚀", label: isAr ? "بوابة الانطلاق" : "Launch Match" },
  ] as const;

  const activeLifelineTeam =
    teams.find((x) => x.tempId === editingLifelineTeamId) || teams[0];

  return (
    <div className="ml-arena-bg min-h-[calc(100vh-4rem)] py-8 px-4 sm:px-6">
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Arena Stage Header & Progress Track */}
        <div className="ml-card p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div
              className="w-12 h-12 rounded-2xl flex items-center justify-center shadow-lg shrink-0"
              style={{
                background:
                  "linear-gradient(135deg, var(--ml-primary), var(--ml-pop))",
                color: "var(--ml-primary-fg)",
              }}
            >
              <Swords className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-black">
                {isAr ? "تجهيز حلبة التحدي" : "Build Your Trivia Showdown"}
              </h1>
              <p className="text-xs" style={{ color: "var(--ml-text-muted)" }}>
                {isAr
                  ? "جهّز فرقك، اختار أسلحة المساعدة، وابدأ الحماس!"
                  : "Assemble squads, equip power-ups, draft categories, and battle!"}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {stepItems.map((s) => {
              const active = step === s.num;
              const done = step > s.num;
              return (
                <button
                  key={s.num}
                  type="button"
                  onClick={() => {
                    if (s.num <= step) setStep(s.num);
                  }}
                  className="px-3.5 py-2 rounded-xl text-xs font-extrabold border-2 flex items-center gap-1.5 transition cursor-pointer"
                  style={{
                    backgroundColor: active
                      ? "var(--ml-primary)"
                      : done
                        ? "color-mix(in srgb, var(--ml-success) 14%, transparent)"
                        : "var(--ml-bg-elevated)",
                    borderColor: active
                      ? "var(--ml-primary)"
                      : done
                        ? "var(--ml-success)"
                        : "var(--ml-border)",
                    color: active
                      ? "var(--ml-primary-fg)"
                      : done
                        ? "var(--ml-success)"
                        : "var(--ml-text-muted)",
                  }}
                >
                  <span>{done ? "✓" : s.icon}</span>
                  <span>{s.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* ================= STEP 1: VS SQUAD ARENA ================= */}
        {step === 1 && (
          <div className="space-y-6 ml-pop-in">
            {/* Quick Mode & Squad Count Presets */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                {[
                  { n: 2, label: isAr ? "⚔️ 1 ضد 1 (فريقان)" : "⚔️ 2 Teams" },
                  { n: 3, label: isAr ? "🔥 3 فرق" : "🔥 3 Teams" },
                  { n: 4, label: isAr ? "👑 4 فرق" : "👑 4 Teams" },
                ].map((preset) => (
                  <button
                    key={preset.n}
                    type="button"
                    onClick={() => applyTeamPreset(preset.n)}
                    className="px-4 py-2 rounded-xl text-xs font-black border-2 transition cursor-pointer"
                    style={{
                      backgroundColor:
                        teams.length === preset.n
                          ? "color-mix(in srgb, var(--ml-primary) 18%, transparent)"
                          : "var(--ml-surface)",
                      borderColor:
                        teams.length === preset.n
                          ? "var(--ml-primary)"
                          : "var(--ml-border)",
                      color:
                        teams.length === preset.n
                          ? "var(--ml-primary)"
                          : "var(--ml-text)",
                    }}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={addTeam}
                disabled={teams.length >= 6}
                className="ml-btn-secondary px-4 py-2 text-xs inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
              >
                <Plus className="w-4 h-4" style={{ color: "var(--ml-primary)" }} />
                {isAr ? "إضافة فريق إضافي" : "Add Another Squad"}
              </button>
            </div>

            {/* Vibrant Team Battle Cards */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {teams.map((team, idx) => (
                <div
                  key={team.tempId}
                  className="ml-card overflow-hidden border-2 transition-all"
                  style={{
                    borderColor: team.color,
                    boxShadow: `0 16px 36px -18px ${team.color}88`,
                  }}
                >
                  {/* Colored Battle Banner */}
                  <div
                    className="px-5 py-3 flex items-center justify-between"
                    style={{
                      background: `linear-gradient(110deg, ${team.color}38, transparent)`,
                    }}
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="text-2xl">{team.emblem}</span>
                      <span
                        className="text-xs font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full text-white"
                        style={{ backgroundColor: team.color }}
                      >
                        {isAr ? `الفريق ${idx + 1}` : `SQUAD ${idx + 1}`}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={team.color}
                        onChange={(e) =>
                          setTeams((prev) =>
                            prev.map((x) =>
                              x.tempId === team.tempId
                                ? { ...x, color: e.target.value }
                                : x
                            )
                          )
                        }
                        className="w-7 h-7 rounded-lg cursor-pointer bg-transparent border-0"
                        title={isAr ? "لون الفريق" : "Team color"}
                      />
                      {teams.length > 2 && (
                        <button
                          type="button"
                          onClick={() => removeTeam(team.tempId)}
                          className="p-1.5 rounded-lg cursor-pointer"
                          style={{ color: "var(--ml-danger)" }}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="p-5 space-y-4">
                    {/* Team Name Input */}
                    <input
                      className="ml-input text-lg font-black"
                      value={team.name}
                      onChange={(e) =>
                        setTeams((prev) =>
                          prev.map((x) =>
                            x.tempId === team.tempId
                              ? { ...x, name: e.target.value }
                              : x
                          )
                        )
                      }
                      placeholder={isAr ? "اسم الفريق..." : "Squad name..."}
                    />

                    {/* Emblem Picker */}
                    <div className="flex flex-wrap gap-1.5">
                      {EMBLEMS.map((emo) => (
                        <button
                          key={emo}
                          type="button"
                          onClick={() =>
                            setTeams((prev) =>
                              prev.map((x) =>
                                x.tempId === team.tempId
                                  ? { ...x, emblem: emo }
                                  : x
                              )
                            )
                          }
                          className="w-9 h-9 rounded-xl text-lg flex items-center justify-center border transition cursor-pointer"
                          style={{
                            backgroundColor:
                              team.emblem === emo
                                ? `${team.color}30`
                                : "var(--ml-bg-elevated)",
                            borderColor:
                              team.emblem === emo ? team.color : "var(--ml-border)",
                          }}
                        >
                          {emo}
                        </button>
                      ))}
                    </div>

                    {/* Inline Player Chips */}
                    <div className="space-y-2 pt-2 border-t" style={{ borderColor: "var(--ml-border)" }}>
                      <div className="flex gap-2">
                        <input
                          className="ml-input !py-2 text-xs flex-1"
                          placeholder={
                            isAr
                              ? "أضف اسم لاعب (اختياري) واضغط Enter..."
                              : "Add player name (optional) + Enter..."
                          }
                          value={playerInputs[team.tempId] || ""}
                          onChange={(e) =>
                            setPlayerInputs((prev) => ({
                              ...prev,
                              [team.tempId]: e.target.value,
                            }))
                          }
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              addPlayerToTeam(team.tempId);
                            }
                          }}
                        />
                        <button
                          type="button"
                          onClick={() => addPlayerToTeam(team.tempId)}
                          className="ml-btn-secondary px-3 py-2 text-xs cursor-pointer"
                        >
                          +
                        </button>
                      </div>

                      {team.players.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {team.players.map((p, pIdx) => (
                            <span
                              key={`${p}-${pIdx}`}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold"
                              style={{
                                backgroundColor: `${team.color}24`,
                                color: "var(--ml-text)",
                              }}
                            >
                              {p}
                              <button
                                type="button"
                                onClick={() =>
                                  setTeams((prev) =>
                                    prev.map((x) =>
                                      x.tempId === team.tempId
                                        ? {
                                            ...x,
                                            players: x.players.filter(
                                              (_, i) => i !== pIdx
                                            ),
                                          }
                                        : x
                                    )
                                  )
                                }
                                className="cursor-pointer opacity-70 hover:opacity-100"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ================= STEP 2: TACTICS & POWER-UP ARMORY ================= */}
        {step === 2 && (
          <div className="space-y-6 ml-pop-in">
            {/* Play Mode Big Photographic Cards — 3 Modes with realistic lifestyle photography! */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {(
                [
                  {
                    id: "SHARED_SCREEN" as const,
                    image: "/images/modes/mode-shared-screen.jpg",
                    accent: "var(--ml-primary)",
                    badge: isAr ? "تحكم مباشر" : "SHARED",
                    title: isAr ? "شاشة واحدة (تحكم مباشر)" : "Shared Screen",
                    desc: isAr
                      ? "الكل حول شاشة واحدة والتحكم من نفس الجهاز"
                      : "One screen controlled directly on this device",
                  },
                  {
                    id: "TV_CONTROLLER" as const,
                    image: "/images/modes/mode-tv-qr.jpg",
                    accent: "var(--ml-pop)",
                    badge: "QR",
                    title: isAr
                      ? "شاشة عرض + جوال لكل فريق (QR)"
                      : "TV Display + Team QR Phones",
                    desc: isAr
                      ? "الكمبيوتر يصير شاشة عرض فقط! كل فريق يمسح الـ QR ويتحكم بأسئلته ووسائله من جواله"
                      : "Laptop/TV becomes pure display! Each team scans its QR and controls everything from their phone",
                  },
                  {
                    id: "ONLINE" as const,
                    image: "/images/modes/mode-online.jpg",
                    accent: "var(--ml-accent)",
                    badge: isAr ? "أونلاين" : "ONLINE",
                    title: isAr ? "غرفة أونلاين عن بُعد" : "Online Remote Room",
                    desc: isAr
                      ? "كود مشاركة لدخول اللاعبين عن بُعد مع تحكم الهوست"
                      : "Shareable code for remote players with host controls",
                  },
                ] as const
              ).map((m) => {
                const selected = playMode === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      setPlayMode(m.id);
                      if (m.id === "TV_CONTROLLER") setGradingMode("AUTO_JUDGED");
                    }}
                    className="ml-card overflow-hidden text-start flex flex-col border-2 transition cursor-pointer group"
                    style={{
                      borderColor: selected ? m.accent : "var(--ml-border)",
                      backgroundColor: selected
                        ? `color-mix(in srgb, ${m.accent} 10%, var(--ml-surface))`
                        : "var(--ml-surface)",
                    }}
                  >
                    <div className="relative aspect-[16/9] w-full overflow-hidden bg-black/40">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={m.image}
                        alt={m.title}
                        className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent" />
                      <span
                        className="absolute top-2.5 start-2.5 text-[10px] font-black px-2.5 py-0.5 rounded-full text-white backdrop-blur-md"
                        style={{
                          backgroundColor: selected
                            ? m.accent
                            : "rgba(10, 12, 22, 0.72)",
                        }}
                      >
                        {m.badge}
                      </span>
                      {selected && (
                        <span
                          className="absolute top-2.5 end-2.5 w-6 h-6 rounded-full flex items-center justify-center text-white shadow"
                          style={{ backgroundColor: m.accent }}
                        >
                          <Check className="w-3.5 h-3.5" />
                        </span>
                      )}
                    </div>
                    <div className="p-4 space-y-1">
                      <div className="font-black text-sm">{m.title}</div>
                      <p
                        className="text-xs leading-relaxed"
                        style={{ color: "var(--ml-text-muted)" }}
                      >
                        {m.desc}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>

            {(playMode === "ONLINE" || playMode === "TV_CONTROLLER") && (
              <div className="ml-card p-4 flex flex-wrap items-center justify-between gap-3">
                <span className="text-xs font-black">
                  {isAr ? "طريقة الإجابة والتصحيح:" : "Answer & Grading Style:"}
                </span>
                <div className="flex gap-2">
                  {(
                    [
                      { id: "AUTO_JUDGED", ar: "⚡ إجابة وتصحيح تلقائي من الجوال", en: "⚡ Phone Auto-Judged" },
                      { id: "HOST_MODERATED", ar: "🔔 جرس صوتي + اختيار الفائز", en: "🔔 Buzzer + Manual Award" },
                    ] as const
                  ).map((g) => (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => setGradingMode(g.id)}
                      className="px-4 py-2 rounded-xl text-xs font-extrabold border-2 cursor-pointer"
                      style={{
                        backgroundColor:
                          gradingMode === g.id
                            ? "color-mix(in srgb, var(--ml-accent) 18%, transparent)"
                            : "var(--ml-bg-elevated)",
                        borderColor:
                          gradingMode === g.id
                            ? "var(--ml-accent)"
                            : "var(--ml-border)",
                        color:
                          gradingMode === g.id
                            ? "var(--ml-accent)"
                            : "var(--ml-text)",
                      }}
                    >
                      {isAr ? g.ar : g.en}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Match Rules Visual Tiles */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="ml-card p-4 space-y-3">
                <label className="text-xs font-black block">
                  {isAr ? "🏷️ اسم السهرة" : "🏷️ Showdown Name"}
                </label>
                <input
                  className="ml-input text-sm font-bold"
                  placeholder={isAr ? "سهرة الخميس..." : "Friday Showdown..."}
                  value={gameName}
                  onChange={(e) => setGameName(e.target.value)}
                />
                <div className="flex gap-2 pt-1">
                  {(["AR", "EN"] as const).map((lng) => (
                    <button
                      key={lng}
                      type="button"
                      onClick={() => {
                        setGameLang(lng);
                        setTeams((prev) =>
                          prev.map((x) => ({ ...x, selectedCategoryIds: [] }))
                        );
                      }}
                      className="flex-1 py-1.5 rounded-xl text-xs font-black border cursor-pointer"
                      style={{
                        backgroundColor:
                          gameLang === lng ? "var(--ml-primary)" : "var(--ml-bg-elevated)",
                        borderColor:
                          gameLang === lng ? "var(--ml-primary)" : "var(--ml-border)",
                        color:
                          gameLang === lng ? "var(--ml-primary-fg)" : "var(--ml-text)",
                      }}
                    >
                      {lng === "AR" ? "أسئلة عربية" : "English Qs"}
                    </button>
                  ))}
                </div>
              </div>

              <div className="ml-card p-4 space-y-3">
                <div className="text-xs font-black">
                  {isAr ? "🎯 الفئات ومستويات النقاط" : "🎯 Categories & Point Tiers"}
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span style={{ color: "var(--ml-text-muted)" }}>
                    {isAr ? "فئات لكل فريق:" : "Cats/team:"}
                  </span>
                  <div className="flex gap-1">
                    {[1, 2, 3, 4].map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => {
                          setCategoriesPerTeam(n);
                          setTeams((prev) =>
                            prev.map((x) => ({
                              ...x,
                              selectedCategoryIds: x.selectedCategoryIds.slice(0, n),
                            }))
                          );
                        }}
                        className="w-8 h-8 rounded-lg font-black border cursor-pointer"
                        style={{
                          backgroundColor:
                            categoriesPerTeam === n
                              ? "var(--ml-primary)"
                              : "var(--ml-bg-elevated)",
                          borderColor: "var(--ml-border)",
                          color:
                            categoriesPerTeam === n
                              ? "var(--ml-primary-fg)"
                              : "var(--ml-text)",
                        }}
                      >
                        {n}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {ALL_POINT_TIERS.map((tier) => {
                    const active = selectedTiers.includes(tier);
                    return (
                      <button
                        key={tier}
                        type="button"
                        onClick={() => toggleTier(tier)}
                        className="px-2.5 py-1 rounded-lg text-xs font-black border cursor-pointer"
                        style={{
                          backgroundColor: active
                            ? "var(--ml-accent)"
                            : "var(--ml-bg-elevated)",
                          borderColor: active ? "var(--ml-accent)" : "var(--ml-border)",
                          color: active ? "var(--ml-accent-fg)" : "var(--ml-text-muted)",
                        }}
                      >
                        {tier}
                      </button>
                    );
                  })}
                </div>
                <div className="flex gap-1.5 text-[11px]">
                  {(
                    [
                      { id: "ANY_CATEGORY", ar: "أي فئة", en: "Any Cat" },
                      { id: "OWN_CATEGORIES_ONLY", ar: "فئاتك فقط", en: "Own Only" },
                    ] as const
                  ).map((rule) => (
                    <button
                      key={rule.id}
                      type="button"
                      onClick={() => setCategoryPickRule(rule.id)}
                      className="flex-1 py-1.5 rounded-lg font-bold border cursor-pointer"
                      style={{
                        borderColor:
                          categoryPickRule === rule.id
                            ? "var(--ml-primary)"
                            : "var(--ml-border)",
                        color:
                          categoryPickRule === rule.id
                            ? "var(--ml-primary)"
                            : "var(--ml-text-muted)",
                      }}
                    >
                      {isAr ? rule.ar : rule.en}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => setQuestionsPerTier((q) => (q === 2 ? 1 : 2))}
                    className="px-2.5 py-1.5 rounded-lg font-bold border cursor-pointer"
                    style={{ borderColor: "var(--ml-border)", color: "var(--ml-accent)" }}
                  >
                    {questionsPerTier === 2 ? "×2" : "×1"}
                  </button>
                </div>
              </div>

              <div className="ml-card p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-black flex items-center gap-1.5">
                    <Clock className="w-4 h-4" style={{ color: "var(--ml-accent)" }} />
                    {isAr ? "المؤقت والخصم" : "Timer & Risk"}
                  </span>
                  <button
                    type="button"
                    onClick={() => setTimerEnabled((v) => !v)}
                    className="px-2.5 py-1 rounded-lg text-[11px] font-black cursor-pointer"
                    style={{
                      backgroundColor: timerEnabled
                        ? "var(--ml-success)"
                        : "var(--ml-bg-elevated)",
                      color: timerEnabled ? "#fff" : "var(--ml-text-muted)",
                    }}
                  >
                    {timerEnabled ? `${timerSeconds}s ON` : "OFF"}
                  </button>
                </div>

                {timerEnabled && (
                  <div className="flex gap-1.5">
                    {[30, 45, 60, 90].map((sec) => (
                      <button
                        key={sec}
                        type="button"
                        onClick={() => setTimerSeconds(sec)}
                        className="flex-1 py-1 rounded-lg text-xs font-black border cursor-pointer"
                        style={{
                          backgroundColor:
                            timerSeconds === sec
                              ? "var(--ml-primary)"
                              : "var(--ml-bg-elevated)",
                          borderColor: "var(--ml-border)",
                          color:
                            timerSeconds === sec
                              ? "var(--ml-primary-fg)"
                              : "var(--ml-text)",
                        }}
                      >
                        {sec}s
                      </button>
                    ))}
                  </div>
                )}

                <div className="flex items-center justify-between gap-2 pt-2 border-t" style={{ borderColor: "var(--ml-border)" }}>
                  <button
                    type="button"
                    onClick={() => setWrongPenaltyEnabled((v) => !v)}
                    className="flex-1 py-1.5 rounded-lg text-xs font-bold border cursor-pointer inline-flex items-center justify-center gap-1"
                    style={{
                      borderColor: wrongPenaltyEnabled
                        ? "var(--ml-danger)"
                        : "var(--ml-border)",
                      color: wrongPenaltyEnabled
                        ? "var(--ml-danger)"
                        : "var(--ml-text-muted)",
                    }}
                  >
                    <Flame className="w-3.5 h-3.5" />
                    {isAr ? "خصم الخطأ" : "Penalty"} {wrongPenaltyEnabled ? `-${wrongPenaltyPercent}%` : "OFF"}
                  </button>
                  {wrongPenaltyEnabled && (
                    <button
                      type="button"
                      onClick={() => setWrongPenaltyPercent((p) => (p === 100 ? 50 : 100))}
                      className="px-2.5 py-1.5 rounded-lg text-xs font-black border cursor-pointer"
                      style={{ borderColor: "var(--ml-danger)", color: "var(--ml-danger)" }}
                    >
                      {wrongPenaltyPercent}%
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => setAllowNegativeScore((v) => !v)}
                  className="w-full py-1.5 rounded-lg text-xs font-bold border cursor-pointer"
                  style={{
                    borderColor: allowNegativeScore
                      ? "var(--ml-accent)"
                      : "var(--ml-border)",
                    color: allowNegativeScore
                      ? "var(--ml-accent)"
                      : "var(--ml-text-muted)",
                  }}
                >
                  {isAr
                    ? `النقاط السالبة: ${allowNegativeScore ? "مسموحة" : "تتوقف عند 0"}`
                    : `Negative Scores: ${allowNegativeScore ? "Allowed" : "Floor at 0"}`}
                </button>
              </div>
            </div>

            {/* Power-Up Armory */}
            <div className="ml-card p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-lg font-black flex items-center gap-2">
                  <Zap className="w-5 h-5" style={{ color: "var(--ml-accent)" }} />
                  {isAr ? "ترسانة وسائل المساعدة" : "Power-Up Armory"}
                </h2>
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-bold" style={{ color: "var(--ml-text-muted)" }}>
                    {isAr ? "لكل فريق:" : "Per squad:"}
                  </span>
                  {[0, 2, 3, 4, 5].map((cnt) => (
                    <button
                      key={cnt}
                      type="button"
                      onClick={() => {
                        setLifelinesPerTeam(cnt);
                        setTeams((prev) =>
                          prev.map((x) => ({
                            ...x,
                            lifelines: x.lifelines.slice(0, cnt),
                          }))
                        );
                      }}
                      className="w-8 h-8 rounded-lg text-xs font-black border cursor-pointer"
                      style={{
                        backgroundColor:
                          lifelinesPerTeam === cnt
                            ? "var(--ml-primary)"
                            : "var(--ml-bg-elevated)",
                        borderColor: "var(--ml-border)",
                        color:
                          lifelinesPerTeam === cnt
                            ? "var(--ml-primary-fg)"
                            : "var(--ml-text)",
                      }}
                    >
                      {cnt}
                    </button>
                  ))}
                </div>
              </div>

              {lifelinesPerTeam > 0 && (
                <>
                  <div className="flex flex-wrap gap-2">
                    {teams.map((tm) => {
                      const active = activeLifelineTeam?.tempId === tm.tempId;
                      return (
                        <button
                          key={tm.tempId}
                          type="button"
                          onClick={() => setEditingLifelineTeamId(tm.tempId)}
                          className="px-4 py-2 rounded-xl text-xs font-black border-2 flex items-center gap-2 cursor-pointer"
                          style={{
                            borderColor: active ? tm.color : "var(--ml-border)",
                            backgroundColor: active
                              ? `${tm.color}22`
                              : "var(--ml-bg-elevated)",
                          }}
                        >
                          <span>{tm.emblem}</span>
                          <span>{tm.name}</span>
                          <span style={{ color: "var(--ml-accent)" }}>
                            {tm.lifelines.length}/{lifelinesPerTeam}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {activeLifelineTeam && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                      {LIFELINE_LIST.map((lf) => {
                        const disabledByTimer = lf.requiresTimer && !timerEnabled;
                        const selected = activeLifelineTeam.lifelines.includes(lf.id);
                        const atCap =
                          !selected &&
                          activeLifelineTeam.lifelines.length >= lifelinesPerTeam;

                        return (
                          <button
                            key={lf.id}
                            type="button"
                            disabled={disabledByTimer || atCap}
                            onClick={() =>
                              toggleLifelineForTeam(activeLifelineTeam.tempId, lf.id)
                            }
                            className="text-start p-3.5 rounded-2xl border-2 transition-all cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed hover:-translate-y-0.5"
                            style={{
                              backgroundColor: selected
                                ? `${activeLifelineTeam.color}24`
                                : "var(--ml-bg-elevated)",
                              borderColor: selected
                                ? activeLifelineTeam.color
                                : "var(--ml-border)",
                            }}
                          >
                            <div className="flex items-center justify-between gap-2 mb-1">
                              <span className="font-black text-xs">
                                {isAr ? lf.nameAr : lf.nameEn}
                              </span>
                              {selected && (
                                <Check
                                  className="w-4 h-4 shrink-0"
                                  style={{ color: activeLifelineTeam.color }}
                                />
                              )}
                            </div>
                            <p
                              className="text-[11px] leading-snug"
                              style={{ color: "var(--ml-text-muted)" }}
                            >
                              {isAr ? lf.descriptionAr : lf.descriptionEn}
                            </p>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        )}

        {/* ================= STEP 3: CATEGORY DRAFT DECK ================= */}
        {step === 3 && (
          <div className="space-y-5 ml-pop-in">
            {/* Official vs Verified Community Source Toggle */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                {(
                  [
                    { id: "ALL", label: isAr ? "الكل" : "All Sources" },
                    { id: "OFFICIAL", label: isAr ? "🏛️ فئات رسمية" : "🏛️ Official" },
                    { id: "COMMUNITY", label: isAr ? "👥 فئات المجتمع الموثّقة" : "👥 Verified Community" },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setSourceFilter(tab.id)}
                    className="px-3.5 py-1.5 rounded-xl text-xs font-black border cursor-pointer"
                    style={{
                      backgroundColor:
                        sourceFilter === tab.id
                          ? "var(--ml-accent)"
                          : "var(--ml-surface)",
                      borderColor:
                        sourceFilter === tab.id
                          ? "var(--ml-accent)"
                          : "var(--ml-border)",
                      color:
                        sourceFilter === tab.id ? "#0B0F1A" : "var(--ml-text)",
                    }}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setActiveMainFilter("ALL")}
                className="px-4 py-2 rounded-xl text-xs font-black border cursor-pointer"
                style={{
                  backgroundColor:
                    activeMainFilter === "ALL"
                      ? "var(--ml-primary)"
                      : "var(--ml-surface)",
                  borderColor: "var(--ml-border)",
                  color:
                    activeMainFilter === "ALL"
                      ? "var(--ml-primary-fg)"
                      : "var(--ml-text)",
                }}
              >
                {isAr ? "الكل" : "All"}
              </button>
              {catalog.map((main) => (
                <button
                  key={main.id}
                  type="button"
                  onClick={() => setActiveMainFilter(main.id)}
                  className="px-4 py-2 rounded-xl text-xs font-black border cursor-pointer"
                  style={{
                    backgroundColor:
                      activeMainFilter === main.id
                        ? "var(--ml-primary)"
                        : "var(--ml-surface)",
                    borderColor: "var(--ml-border)",
                    color:
                      activeMainFilter === main.id
                        ? "var(--ml-primary-fg)"
                        : "var(--ml-text)",
                  }}
                >
                  {isAr ? main.nameAr : main.nameEn}
                </button>
              ))}
            </div>

            {/* Active Draft Banner */}
            <div
              className="ml-card p-4 flex flex-wrap items-center justify-between gap-3 border-2"
              style={{
                borderColor: teams[pickingTeamIndex]?.color || "var(--ml-primary)",
                background: `linear-gradient(110deg, ${teams[pickingTeamIndex]?.color}22, var(--ml-surface))`,
              }}
            >
              <div className="flex items-center gap-2.5 text-sm font-black">
                <span className="text-xl">{teams[pickingTeamIndex]?.emblem}</span>
                <span>
                  {isAr ? "دور اختيار الفئات:" : "Drafting for:"}{" "}
                  {teams[pickingTeamIndex]?.name}
                </span>
                <span
                  className="text-xs px-2.5 py-0.5 rounded-full"
                  style={{
                    backgroundColor: "var(--ml-bg-elevated)",
                    color: "var(--ml-accent)",
                  }}
                >
                  {teams[pickingTeamIndex]?.selectedCategoryIds.length}/
                  {categoriesPerTeam}
                </span>
              </div>
              <span className="text-xs font-bold" style={{ color: "var(--ml-text-muted)" }}>
                {isAr ? "اضغط على أي كرت لإضافته لتشكيلة الفريق" : "Click cards to draft into squad"}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {visibleSubCats.map((sub) => {
                const ownerTeam = teams.find((tm) =>
                  tm.selectedCategoryIds.includes(sub.id)
                );
                const isOwnedByCurrent =
                  teams[pickingTeamIndex]?.selectedCategoryIds.includes(sub.id);
                const isTakenByOther = Boolean(ownerTeam && !isOwnedByCurrent);
                const coverSrc = resolveMediaUrl(
                  sub.imageUrl || CATEGORY_COVER_BY_SLUG[sub.slug]
                );

                return (
                  <button
                    key={sub.id}
                    type="button"
                    disabled={isTakenByOther}
                    onClick={() => toggleCategoryForActiveTeam(sub.id)}
                    className="ml-card-game overflow-hidden text-start flex flex-col justify-between border-2 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed group"
                    style={{
                      borderColor: ownerTeam ? ownerTeam.color : "var(--ml-border)",
                      boxShadow: ownerTeam
                        ? `0 12px 30px -12px ${ownerTeam.color}77`
                        : "none",
                    }}
                  >
                    {/* Category Artwork / Official Logo Header */}
                    {coverSrc && (() => {
                      const isLogoPng = coverSrc.toLowerCase().endsWith(".png");
                      return (
                        <div
                          className={`relative aspect-[16/9] w-full overflow-hidden ${
                            isLogoPng
                              ? "bg-gradient-to-br from-slate-100 via-white to-slate-200"
                              : "bg-black/30"
                          }`}
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={coverSrc}
                            alt={isAr ? sub.nameAr : sub.nameEn}
                            className={`w-full h-full transition-transform duration-500 group-hover:scale-105 ${
                              isLogoPng ? "object-contain p-5 pb-11" : "object-cover"
                            }`}
                          />
                          <div
                            className={`absolute inset-0 ${
                              isLogoPng
                                ? "bg-gradient-to-t from-black/80 via-transparent to-transparent"
                                : "bg-gradient-to-t from-black/80 via-black/25 to-transparent"
                            }`}
                          />
                          <span
                            className="absolute top-2.5 end-2.5 text-xs font-black px-2.5 py-0.5 rounded-lg backdrop-blur-md"
                            style={{
                              backgroundColor: "rgba(10, 12, 22, 0.78)",
                              color: "var(--ml-accent)",
                            }}
                          >
                            {(() => {
                              const g = Math.floor(sub.questionCount / 12);
                              if (isAr) {
                                if (g === 1) return "لعبة واحدة";
                                if (g === 2) return "لعبتان";
                                if (g >= 3 && g <= 10) return `${g} ألعاب`;
                                return `${g} لعبة`;
                              }
                              return `${g} ${g === 1 ? "Game" : "Games"}`;
                            })()}
                          </span>
                          <h3 className="absolute bottom-2.5 start-3.5 end-3.5 font-black text-base text-white drop-shadow-md">
                            {isAr ? sub.nameAr : sub.nameEn}
                          </h3>
                        </div>
                      );
                    })()}

                    <div className="p-4 flex-1 flex flex-col justify-between gap-3 w-full">
                      <div className="space-y-1.5">
                        {!coverSrc && (
                          <div className="flex items-center justify-between gap-2">
                            <h3 className="font-black text-base">
                              {isAr ? sub.nameAr : sub.nameEn}
                            </h3>
                            <span
                              className="text-xs font-black px-2.5 py-0.5 rounded-lg"
                              style={{
                                backgroundColor: "var(--ml-bg-elevated)",
                                color: "var(--ml-accent)",
                              }}
                            >
                              {(() => {
                                const g = Math.floor(sub.questionCount / 12);
                                if (isAr) {
                                  if (g === 1) return "لعبة واحدة";
                                  if (g === 2) return "لعبتان";
                                  if (g >= 3 && g <= 10) return `${g} ألعاب`;
                                  return `${g} لعبة`;
                                }
                                return `${g} ${g === 1 ? "Game" : "Games"}`;
                              })()}
                            </span>
                          </div>
                        )}
                        <p className="text-xs" style={{ color: "var(--ml-text-muted)" }}>
                          {isAr ? sub.descriptionAr : sub.descriptionEn}
                        </p>
                      </div>

                      <div className="flex items-center justify-between pt-2">
                        {sub.isCommunity ? (
                          <span
                            className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full"
                            style={{
                              backgroundColor:
                                "color-mix(in srgb, var(--ml-accent) 18%, transparent)",
                              color: "var(--ml-accent)",
                            }}
                          >
                            ✓ {isAr ? "مجتمع موثّق" : "Verified Community"}
                          </span>
                        ) : (
                          <span
                            className="text-[10px] font-bold"
                            style={{ color: "var(--ml-success)" }}
                          >
                            🏛️ {isAr ? "فئة رسمية" : "Official"}
                          </span>
                        )}

                        {ownerTeam && (
                          <span
                            className="text-[11px] font-black px-2.5 py-0.5 rounded-full text-white"
                            style={{ backgroundColor: ownerTeam.color }}
                          >
                            {ownerTeam.emblem} {ownerTeam.name}
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Bottom Draft Dock */}
            <div className="ml-card p-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {teams.map((team, idx) => (
                  <div
                    key={team.tempId}
                    onClick={() => setPickingTeamIndex(idx)}
                    className="ml-card-elevated p-3 space-y-2 cursor-pointer border-2"
                    style={{
                      borderColor:
                        pickingTeamIndex === idx ? team.color : "var(--ml-border)",
                    }}
                  >
                    <div className="flex items-center justify-between text-xs font-black">
                      <span>
                        {team.emblem} {team.name}
                      </span>
                      <span style={{ color: "var(--ml-accent)" }}>
                        {team.selectedCategoryIds.length}/{categoriesPerTeam}
                      </span>
                    </div>
                    <div className="space-y-1">
                      {Array.from({ length: categoriesPerTeam }).map((_, sIdx) => {
                        const cId = team.selectedCategoryIds[sIdx];
                        const obj = allSubCats.find((s) => s.id === cId);
                        return (
                          <div
                            key={sIdx}
                            className="h-8 px-2.5 rounded-lg border flex items-center justify-between text-[11px]"
                            style={{
                              backgroundColor: obj
                                ? `${team.color}20`
                                : "var(--ml-surface)",
                              borderColor: obj ? team.color : "var(--ml-border)",
                            }}
                          >
                            <span className="truncate font-bold">
                              {obj ? (isAr ? obj.nameAr : obj.nameEn) : "—"}
                            </span>
                            {obj && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setTeams((prev) =>
                                    prev.map((x) =>
                                      x.tempId === team.tempId
                                        ? {
                                            ...x,
                                            selectedCategoryIds:
                                              x.selectedCategoryIds.filter(
                                                (id) => id !== cId
                                              ),
                                          }
                                        : x
                                    )
                                  );
                                }}
                                className="cursor-pointer"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ================= STEP 4: ESPORTS VS LAUNCH POSTER ================= */}
        {step === 4 && (
          <div className="ml-card p-8 max-w-4xl mx-auto space-y-7 ml-pop-in border-2" style={{ borderColor: "var(--ml-primary)" }}>
            <div className="text-center space-y-2">
              <span
                className="inline-flex items-center gap-1.5 text-xs font-black px-3.5 py-1 rounded-full"
                style={{
                  backgroundColor:
                    "color-mix(in srgb, var(--ml-primary) 18%, transparent)",
                  color: "var(--ml-primary)",
                }}
              >
                <Sparkles className="w-3.5 h-3.5" />
                {playMode === "ONLINE"
                  ? isAr
                    ? "غرفة أونلاين مباشرة"
                    : "LIVE ONLINE SHOWDOWN"
                  : isAr
                    ? "سهرة الشاشة الواحدة"
                    : "SHARED-SCREEN SHOWDOWN"}
              </span>
              <h2 className="text-3xl font-black">
                {gameName.trim() || (isAr ? "تحدي MindLoop" : "MindLoop Showdown")}
              </h2>
            </div>

            {/* VS Squad Poster Strip */}
            <div className="flex flex-wrap items-center justify-center gap-4">
              {teams.map((tm, idx) => (
                <div key={tm.tempId} className="flex items-center gap-4">
                  <div
                    className="rounded-2xl px-6 py-4 border-2 text-center min-w-[155px]"
                    style={{
                      borderColor: tm.color,
                      background: `linear-gradient(145deg, ${tm.color}28, var(--ml-bg-elevated))`,
                    }}
                  >
                    <div className="text-3xl mb-1">{tm.emblem}</div>
                    <div className="font-black text-base">{tm.name}</div>
                    <div className="text-[11px] mt-1" style={{ color: "var(--ml-text-muted)" }}>
                      {tm.lifelines.length} {isAr ? "وسائل مساعدة" : "power-ups"}
                    </div>
                  </div>
                  {idx < teams.length - 1 && (
                    <span className="text-xl font-black ml-text-gradient">VS</span>
                  )}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
              <div className="ml-card-elevated p-3">
                <div className="font-black text-sm" style={{ color: "var(--ml-accent)" }}>
                  {selectedTiers.join(" • ")}
                </div>
                <div className="text-[11px]" style={{ color: "var(--ml-text-muted)" }}>
                  {isAr ? "النقاط" : "Tiers"}
                </div>
              </div>
              <div className="ml-card-elevated p-3">
                <div className="font-black text-sm" style={{ color: "var(--ml-success)" }}>
                  {timerEnabled ? `${timerSeconds}s` : isAr ? "مفتوح" : "OFF"}
                </div>
                <div className="text-[11px]" style={{ color: "var(--ml-text-muted)" }}>
                  {isAr ? "المؤقت" : "Timer"}
                </div>
              </div>
              <div className="ml-card-elevated p-3">
                <div className="font-black text-sm">
                  {wrongPenaltyEnabled ? `-${wrongPenaltyPercent}%` : "0"}
                </div>
                <div className="text-[11px]" style={{ color: "var(--ml-text-muted)" }}>
                  {isAr ? "خصم الخطأ" : "Penalty"}
                </div>
              </div>
              <div className="ml-card-elevated p-3">
                <div className="font-black text-sm flex items-center justify-center gap-1" style={{ color: "var(--ml-primary)" }}>
                  <Shield className="w-4 h-4" />
                  {categoryPickRule === "ANY_CATEGORY"
                    ? isAr
                      ? "مفتوح"
                      : "Open"
                    : isAr
                      ? "فئاتك"
                      : "Own"}
                </div>
                <div className="text-[11px]" style={{ color: "var(--ml-text-muted)" }}>
                  {isAr ? "الاختيار" : "Picking"}
                </div>
              </div>
            </div>

            {errorMsg && (
              <p className="text-sm font-bold text-center" style={{ color: "var(--ml-danger)" }}>
                {errorMsg}
              </p>
            )}

            <div className="flex justify-center pt-2">
              <button
                type="button"
                disabled={creating}
                onClick={() => void handleStartGame()}
                className="ml-btn-primary px-12 py-4 text-lg inline-flex items-center gap-2.5 cursor-pointer"
              >
                <Rocket className="w-6 h-6" />
                {creating
                  ? isAr
                    ? "جاري فتح الساحة..."
                    : "Launching..."
                  : isAr
                    ? "ابدأ التحدي الآن!"
                    : "Launch Showdown!"}
              </button>
            </div>
          </div>
        )}

        {/* Step Navigation */}
        <div className="flex items-center justify-between pt-2">
          <button
            type="button"
            disabled={step === 1}
            onClick={() => setStep((s) => (s > 1 ? ((s - 1) as 1 | 2 | 3 | 4) : s))}
            className="ml-btn-secondary px-5 py-2.5 text-sm inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
          >
            {isAr ? <ArrowRight className="w-4 h-4" /> : <ArrowLeft className="w-4 h-4" />}
            {isAr ? "السابق" : "Back"}
          </button>

          {step < 4 && (
            <button
              type="button"
              disabled={step === 3 && !allTeamsFilledCategories}
              onClick={() => setStep((s) => (s < 4 ? ((s + 1) as 1 | 2 | 3 | 4) : s))}
              className="ml-btn-primary px-7 py-2.5 text-sm inline-flex items-center gap-1.5 cursor-pointer"
            >
              {isAr ? "التالي" : "Next"}
              {isAr ? <ArrowLeft className="w-4 h-4" /> : <ArrowRight className="w-4 h-4" />}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
