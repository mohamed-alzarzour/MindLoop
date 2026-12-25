"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Clock,
  QrCode,
  Rocket,
  ShieldAlert,
  Sparkles,
} from "lucide-react";
import { useApp } from "@/providers/AppProvider";
import { ApiError, apiFetch } from "@/lib/api";

export default function BluffLoopSetupPage() {
  const router = useRouter();
  const { locale, user, authLoading } = useApp();
  const isAr = locale === "ar";

  const [name, setName] = useState(
    isAr ? "سهرة الفخ والكذّاب" : "Bluff Loop Night"
  );
  const [language, setLanguage] = useState<"AR" | "EN">(
    locale === "en" ? "EN" : "AR"
  );
  const [totalRounds, setTotalRounds] = useState(5);
  const [writeSeconds, setWriteSeconds] = useState(45);
  const [voteSeconds, setVoteSeconds] = useState(30);
  const [doubleFinalRound, setDoubleFinalRound] = useState(true);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (authLoading) return null;

  if (!user) {
    return (
      <div className="ml-arena-bg min-h-[calc(100vh-4rem)] flex items-center justify-center p-4">
        <div className="ml-card p-8 max-w-md w-full text-center space-y-5 ml-pop-in">
          <div className="w-full aspect-[16/9] rounded-2xl overflow-hidden border shadow-md" style={{ borderColor: "var(--ml-border)" }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/images/games/bluff-loop.jpg" alt="Bluff Loop" className="w-full h-full object-cover" />
          </div>
          <h1 className="text-xl font-black">
            {isAr
              ? "سجّل دخولك لإنشاء سهرة الفخ والكذّاب"
              : "Sign in to host Bluff Loop"}
          </h1>
          <p className="text-xs" style={{ color: "var(--ml-text-muted)" }}>
            {isAr
              ? "المنشئ فقط يحتاج حساباً — أما كل الأصدقاء يدخلون بـ QR واحد على الشاشة!"
              : "Only the host needs an account — all friends join with one TV QR scan!"}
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
        "/api/arcade/bluff-loop/rooms",
        {
          method: "POST",
          body: JSON.stringify({
            name: name.trim() || "سهرة الفخ والكذّاب",
            language,
            totalRounds,
            writeSeconds,
            voteSeconds,
            doubleFinalRound,
          }),
        }
      );
      router.push(`/arcade/bluff-loop/tv/${res.room.roomCode}`);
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
            <div className="w-24 h-16 rounded-2xl overflow-hidden shadow-lg border shrink-0" style={{ borderColor: "#EC4899" }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/images/games/bluff-loop.jpg" alt="Bluff Loop" className="w-full h-full object-cover" />
            </div>
            <div>
              <span
                className="text-xs font-black inline-flex items-center gap-1"
                style={{ color: "#F472B6" }}
              >
                <QrCode className="w-3.5 h-3.5" />
                {isAr
                  ? "QR واحد على الشاشة • 2 إلى 10 لاعبين"
                  : "One TV QR • 2 to 10 Players"}
              </span>
              <h1 className="text-2xl sm:text-3xl font-black">
                {isAr ? "إعداد سهرة «الفخ / الكذّاب»" : "Setup Bluff Loop Party"}
              </h1>
            </div>
          </div>

          <Link href="/arcade" className="ml-btn-secondary px-4 py-2 text-xs">
            {isAr ? "← صالة الألعاب" : "← Party Hub"}
          </Link>
        </div>

        {/* Scoring Preview */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div className="ml-card p-4 space-y-1">
            <div className="font-black text-pink-400">✍️ 1. {isAr ? "اخترع كذبة" : "Write a Bluff"}</div>
            <p style={{ color: "var(--ml-text-muted)" }}>
              {isAr
                ? "اكتب إجابة كاذبة ومقنعة للفراغ في الحقيقة الغريبة (أو استعن بزر اقتراح كذبة!)."
                : "Write a believable lie for the blank (or tap Suggest Decoy if stuck!)."}
            </p>
          </div>
          <div className="ml-card p-4 space-y-1">
            <div className="font-black text-emerald-400">✅ 2. {isAr ? "اكشف الحقيقة (+500)" : "Find Truth (+500)"}</div>
            <p style={{ color: "var(--ml-text-muted)" }}>
              {isAr
                ? "تظهر كذبات الجميع مخلوطة مع الحقيقة — إذا صدت الحقيقة تكسب +500 نقطة!"
                : "All lies are shuffled with the real truth — spot the truth for +500 pts!"}
            </p>
          </div>
          <div className="ml-card p-4 space-y-1">
            <div className="font-black text-amber-400">🎭 3. {isAr ? "خداع الأصدقاء (+250)" : "Fool Friends (+250)"}</div>
            <p style={{ color: "var(--ml-text-muted)" }}>
              {isAr
                ? "عن كل صديق يقع في فخك ويختار كذبتك تكسب +250 نقطة — وتتدبّل 2× في الجولة الأخيرة!"
                : "Earn +250 pts for every friend fooled by your lie — doubled 2× in the final round!"}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="ml-card p-5 space-y-3">
            <label className="text-xs font-black block">
              {isAr ? "🏷️ اسم السهرة ولغة الحقائق" : "🏷️ Room Name & Language"}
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
                  {lng === "AR" ? "حقائق عربية (30 حقيقة)" : "English Facts (20)"}
                </button>
              ))}
            </div>
          </div>

          <div className="ml-card p-5 space-y-3">
            <div className="text-xs font-black flex items-center gap-1.5">
              <Clock className="w-4 h-4" style={{ color: "var(--ml-accent)" }} />
              {isAr ? "الجولات والمؤقت" : "Rounds & Timers"}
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
                        totalRounds === r
                          ? "var(--ml-primary)"
                          : "var(--ml-bg-elevated)",
                      borderColor: "var(--ml-border)",
                      color:
                        totalRounds === r ? "var(--ml-primary-fg)" : "var(--ml-text)",
                    }}
                  >
                    {r}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between text-xs">
              <span style={{ color: "var(--ml-text-muted)" }}>
                {isAr ? "وقت كتابة الكذبة:" : "Write time:"}
              </span>
              <div className="flex gap-1.5">
                {[30, 45, 60, 90].map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setWriteSeconds(s)}
                    className="px-2.5 py-1.5 rounded-lg font-black border cursor-pointer"
                    style={{
                      backgroundColor:
                        writeSeconds === s
                          ? "var(--ml-accent)"
                          : "var(--ml-bg-elevated)",
                      borderColor: "var(--ml-border)",
                      color: writeSeconds === s ? "#0E111D" : "var(--ml-text)",
                    }}
                  >
                    {s}s
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between text-xs">
              <span style={{ color: "var(--ml-text-muted)" }}>
                {isAr ? "وقت التصويت:" : "Vote time:"}
              </span>
              <div className="flex gap-1.5">
                {[20, 30, 45].map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setVoteSeconds(s)}
                    className="px-2.5 py-1.5 rounded-lg font-black border cursor-pointer"
                    style={{
                      backgroundColor:
                        voteSeconds === s ? "#EC4899" : "var(--ml-bg-elevated)",
                      borderColor: "var(--ml-border)",
                      color: voteSeconds === s ? "#fff" : "var(--ml-text)",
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
                checked={doubleFinalRound}
                onChange={(e) => setDoubleFinalRound(e.target.checked)}
                className="w-4 h-4 accent-[#EC4899]"
              />
              <Sparkles className="w-3.5 h-3.5 text-amber-400" />
              <span>
                {isAr
                  ? "مضاعفة النقاط 2× في الجولة الأخيرة!"
                  : "Double Points (2×) on Final Round!"}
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
              ? "جاري فتح شاشة الفخ والكذّاب..."
              : "Launching Bluff Loop TV..."
            : isAr
              ? "افتح شاشة الفخ والكذّاب والـ QR!"
              : "Launch Bluff Loop Big Screen!"}
        </button>
      </form>
    </div>
  );
}
