"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Clock,
  Crown,
  Flame,
  QrCode,
  Rocket,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import { useApp } from "@/providers/AppProvider";
import { ApiError, apiFetch } from "@/lib/api";

export default function MillionaireSetupPage() {
  const router = useRouter();
  const { locale, user, authLoading } = useApp();
  const isAr = locale === "ar";

  const [name, setName] = useState(
    isAr ? "سهرة من سيربح المليون" : "Millionaire Arena Night"
  );
  const [language, setLanguage] = useState<"AR" | "EN">(
    locale === "en" ? "EN" : "AR"
  );
  const [mode, setMode] = useState<"SURVIVAL" | "PARTY_POINTS">("SURVIVAL");
  const [totalQuestions, setTotalQuestions] = useState<9 | 12 | 15>(12);
  const [questionSeconds, setQuestionSeconds] = useState(25);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (authLoading) return null;

  if (!user) {
    return (
      <div className="ml-arena-bg min-h-[calc(100vh-4rem)] flex items-center justify-center p-4">
        <div className="ml-card p-8 max-w-md w-full text-center space-y-5 ml-pop-in">
          <div className="w-full aspect-[16/9] rounded-2xl overflow-hidden border shadow-md" style={{ borderColor: "var(--ml-border)" }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/images/games/millionaire.jpg" alt="Millionaire Arena" className="w-full h-full object-cover" />
          </div>
          <h1 className="text-xl font-black">
            {isAr
              ? "سجّل دخولك لإنشاء مسابقة من سيربح المليون"
              : "Sign in to host Millionaire Arena"}
          </h1>
          <p className="text-xs" style={{ color: "var(--ml-text-muted)" }}>
            {isAr
              ? "الهوست فقط يحتاج حساباً — وكل المتسابقين يدخلون فوراً بمسح QR واحد!"
              : "Only the host needs an account — all contestants join via one TV QR scan!"}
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
        "/api/arcade/millionaire/rooms",
        {
          method: "POST",
          body: JSON.stringify({
            name: name.trim() || "سهرة من سيربح المليون",
            language,
            mode,
            totalQuestions,
            questionSeconds,
          }),
        }
      );
      router.push(`/arcade/millionaire/tv/${res.room.roomCode}`);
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
            <div className="w-24 h-16 rounded-2xl overflow-hidden shadow-lg border shrink-0" style={{ borderColor: "#F59E0B" }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/images/games/millionaire.jpg" alt="Millionaire Arena" className="w-full h-full object-cover" />
            </div>
            <div>
              <span
                className="text-xs font-black inline-flex items-center gap-1"
                style={{ color: "#FBBF24" }}
              >
                <QrCode className="w-3.5 h-3.5" />
                {isAr
                  ? "QR واحد على الشاشة • حتى 12 متسابقاً"
                  : "One TV QR • Up to 12 Contestants"}
              </span>
              <h1 className="text-2xl sm:text-3xl font-black">
                {isAr
                  ? "إعداد «من سيربح المليون الجماعي»"
                  : "Setup Millionaire Arena"}
              </h1>
            </div>
          </div>

          <Link href="/arcade" className="ml-btn-secondary px-4 py-2 text-xs">
            {isAr ? "← صالة الألعاب" : "← Party Hub"}
          </Link>
        </div>

        {/* Lifelines Overview */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div className="ml-card p-4 space-y-1">
            <div className="font-black text-amber-400">
              ✂️ 50:50 — {isAr ? "حذف إجابتين" : "Eliminate Two"}
            </div>
            <p style={{ color: "var(--ml-text-muted)" }}>
              {isAr
                ? "يحذف إجابتين خاطئتين على جوالك وحدك دون أن يراهما باقي المتسابقين!"
                : "Removes 2 wrong answers privately on your phone only!"}
            </p>
          </div>
          <div className="ml-card p-4 space-y-1">
            <div className="font-black text-sky-400">
              📊 {isAr ? "رأي الجمهور" : "Ask Audience"}
            </div>
            <p style={{ color: "var(--ml-text-muted)" }}>
              {isAr
                ? "يعرض لك نسب تصويت الجمهور المباشرة على الخيارات الأربعة بحسب صعوبة السؤال."
                : "Shows a live audience poll chart tailored to the question's difficulty."}
            </p>
          </div>
          <div className="ml-card p-4 space-y-1">
            <div className="font-black text-emerald-400">
              📞 {isAr ? "اتصال بصديق" : "Phone a Friend"}
            </div>
            <p style={{ color: "var(--ml-text-muted)" }}>
              {isAr
                ? "يعطيك تلميحاً ذكياً من «صديقك العبقري» يساعدك على استنتاج الإجابة الصح!"
                : "Calls your genius friend for a sharp private hint on your phone!"}
            </p>
          </div>
        </div>

        {/* Mode Selector */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <button
            type="button"
            onClick={() => setMode("SURVIVAL")}
            className="ml-card p-5 text-start border-2 transition cursor-pointer space-y-2"
            style={{
              borderColor: mode === "SURVIVAL" ? "#F59E0B" : "var(--ml-border)",
              backgroundColor:
                mode === "SURVIVAL"
                  ? "color-mix(in srgb, #F59E0B 12%, var(--ml-surface))"
                  : "var(--ml-surface)",
            }}
          >
            <div className="flex items-center justify-between">
              <span className="font-black text-base flex items-center gap-2">
                <Flame className="w-5 h-5 text-amber-400" />
                {isAr ? "التحدي الكلاسيكي (البقاء والانسحاب)" : "Classic Survival Mode"}
              </span>
              <span className="text-[11px] font-black px-2.5 py-0.5 rounded-full bg-amber-500/20 text-amber-300">
                {isAr ? "حماسي!" : "DRAMATIC"}
              </span>
            </div>
            <p className="text-xs leading-relaxed" style={{ color: "var(--ml-text-muted)" }}>
              {isAr
                ? "خطأ واحد يُخرجك ويعيدك لآخر محطة آمنة ($5,000 أو $100,000)! أو يمكنك الضغط على «انسحب بالمبلغ» قبل أي سؤال لتضمن ربحك!"
                : "One mistake drops you to your last Safe Haven — or hit Walk Away to bank your cash before locking in!"}
            </p>
          </button>

          <button
            type="button"
            onClick={() => setMode("PARTY_POINTS")}
            className="ml-card p-5 text-start border-2 transition cursor-pointer space-y-2"
            style={{
              borderColor:
                mode === "PARTY_POINTS" ? "#3B82F6" : "var(--ml-border)",
              backgroundColor:
                mode === "PARTY_POINTS"
                  ? "color-mix(in srgb, #3B82F6 12%, var(--ml-surface))"
                  : "var(--ml-surface)",
            }}
          >
            <div className="flex items-center justify-between">
              <span className="font-black text-base flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-sky-400" />
                {isAr ? "سباق الشلة (الكل يكمل للنهاية)" : "Party Race (No Elimination)"}
              </span>
              <span className="text-[11px] font-black px-2.5 py-0.5 rounded-full bg-sky-500/20 text-sky-300">
                {isAr ? "للشلة الكبيرة" : "PARTY"}
              </span>
            </div>
            <p className="text-xs leading-relaxed" style={{ color: "var(--ml-text-muted)" }}>
              {isAr
                ? "لا أحد يخرج مبكراً! الكل يلعب حتى سؤال المليون، وكل إجابة صحيحة تضيف قيمة الدرجة + مكافأة السرعة!"
                : "Nobody sits out! Everyone plays all rungs to $1,000,000, earning rung cash plus speed bonuses!"}
            </p>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="ml-card p-5 space-y-3">
            <label className="text-xs font-black block">
              {isAr ? "🏷️ اسم المسابقة ولغة الأسئلة" : "🏷️ Room Name & Language"}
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
                  {lng === "AR" ? "أسئلة عربية (36 سؤالاً)" : "English Questions (30)"}
                </button>
              ))}
            </div>
          </div>

          <div className="ml-card p-5 space-y-3">
            <div className="text-xs font-black flex items-center gap-1.5">
              <Crown className="w-4 h-4 text-amber-400" />
              {isAr ? "طول سلّم المليون والوقت" : "Ladder Length & Timer"}
            </div>
            <div className="flex items-center justify-between text-xs">
              <span style={{ color: "var(--ml-text-muted)" }}>
                {isAr ? "عدد درجات السلّم:" : "Ladder rungs:"}
              </span>
              <div className="flex gap-1.5">
                {([9, 12, 15] as const).map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setTotalQuestions(n)}
                    className="px-3 py-1.5 rounded-lg font-black border cursor-pointer"
                    style={{
                      backgroundColor:
                        totalQuestions === n ? "#F59E0B" : "var(--ml-bg-elevated)",
                      borderColor: "var(--ml-border)",
                      color: totalQuestions === n ? "#0B1120" : "var(--ml-text)",
                    }}
                  >
                    {n} {isAr ? "أسئلة" : "Qs"}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between text-xs">
              <span
                className="inline-flex items-center gap-1"
                style={{ color: "var(--ml-text-muted)" }}
              >
                <Clock className="w-3.5 h-3.5" />
                {isAr ? "وقت كل سؤال:" : "Seconds per Q:"}
              </span>
              <div className="flex gap-1.5">
                {[15, 25, 35, 45].map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setQuestionSeconds(s)}
                    className="px-2.5 py-1.5 rounded-lg font-black border cursor-pointer"
                    style={{
                      backgroundColor:
                        questionSeconds === s
                          ? "var(--ml-accent)"
                          : "var(--ml-bg-elevated)",
                      borderColor: "var(--ml-border)",
                      color: questionSeconds === s ? "#0E111D" : "var(--ml-text)",
                    }}
                  >
                    {s}s
                  </button>
                ))}
              </div>
            </div>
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
              ? "جاري فتح استوديو المليون..."
              : "Opening Millionaire Studio..."
            : isAr
              ? "افتح شاشة «من سيربح المليون» والـ QR!"
              : "Launch Millionaire TV Studio!"}
        </button>
      </form>
    </div>
  );
}
