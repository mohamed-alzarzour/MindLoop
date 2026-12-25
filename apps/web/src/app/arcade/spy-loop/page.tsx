"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Clock,
  Eye,
  QrCode,
  Rocket,
  ShieldAlert,
  Users,
} from "lucide-react";
import type { SpyLoopCategoryId } from "@mindloop/shared";
import { useApp } from "@/providers/AppProvider";
import { ApiError, apiFetch } from "@/lib/api";

const CATEGORY_OPTIONS: Array<{
  id: "ALL" | SpyLoopCategoryId;
  emoji: string;
  ar: string;
  en: string;
}> = [
  { id: "ALL", emoji: "🎲", ar: "عشوائي (كل التصنيفات)", en: "Random (All)" },
  { id: "food", emoji: "🍔", ar: "أكلات ومشروبات", en: "Food & Drinks" },
  { id: "animals", emoji: "🦁", ar: "حيوانات", en: "Animals" },
  { id: "places", emoji: "🏖️", ar: "أماكن ومعالم", en: "Places" },
  { id: "objects", emoji: "📱", ar: "أشياء يومية", en: "Objects" },
  { id: "sports", emoji: "⚽", ar: "رياضات وألعاب", en: "Sports" },
  { id: "countries", emoji: "🌍", ar: "دول ومدن", en: "Countries" },
  { id: "jobs", emoji: "👨‍⚕️", ar: "مهن ووظائف", en: "Jobs" },
];

