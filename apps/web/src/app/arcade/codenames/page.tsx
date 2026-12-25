"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Clock,
  EyeOff,
  QrCode,
  Rocket,
  ShieldAlert,
  Skull,
} from "lucide-react";
import { useApp } from "@/providers/AppProvider";
import { ApiError, apiFetch } from "@/lib/api";

export default function CodenamesSetupPage() {
  const router = useRouter();
  const { locale, user, authLoading } = useApp();
  const isAr = locale === "ar";

  const [name, setName] = useState(
    isAr ? "سهرة كود نيمز" : "Codenames Night"
  );
  const [language, setLanguage] = useState<"AR" | "EN">(
    locale === "en" ? "EN" : "AR"
  );
  const [redTeamName, setRedTeamName] = useState(
    isAr ? "الفريق الأحمر" : "Red Agents"
  );
  const [blueTeamName, setBlueTeamName] = useState(
    isAr ? "الفريق الأزرق" : "Blue Agents"
  );
  const [turnSeconds, setTurnSeconds] = useState(90);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (authLoading) return null;

  if (!user) {
    return (
      <div className="ml-arena-bg min-h-[calc(100vh-4rem)] flex items-center justify-center p-4">
        <div className="ml-card p-8 max-w-md w-full text-center space-y-5 ml-pop-in">
          <div className="w-full aspect-[16/9] rounded-2xl overflow-hidden border shadow-md" style={{ borderColor: "var(--ml-border)" }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/images/games/codenames.jpg" alt="Codenames Live" className="w-full h-full object-cover" />
          </div>
          <h1 className="text-xl font-black">
            {isAr
              ? "سجّل دخولك لإنشاء غرفة كود نيمز"
              : "Sign in to host Codenames Live"}
          </h1>
          <p className="text-xs" style={{ color: "var(--ml-text-muted)" }}>
            {isAr
              ? "المنشئ فقط يحتاج حساباً — أما كل اللاعبين والقادة يدخلون بمسح QR واحد من جوالاتهم!"
              : "Only the host needs an account — all Spymasters & Operatives scan one QR!"}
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
        "/api/arcade/codenames/rooms",
        {
          method: "POST",
          body: JSON.stringify({
            name: name.trim() || "سهرة كود نيمز",
            language,
            redTeamName: redTeamName.trim() || "الفريق الأحمر",
            blueTeamName: blueTeamName.trim() || "الفريق الأزرق",
            turnSeconds,
          }),
        }
      );
      router.push(`/arcade/codenames/tv/${res.room.roomCode}`);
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
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="w-24 h-16 rounded-2xl overflow-hidden shadow-lg border shrink-0" style={{ borderColor: "#3B82F6" }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/images/games/codenames.jpg" alt="Codenames Live" className="w-full h-full object-cover" />
            </div>
            <div>
              <span
                className="text-xs font-black inline-flex items-center gap-1"
                style={{ color: "#60A5FA" }}
              >
                <QrCode className="w-3.5 h-3.5" />
                {isAr
                  ? "5×5 كلمات على التلفزيون • خريطة سرية على جوال القائد فقط!"
                  : "5×5 Words on TV • Secret Color Map ONLY on Spymaster Phones!"}
              </span>
              <h1 className="text-2xl sm:text-3xl font-black">
                {isAr ? "إعداد سهرة «كود نيمز»" : "Setup Codenames Live"}
              </h1>
            </div>
          </div>

          <Link href="/arcade" className="ml-btn-secondary px-4 py-2 text-xs">
            {isAr ? "← صالة الألعاب" : "← Party Hub"}
          </Link>
        </div>

        {/* How it works highlights */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div className="ml-card p-4 space-y-1.5">
            <div className="font-black flex items-center gap-1.5 text-blue-400">
              <EyeOff className="w-4 h-4" />
              {isAr ? "خريطة القائد السرية" : "Secret Keycard"}
            </div>
            <p style={{ color: "var(--ml-text-muted)" }}>
              {isAr
                ? "شاشة التلفزيون تعرض الكلمات فقط بدون ألوان — بينما قائد كل فريق يشوف الألوان السرية على جواله!"
                : "TV shows words only — only each team's Spymaster sees the secret colors on their phone!"}
            </p>
          </div>
          <div className="ml-card p-4 space-y-1.5">
            <div className="font-black flex items-center gap-1.5" style={{ color: "var(--ml-accent)" }}>
              🎯 {isAr ? "تلميح واحد + رقم" : "One-Word Clue"}
            </div>
            <p style={{ color: "var(--ml-text-muted)" }}>
              {isAr
                ? "القائد يرسل كلمة تلميح واحدة وعدد البطاقات المرتبطة بها (مع منع استخدام أي كلمة من اللوحة!)."
                : "Spymaster sends 1 word + number of matching cards (board words automatically blocked!)."}
            </p>
          </div>
          <div className="ml-card p-4 space-y-1.5">
            <div className="font-black flex items-center gap-1.5 text-red-400">
              <Skull className="w-4 h-4" />
              {isAr ? "احذروا القاتل الأسود!" : "Avoid the Assassin!"}
            </div>
            <p style={{ color: "var(--ml-text-muted)" }}>
              {isAr
                ? "الفريق البادئ يبحث عن 9 بطاقات والثاني عن 8 — ولمس بطاقة القاتل الأسود يُنهي اللعبة فوراً!"
                : "First team finds 9 agents, second finds 8 — touch the black Assassin and you lose instantly!"}
            </p>
          </div>
        </div>

        {/* Team Names */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div
            className="ml-card p-5 border-2 space-y-2.5"
            style={{
              borderColor: "#EF4444",
              background:
                "linear-gradient(125deg, rgba(239,68,68,0.14), var(--ml-surface))",
            }}
          >
            <span className="text-xs font-black px-3 py-1 rounded-full bg-red-500 text-white">
              🔴 {isAr ? "الفريق الأحمر" : "Red Team"}
            </span>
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
              borderColor: "#3B82F6",
              background:
                "linear-gradient(125deg, rgba(59,130,246,0.14), var(--ml-surface))",
            }}
          >
            <span className="text-xs font-black px-3 py-1 rounded-full bg-blue-500 text-white">
              🔵 {isAr ? "الفريق الأزرق" : "Blue Team"}
            </span>
            <input
              required
              className="ml-input font-black text-base"
              value={blueTeamName}
              onChange={(e) => setBlueTeamName(e.target.value)}
            />
          </div>
        </div>

        {/* Name, Language & Timer */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="ml-card p-5 space-y-3">
            <label className="text-xs font-black block">
              {isAr ? "🏷️ اسم السهرة ولغة الكلمات" : "🏷️ Room Name & Word Deck"}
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
                  {lng === "AR" ? "كلمات عربية (220+ كلمة)" : "English Words (170+)"}
                </button>
              ))}
            </div>
          </div>

          <div className="ml-card p-5 space-y-3">
            <div className="text-xs font-black flex items-center gap-1.5">
              <Clock className="w-4 h-4" style={{ color: "var(--ml-accent)" }} />
              {isAr ? "مؤقت الدور (اختياري)" : "Turn Timer (Optional)"}
            </div>
            <div className="grid grid-cols-4 gap-2">
              {[
                { v: 0, label: isAr ? "مفتوح ∞" : "No Limit" },
                { v: 60, label: "60s" },
                { v: 90, label: "90s" },
                { v: 120, label: "120s" },
              ].map((opt) => (
                <button
                  key={opt.v}
                  type="button"
                  onClick={() => setTurnSeconds(opt.v)}
                  className="py-2.5 rounded-xl text-xs font-black border-2 cursor-pointer"
                  style={{
                    backgroundColor:
                      turnSeconds === opt.v
                        ? "var(--ml-accent)"
                        : "var(--ml-bg-elevated)",
                    borderColor:
                      turnSeconds === opt.v ? "var(--ml-accent)" : "var(--ml-border)",
                    color: turnSeconds === opt.v ? "#0E111D" : "var(--ml-text)",
                  }}
                >
                  {opt.label}
                </button>
              ))}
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
              ? "جاري تجهيز الـ 25 بطاقة السرية..."
              : "Dealing 25 Secret Cards..."
            : isAr
              ? "افتح شاشة كود نيمز والـ QR للكل!"
              : "Launch Codenames TV Screen!"}
        </button>
      </form>
    </div>
  );
}
