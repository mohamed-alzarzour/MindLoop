"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Bell,
  Keyboard,
  QrCode,
  Rocket,
  ShieldAlert,
  Timer,
} from "lucide-react";
import { useApp } from "@/providers/AppProvider";
import { ApiError, apiFetch } from "@/lib/api";

export default function HexLettersSetupPage() {
  const router = useRouter();
  const { locale, user, authLoading } = useApp();
  const isAr = locale === "ar";

  const [name, setName] = useState(
    isAr ? "سهرة خلية الحروف" : "Hex Letters Showdown"
  );
  const [language, setLanguage] = useState<"AR" | "EN">(
    locale === "en" ? "EN" : "AR"
  );
  const [redTeamName, setRedTeamName] = useState(
    isAr ? "الفريق الأحمر" : "Red Squad"
  );
  const [greenTeamName, setGreenTeamName] = useState(
    isAr ? "الفريق الأخضر" : "Green Squad"
  );
  const [playStyle, setPlayStyle] = useState<"BUZZER" | "FAST_TYPING">("BUZZER");
  const [questionSeconds, setQuestionSeconds] = useState(35);
  const [buzzAnswerSeconds, setBuzzAnswerSeconds] = useState(12);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (authLoading) return null;

  if (!user) {
    return (
      <div className="ml-arena-bg min-h-[calc(100vh-4rem)] flex items-center justify-center p-4">
        <div className="ml-card p-8 max-w-md w-full text-center space-y-5 ml-pop-in">
          <div className="w-full aspect-[16/9] rounded-2xl overflow-hidden border shadow-md" style={{ borderColor: "var(--ml-border)" }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/images/games/hex-letters.jpg" alt="Hex Letters" className="w-full h-full object-cover" />
          </div>
          <h1 className="text-xl font-black">
            {isAr
              ? "سجّل دخولك لإنشاء غرفة خلية الحروف"
              : "Sign in to host Hex Letters"}
          </h1>
          <p className="text-xs" style={{ color: "var(--ml-text-muted)" }}>
            {isAr
              ? "المنشئ فقط يحتاج حساباً — أما اللاعبون يدخلون بمسح QR واحد من جوالاتهم!"
              : "Only the host needs an account — players join with one QR scan on their phones!"}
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

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setCreating(true);
    try {
      const res = await apiFetch<{ room: { roomCode: string } }>(
        "/api/arcade/hex-letters/rooms",
        {
          method: "POST",
          body: JSON.stringify({
            name: name.trim() || "سهرة خلية الحروف",
            language,
            redTeamName: redTeamName.trim() || "الفريق الأحمر",
            greenTeamName: greenTeamName.trim() || "الفريق الأخضر",
            playStyle,
            questionSeconds,
            buzzAnswerSeconds,
          }),
        }
      );
      router.push(`/arcade/hex-letters/tv/${res.room.roomCode}`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to create room");
      setCreating(false);
    }
  };

  return (
    <div className="ml-arena-bg min-h-[calc(100vh-4rem)] py-8 px-4 sm:px-6">
      <form
        onSubmit={handleCreate}
        className="max-w-4xl mx-auto space-y-6 ml-pop-in"
      >
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="w-24 h-16 rounded-2xl overflow-hidden shadow-lg border shrink-0" style={{ borderColor: "var(--ml-success)" }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/images/games/hex-letters.jpg" alt="Hex Letters" className="w-full h-full object-cover" />
            </div>
            <div>
              <span
                className="text-xs font-black inline-flex items-center gap-1"
                style={{ color: "var(--ml-success)" }}
              >
                <QrCode className="w-3.5 h-3.5" />
                {isAr
                  ? "شبكة 5×5 سداسية • QR واحد لكل اللاعبين"
                  : "5×5 Honeycomb • One Shared QR"}
              </span>
              <h1 className="text-2xl sm:text-3xl font-black">
                {isAr
                  ? "إعداد سهرة «خلية الحروف»"
                  : "Setup Hex Letters Match"}
              </h1>
            </div>
          </div>

          <Link href="/arcade" className="ml-btn-secondary px-4 py-2 text-xs">
            {isAr ? "← صالة الألعاب" : "← Party Hub"}
          </Link>
        </div>

        {/* Visual Win-Goal Explanation Banner */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div
            className="ml-card p-5 border-2 space-y-2.5"
            style={{
              borderColor: "#EF4444",
              background:
                "linear-gradient(125deg, rgba(239,68,68,0.14), var(--ml-surface))",
            }}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-black px-3 py-1 rounded-full bg-red-500 text-white">
                {isAr ? "🔴 مسار: فوق ↕ تحت" : "🔴 Path: Top ↕ Bottom"}
              </span>
            </div>
            <input
              required
              className="ml-input font-black text-base"
              value={redTeamName}
              onChange={(e) => setRedTeamName(e.target.value)}
            />
          </div>

          <div
            className="ml-card p-5 border-2 space-y-2.5"
            style={{
              borderColor: "#10B981",
              background:
                "linear-gradient(125deg, rgba(16,185,129,0.14), var(--ml-surface))",
            }}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-black px-3 py-1 rounded-full bg-emerald-500 text-white">
                {isAr ? "🟢 مسار: يمين ↔ يسار" : "🟢 Path: Left ↔ Right"}
              </span>
            </div>
            <input
              required
              className="ml-input font-black text-base"
              value={greenTeamName}
              onChange={(e) => setGreenTeamName(e.target.value)}
            />
          </div>
        </div>

        {/* Play Style */}
        <div className="ml-card p-5 space-y-4">
          <div className="text-xs font-black">
            {isAr ? "⚡ أسلوب التنافس على الخلية:" : "⚡ Cell Capture Style:"}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setPlayStyle("BUZZER")}
              className="ml-card-elevated p-4 text-start space-y-2 border-2 cursor-pointer transition"
              style={{
                borderColor:
                  playStyle === "BUZZER" ? "var(--ml-primary)" : "var(--ml-border)",
              }}
            >
              <div className="flex items-center gap-2 font-black text-sm">
                <Bell className="w-5 h-5" style={{ color: "var(--ml-primary)" }} />
                {isAr
                  ? "🔔 جرس الجوال + فرصة خطف الخلية"
                  : "🔔 Phone Buzzer + Steal Chance"}
              </div>
              <p className="text-xs" style={{ color: "var(--ml-text-muted)" }}>
                {isAr
                  ? "أسرع لاعب يضغط الجرس ويجاوب (شفوياً أو بالكتابة) — لو غلط تنفتح فرصة خطف الخلية للفريق الخصم!"
                  : "Fastest player buzzes in (verbal or typed) — miss and the opponent gets a steal chance!"}
              </p>
            </button>

            <button
              type="button"
              onClick={() => setPlayStyle("FAST_TYPING")}
              className="ml-card-elevated p-4 text-start space-y-2 border-2 cursor-pointer transition"
              style={{
                borderColor:
                  playStyle === "FAST_TYPING"
                    ? "var(--ml-accent)"
                    : "var(--ml-border)",
              }}
            >
              <div className="flex items-center gap-2 font-black text-sm">
                <Keyboard className="w-5 h-5" style={{ color: "var(--ml-accent)" }} />
                {isAr
                  ? "⌨️ أسرع كتابة صحيحة من الجوال"
                  : "⌨️ Fastest Correct Typed Answer"}
              </div>
              <p className="text-xs" style={{ color: "var(--ml-text-muted)" }}>
                {isAr
                  ? "الجميع يكتب الإجابة مباشرة من جواله، وأول إجابة صحيحة بالتصحيح الذكي تحتل الخلية فوراً!"
                  : "Everyone types at once — first smart-matched correct answer captures the cell instantly!"}
              </p>
            </button>
          </div>
        </div>

        {/* Name, Language & Timers */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="ml-card p-5 space-y-3">
            <label className="text-xs font-black block">
              {isAr ? "🏷️ اسم السهرة ولغة الحروف" : "🏷️ Room Name & Language"}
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
                  {lng === "AR" ? "حروف عربية (أ-ي)" : "English (A-Z)"}
                </button>
              ))}
            </div>
          </div>

          <div className="ml-card p-5 space-y-3">
            <div className="text-xs font-black flex items-center gap-1.5">
              <Timer className="w-4 h-4" style={{ color: "var(--ml-accent)" }} />
              {isAr ? "مؤقت السؤال والجرس" : "Question & Buzz Timers"}
            </div>
            <div className="flex items-center justify-between text-xs">
              <span style={{ color: "var(--ml-text-muted)" }}>
                {isAr ? "وقت السؤال:" : "Question time:"}
              </span>
              <div className="flex gap-1.5">
                {[20, 35, 45, 60].map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setQuestionSeconds(s)}
                    className="px-3 py-1.5 rounded-lg font-black border cursor-pointer"
                    style={{
                      backgroundColor:
                        questionSeconds === s
                          ? "var(--ml-primary)"
                          : "var(--ml-bg-elevated)",
                      borderColor: "var(--ml-border)",
                      color:
                        questionSeconds === s
                          ? "var(--ml-primary-fg)"
                          : "var(--ml-text)",
                    }}
                  >
                    {s}s
                  </button>
                ))}
              </div>
            </div>

            {playStyle === "BUZZER" && (
              <div className="flex items-center justify-between text-xs">
                <span style={{ color: "var(--ml-text-muted)" }}>
                  {isAr ? "مهلة الإجابة بعد الجرس:" : "Buzz answer time:"}
                </span>
                <div className="flex gap-1.5">
                  {[8, 12, 15, 20].map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setBuzzAnswerSeconds(s)}
                      className="px-3 py-1.5 rounded-lg font-black border cursor-pointer"
                      style={{
                        backgroundColor:
                          buzzAnswerSeconds === s
                            ? "var(--ml-accent)"
                            : "var(--ml-bg-elevated)",
                        borderColor: "var(--ml-border)",
                        color:
                          buzzAnswerSeconds === s ? "#0E111D" : "var(--ml-text)",
                      }}
                    >
                      {s}s
                    </button>
                  ))}
                </div>
              </div>
            )}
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
              ? "جاري تجهيز خلية الحروف..."
              : "Building 5×5 Honeycomb..."
            : isAr
              ? "افتح شاشة خلية الحروف والـ QR!"
              : "Launch Hex Letters Big Screen!"}
        </button>
      </form>
    </div>
  );
}