export default function SpyLoopSetupPage() {
  const router = useRouter();
  const { locale, user, authLoading } = useApp();
  const isAr = locale === "ar";

  const [name, setName] = useState(
    isAr ? "سهرة برا السالفة" : "Spy / Imposter Night"
  );
  const [language, setLanguage] = useState<"AR" | "EN">(
    locale === "en" ? "EN" : "AR"
  );
  const [categoryId, setCategoryId] = useState<"ALL" | SpyLoopCategoryId>("ALL");
  const [totalRounds, setTotalRounds] = useState(5);
  const [spyCount, setSpyCount] = useState<1 | 2>(1);
  const [discussionSeconds, setDiscussionSeconds] = useState(120);
  const [showCategoryToSpy, setShowCategoryToSpy] = useState(true);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (authLoading) return null;

  if (!user) {
    return (
      <div className="ml-arena-bg min-h-[calc(100vh-4rem)] flex items-center justify-center p-4">
        <div className="ml-card p-8 max-w-md w-full text-center space-y-5 ml-pop-in">
          <div className="w-full aspect-[16/9] rounded-2xl overflow-hidden border shadow-md" style={{ borderColor: "var(--ml-border)" }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/images/games/spy-loop.jpg" alt="Spy Loop" className="w-full h-full object-cover" />
          </div>
          <h1 className="text-xl font-black">
            {isAr
              ? "سجّل دخولك لإنشاء سهرة «برا السالفة»"
              : "Sign in to host Spy Loop"}
          </h1>
          <p className="text-xs" style={{ color: "var(--ml-text-muted)" }}>
            {isAr
              ? "الهوست فقط يحتاج حساباً — وكل اللاعبين يدخلون فوراً بـ QR واحد على الشاشة!"
              : "Only the host needs an account — everyone joins via one TV QR scan!"}
          </p>
          <div className="flex justify-center gap-3">
            <Link href="/login" className="ml-btn-primary px-6 py-2.5 text-sm">
              {isAr ? "تسجيل الدخول" : "Sign In"}
            </Link>
            <Link href="/join" className="ml-btn-secondary px-5 py-2.5 text-sm">
              {isAr ? "انضم بكود" : "Join Room"}
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const handleLaunch = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setCreating(true);
    try {
      const res = await apiFetch<{ room: { roomCode: string } }>(
        "/api/arcade/spy-loop/rooms",
        {
          method: "POST",
          body: JSON.stringify({
            name: name.trim() || "سهرة برا السالفة",
            language,
            categoryId,
            totalRounds,
            spyCount,
            discussionSeconds,
            voteSeconds: 35,
            spyGuessSeconds: 25,
            showCategoryToSpy,
          }),
        }
      );
      router.push(`/arcade/spy-loop/tv/${res.room.roomCode}`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to create room");
      setCreating(false);
    }
  };

  return (
    <div className="ml-arena-bg min-h-[calc(100vh-4rem)] py-8 px-4 sm:px-6">
      <form
        onSubmit={handleLaunch}
        className="max-w-4xl mx-auto space-y-6 ml-pop-in"
      >
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="w-24 h-16 rounded-2xl overflow-hidden shadow-lg border shrink-0" style={{ borderColor: "#EF4444" }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/images/games/spy-loop.jpg" alt="Spy Loop" className="w-full h-full object-cover" />
            </div>
            <div>
              <span
                className="text-xs font-black inline-flex items-center gap-1"
                style={{ color: "#F87171" }}
              >
                <QrCode className="w-3.5 h-3.5" />
                {isAr
                  ? "QR واحد على الشاشة • 3 إلى 12 لاعباً"
                  : "One TV QR • 3 to 12 Players"}
              </span>
              <h1 className="text-2xl sm:text-3xl font-black">
                {isAr
                  ? "إعداد سهرة «برا السالفة / الجاسوس»"
                  : "Setup Spy / Imposter Loop"}
              </h1>
            </div>
          </div>

          <Link href="/arcade" className="ml-btn-secondary px-4 py-2 text-xs">
            {isAr ? "← صالة الألعاب" : "← Party Hub"}
          </Link>
        </div>

        {/* How it works cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div className="ml-card p-4 space-y-1">
            <div className="font-black text-sky-400">
              🤫 1. {isAr ? "كلمة سرية على الجوال" : "Secret Phone Role"}
            </div>
            <p style={{ color: "var(--ml-text-muted)" }}>
              {isAr
                ? "الكل تصله نفس الكلمة السرية على جواله إلا «الجاسوس» — لا يرى الكلمة!"
                : "Everyone gets the secret word privately on their phone EXCEPT the Spy!"}
            </p>
          </div>
          <div className="ml-card p-4 space-y-1">
            <div className="font-black text-amber-400">
              🗳️ 2. {isAr ? "اسألوا وصوّتوا (+100)" : "Interrogate & Vote (+100)"}
            </div>
            <p style={{ color: "var(--ml-text-muted)" }}>
              {isAr
                ? "أسئلة ذكية بينكم بدون فضح الكلمة! كل من يصوّت للجاسوس الصح يكسب +100 نقطة."
                : "Ask clever questions without giving the word away! Voting the Spy earns +100."}
            </p>
          </div>
          <div className="ml-card p-4 space-y-1">
            <div className="font-black text-rose-400">
              🎯 3. {isAr ? "تخمين الجاسوس (+150)" : "Spy Final Shot (+150)"}
            </div>
            <p style={{ color: "var(--ml-text-muted)" }}>
              {isAr
                ? "حتى لو انكشف الجاسوس، عنده فرصة أخيرة يختار الكلمة من بين 8 خيارات ليكسب +150!"
                : "Even if caught, the Spy gets 1 last shot to pick the word out of 8 choices for +150!"}
            </p>
          </div>
        </div>

        {/* Category Picker */}
        <div className="ml-card p-5 space-y-3">
          <div className="text-xs font-black">
            🗂️ {isAr ? "اختر تصنيف الكلمات:" : "Select Word Category:"}
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {CATEGORY_OPTIONS.map((c) => {
              const active = categoryId === c.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setCategoryId(c.id)}
                  className="p-3 rounded-xl border-2 text-xs font-black flex items-center gap-2 transition cursor-pointer"
                  style={{
                    backgroundColor: active
                      ? "color-mix(in srgb, #EF4444 18%, var(--ml-surface))"
                      : "var(--ml-bg-elevated)",
                    borderColor: active ? "#EF4444" : "var(--ml-border)",
                  }}
                >
                  <span className="text-lg">{c.emoji}</span>
                  <span className="truncate">{isAr ? c.ar : c.en}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="ml-card p-5 space-y-3">
            <label className="text-xs font-black block">
              {isAr ? "🏷️ اسم السهرة ولغة الكلمات" : "🏷️ Room Name & Language"}
            </label>
            <input
              required
              className="ml-input font-bold"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            <div className="flex gap-2">
              {(["AR", "EN"] as const).map((lng) => (
                <button
                  key={lng}
                  type="button"
                  onClick={() => setLanguage(lng)}
                  className="flex-1 py-2 rounded-xl text-xs font-black border-2 cursor-pointer"
                  style={{
                    backgroundColor:
                      language === lng
                        ? "var(--ml-primary)"
                        : "var(--ml-bg-elevated)",
                    borderColor:
                      language === lng ? "var(--ml-primary)" : "var(--ml-border)",
                    color:
                      language === lng ? "var(--ml-primary-fg)" : "var(--ml-text)",
                  }}
                >
                  {lng === "AR" ? "كلمات عربية (112 كلمة)" : "English Words (112)"}
                </button>
              ))}
            </div>
          </div>

          <div className="ml-card p-5 space-y-3">
            <div className="text-xs font-black flex items-center gap-1.5">
              <Clock className="w-4 h-4 text-rose-400" />
              {isAr ? "الجولات، الجواسيس، والوقت" : "Rounds, Spies & Timer"}
            </div>

            <div className="flex items-center justify-between text-xs">
              <span style={{ color: "var(--ml-text-muted)" }}>
                {isAr ? "عدد الجولات:" : "Rounds:"}
              </span>
              <div className="flex gap-1.5">
                {[3, 5, 7, 10].map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setTotalRounds(r)}
                    className="px-3 py-1.5 rounded-lg font-black border cursor-pointer"
                    style={{
                      backgroundColor:
                        totalRounds === r ? "#EF4444" : "var(--ml-bg-elevated)",
                      borderColor: "var(--ml-border)",
                      color: totalRounds === r ? "#fff" : "var(--ml-text)",
                    }}
                  >
                    {r}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between text-xs">
              <span
                className="inline-flex items-center gap-1"
                style={{ color: "var(--ml-text-muted)" }}
              >
                <Users className="w-3.5 h-3.5" />
                {isAr ? "عدد الجواسيس:" : "Spies:"}
              </span>
              <div className="flex gap-1.5">
                {([1, 2] as const).map((cnt) => (
                  <button
                    key={cnt}
                    type="button"
                    onClick={() => setSpyCount(cnt)}
                    className="px-3 py-1.5 rounded-lg font-black border cursor-pointer"
                    style={{
                      backgroundColor:
                        spyCount === cnt ? "#EF4444" : "var(--ml-bg-elevated)",
                      borderColor: "var(--ml-border)",
                      color: spyCount === cnt ? "#fff" : "var(--ml-text)",
                    }}
                  >
                    {cnt === 1
                      ? isAr
                        ? "1 جاسوس"
                        : "1 Spy"
                      : isAr
                        ? "2 (لـ 6+ لاعبين)"
                        : "2 (6+ players)"}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between text-xs">
              <span style={{ color: "var(--ml-text-muted)" }}>
                {isAr ? "وقت النقاش والأسئلة:" : "Discussion time:"}
              </span>
              <div className="flex gap-1.5">
                {[90, 120, 180, 240].map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setDiscussionSeconds(s)}
                    className="px-2.5 py-1.5 rounded-lg font-black border cursor-pointer"
                    style={{
                      backgroundColor:
                        discussionSeconds === s
                          ? "var(--ml-accent)"
                          : "var(--ml-bg-elevated)",
                      borderColor: "var(--ml-border)",
                      color:
                        discussionSeconds === s ? "#0E111D" : "var(--ml-text)",
                    }}
                  >
                    {s}s
                  </button>
                ))}
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs font-bold cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={showCategoryToSpy}
                onChange={(e) => setShowCategoryToSpy(e.target.checked)}
                className="w-4 h-4 accent-[#EF4444]"
              />
              <Eye className="w-3.5 h-3.5 text-amber-400" />
              <span>
                {isAr
                  ? "إظهار اسم التصنيف للجاسوس (مثلاً: أكلات) لمساعدته على التمويه"
                  : "Show category hint to the Spy (e.g. Food) so they can bluff"}
              </span>
            </label>
          </div>
        </div>

        {error && (
          <div
            className="p-4 rounded-2xl border text-xs font-bold flex items-center gap-2"
            style={{ borderColor: "var(--ml-danger)", color: "var(--ml-danger)" }}
          >
            <ShieldAlert className="w-4 h-4" />
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={creating}
          className="ml-btn-primary w-full py-4 text-lg inline-flex items-center justify-center gap-3 cursor-pointer"
        >
          <Rocket className="w-6 h-6" />
          {creating
            ? isAr
              ? "جاري فتح شاشة برا السالفة..."
              : "Launching Spy Loop TV..."
            : isAr
              ? "افتح شاشة «برا السالفة» والـ QR!"
              : "Launch Spy Loop Big Screen!"}
        </button>
      </form>
    </div>
  );
}
