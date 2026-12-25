"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Clock,
  Gavel,
  QrCode,
  Rocket,
  ShieldAlert,
  Users,
} from "lucide-react";
import { useApp } from "@/providers/AppProvider";
import { ApiError, apiFetch } from "@/lib/api";

export default function AuctionSetupPage() {
  const router = useRouter();
  const { locale, user, authLoading } = useApp();
  const isAr = locale === "ar";

  const [name, setName] = useState(
    isAr ? "تحدي المزايدة — عدّد لي" : "Top 10 Auction Night"
  );
  const [language, setLanguage] = useState<"AR" | "EN">(
    locale === "en" ? "EN" : "AR"
  );
  const [teamCount, setTeamCount] = useState<2 | 3 | 4>(2);
  const [teamNames, setTeamNames] = useState<string[]>([
    isAr ? "فريق الصقور" : "Falcons",
    isAr ? "فريق النمور" : "Tigers",
    isAr ? "فريق الذئاب" : "Wolves",
    isAr ? "فريق الأسود" : "Lions",
  ]);
  const [totalRounds, setTotalRounds] = useState(6);
  const [namingSeconds, setNamingSeconds] = useState(30);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (authLoading) return null;

  if (!user) {
    return (
      <div className="ml-arena-bg min-h-[calc(100vh-4rem)] flex items-center justify-center p-4">
        <div className="ml-card p-8 max-w-md w-full text-center space-y-5 ml-pop-in">
          <div className="w-full aspect-[16/9] rounded-2xl overflow-hidden border shadow-md" style={{ borderColor: "var(--ml-border)" }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/images/games/top-ten-auction.jpg" alt="Top 10 Auction" className="w-full h-full object-cover" />
          </div>
          <h1 className="text-xl font-black">
            {isAr
              ? "سجّل دخولك لإنشاء «تحدي المزايدة»"
              : "Sign in to host Top 10 Auction"}
          </h1>
          <p className="text-xs" style={{ color: "var(--ml-text-muted)" }}>
            {isAr
              ? "الهوست فقط يحتاج حساباً — والفرق تنضم مباشرة من الجوال بـ QR واحد!"
              : "Only the host needs an account — teams join via one TV QR scan!"}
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
        "/api/arcade/auction/rooms",
        {
          method: "POST",
          body: JSON.stringify({
            name: name.trim() || "تحدي المزايدة — عدّد لي",
            language,
            teamCount,
            teamNames: teamNames.slice(0, teamCount),
            totalRounds,
            namingSeconds,
            minBid: 3,
            maxBid: 15,
          }),
        }
      );
      router.push(`/arcade/auction/tv/${res.room.roomCode}`);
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
            <div className="w-24 h-16 rounded-2xl overflow-hidden shadow-lg border shrink-0" style={{ borderColor: "#14B8A6" }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/images/games/top-ten-auction.jpg" alt="Top 10 Auction" className="w-full h-full object-cover" />
            </div>
            <div>
              <span
                className="text-xs font-black inline-flex items-center gap-1"
                style={{ color: "#2DD4BF" }}
              >
                <QrCode className="w-3.5 h-3.5" />
                {isAr
                  ? "QR واحد على الشاشة • من فريقين إلى 4 فرق"
                  : "One TV QR • 2 to 4 Teams"}
              </span>
              <h1 className="text-2xl sm:text-3xl font-black">
                {isAr
                  ? "إعداد «تحدي المزايدة — عدّد لي»"
                  : "Setup Top 10 Auction"}
              </h1>
            </div>
          </div>

          <Link href="/arcade" className="ml-btn-secondary px-4 py-2 text-xs">
            {isAr ? "← صالة الألعاب" : "← Party Hub"}
          </Link>
        </div>

        {/* Rules Overview */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div className="ml-card p-4 space-y-1">
            <div className="font-black text-teal-400">
              🔨 1. {isAr ? "زايد بجرأة!" : "Bid Boldly!"}
            </div>
            <p style={{ color: "var(--ml-text-muted)" }}>
              {isAr
                ? "يظهر موضوع (مثلاً: عواصم أوروبية) — كل فريق يزايد كم عنصر يقدر يعدّد قبل ما ينسحب الخصم!"
                : "A topic appears (e.g. European capitals) — teams outbid each other until challengers pass!"}
            </p>
          </div>
          <div className="ml-card p-4 space-y-1">
            <div className="font-black text-amber-400">
              ⏱️ 2. {isAr ? "عدّد قبل انتهاء الوقت!" : "Name Against the Clock!"}
            </div>
            <p style={{ color: "var(--ml-text-muted)" }}>
              {isAr
                ? "صاحب أعلى مزايدة لازم يعدّد العدد المطلوب في 30 ثانية (شفوياً بالعدّاد أو كتابةً من الجوال)!"
                : "The highest bidder has 30s to hit their target — verbally with the live counter or typed on phone!"}
            </p>
          </div>
          <div className="ml-card p-4 space-y-1">
            <div className="font-black text-emerald-400">
              💰 3. {isAr ? "كل عنصر = 100 نقطة!" : "100 pts Per Bid!"}
            </div>
            <p style={{ color: "var(--ml-text-muted)" }}>
              {isAr
                ? "أوفيت بـ 8 عناصر؟ تاخذ +800 نقطة! عجزت؟ الـ 800 نقطة تروح للخصم الذي تحداك!"
                : "Deliver 8 items? +800 pts! Fall short? The entire +800 pot goes to your rivals!"}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="ml-card p-5 space-y-3">
            <label className="text-xs font-black block">
              {isAr ? "🏷️ اسم السهرة ولغة المواضيع" : "🏷️ Room Name & Language"}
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
                  {lng === "AR" ? "مواضيع عربية (18)" : "English Topics (12)"}
                </button>
              ))}
            </div>
          </div>

          <div className="ml-card p-5 space-y-3">
            <div className="text-xs font-black flex items-center gap-1.5">
              <Gavel className="w-4 h-4 text-teal-400" />
              {isAr ? "الفرق، الجولات، والوقت" : "Teams, Rounds & Timer"}
            </div>

            <div className="flex items-center justify-between text-xs">
              <span
                className="inline-flex items-center gap-1"
                style={{ color: "var(--ml-text-muted)" }}
              >
                <Users className="w-3.5 h-3.5" />
                {isAr ? "عدد الفرق:" : "Teams:"}
              </span>
              <div className="flex gap-1.5">
                {([2, 3, 4] as const).map((cnt) => (
                  <button
                    key={cnt}
                    type="button"
                    onClick={() => setTeamCount(cnt)}
                    className="px-3.5 py-1.5 rounded-lg font-black border cursor-pointer"
                    style={{
                      backgroundColor:
                        teamCount === cnt ? "#14B8A6" : "var(--ml-bg-elevated)",
                      borderColor: "var(--ml-border)",
                      color: teamCount === cnt ? "#042F2E" : "var(--ml-text)",
                    }}
                  >
                    {cnt}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between text-xs">
              <span style={{ color: "var(--ml-text-muted)" }}>
                {isAr ? "عدد الجولات:" : "Rounds:"}
              </span>
              <div className="flex gap-1.5">
                {[4, 6, 8, 10].map((r) => (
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
              <span
                className="inline-flex items-center gap-1"
                style={{ color: "var(--ml-text-muted)" }}
              >
                <Clock className="w-3.5 h-3.5" />
                {isAr ? "وقت التعداد:" : "Naming time:"}
              </span>
              <div className="flex gap-1.5">
                {[20, 30, 45, 60].map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setNamingSeconds(s)}
                    className="px-2.5 py-1.5 rounded-lg font-black border cursor-pointer"
                    style={{
                      backgroundColor:
                        namingSeconds === s
                          ? "var(--ml-accent)"
                          : "var(--ml-bg-elevated)",
                      borderColor: "var(--ml-border)",
                      color: namingSeconds === s ? "#0E111D" : "var(--ml-text)",
                    }}
                  >
                    {s}s
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Team Names */}
        <div className="ml-card p-5 space-y-3">
          <div className="text-xs font-black">
            ⚔️ {isAr ? "أسماء الفرق:" : "Team Names:"}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {Array.from({ length: teamCount }, (_, i) => (
              <input
                key={i}
                required
                className="ml-input font-bold text-sm"
                value={teamNames[i] || ""}
                onChange={(e) => {
                  const next = [...teamNames];
                  next[i] = e.target.value;
                  setTeamNames(next);
                }}
              />
            ))}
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
              ? "جاري فتح شاشة المزايدة..."
              : "Launching Auction TV..."
            : isAr
              ? "افتح شاشة «تحدي المزايدة» والـ QR!"
              : "Launch Top 10 Auction Big Screen!"}
        </button>
      </form>
    </div>
  );
}
