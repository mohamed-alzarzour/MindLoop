"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Check,
  Clock,
  Plus,
  QrCode,
  Rocket,
  ShieldAlert,
  Sparkles,
  X,
} from "lucide-react";
import {
  LETTER_RUSH_PRESET_CATEGORIES,
  type LetterRushCategoryDef,
} from "@mindloop/shared";
import { useApp } from "@/providers/AppProvider";
import { ApiError, apiFetch } from "@/lib/api";

export default function LetterRushSetupPage() {
  const router = useRouter();
  const { locale, user, authLoading } = useApp();
  const isAr = locale === "ar";

  const [name, setName] = useState(
    isAr ? "سهرة سباق الحروف" : "Letter Rush Party"
  );
  const [language, setLanguage] = useState<"AR" | "EN">(
    locale === "en" ? "EN" : "AR"
  );
  const [easyLettersOnly, setEasyLettersOnly] = useState(true);
  const [totalRounds, setTotalRounds] = useState(5);
  const [roundSeconds, setRoundSeconds] = useState(60);
  const [allowStopButton, setAllowStopButton] = useState(true);
  const [stopCountdownSeconds, setStopCountdownSeconds] = useState(5);
  const [uniquePoints, setUniquePoints] = useState(20);
  const [duplicatePoints, setDuplicatePoints] = useState(10);

  const [selectedCats, setSelectedCats] = useState<LetterRushCategoryDef[]>(
    LETTER_RUSH_PRESET_CATEGORIES.filter((c) => c.defaultSelected)
  );
  const [customCatName, setCustomCatName] = useState("");
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (authLoading) return null;

  if (!user) {
    return (
      <div className="ml-arena-bg min-h-[calc(100vh-4rem)] flex items-center justify-center p-4">
        <div className="ml-card p-8 max-w-md w-full text-center space-y-5 ml-pop-in">
          <div className="w-full aspect-[16/9] rounded-2xl overflow-hidden border shadow-md" style={{ borderColor: "var(--ml-border)" }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/images/games/letter-rush.jpg" alt="Letter Rush" className="w-full h-full object-cover" />
          </div>
          <h1 className="text-xl font-black">
            {isAr
              ? "سجّل دخولك لإنشاء غرفة سباق الحروف"
              : "Sign in to host a Letter Rush room"}
          </h1>
          <p className="text-xs" style={{ color: "var(--ml-text-muted)" }}>
            {isAr
              ? "المنشئ فقط يحتاج حساباً — أما كل اللاعبين يمسحون الـ QR ويدخلون فوراً من جوالاتهم!"
              : "Only the host needs an account — all players scan one QR and jump in from their phones!"}
          </p>
          <div className="flex justify-center gap-3">
            <Link href="/login" className="ml-btn-primary px-6 py-2.5 text-sm">
              {isAr ? "تسجيل الدخول" : "Sign In"}
            </Link>
            <Link href="/join" className="ml-btn-secondary px-5 py-2.5 text-sm">
              {isAr ? "لدي كود غرفة" : "Join Room"}
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const togglePreset = (cat: LetterRushCategoryDef) => {
    setSelectedCats((prev) => {
      const exists = prev.some((c) => c.id === cat.id);
      if (exists) {
        if (prev.length <= 3) return prev;
        return prev.filter((c) => c.id !== cat.id);
      }
      if (prev.length >= 8) return prev;
      return [...prev, cat];
    });
  };

  const addCustomCategory = () => {
    const trimmed = customCatName.trim();
    if (!trimmed || selectedCats.length >= 8) return;
    const id = `custom-${Date.now().toString(36)}`;
    setSelectedCats((prev) => [
      ...prev,
      { id, nameAr: trimmed, nameEn: trimmed, emoji: "⭐" },
    ]);
    setCustomCatName("");
  };

  const handleLaunch = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (selectedCats.length < 3) {
      setError(
        isAr ? "اختر 3 خانات على الأقل" : "Select at least 3 categories"
      );
      return;
    }

    setCreating(true);
    try {
      const res = await apiFetch<{ room: { roomCode: string } }>(
        "/api/arcade/letter-rush/rooms",
        {
          method: "POST",
          body: JSON.stringify({
            name: name.trim() || "سباق الحروف",
            language,
            easyLettersOnly,
            totalRounds,
            roundSeconds,
            stopCountdownSeconds,
            allowStopButton,
            uniquePoints,
            duplicatePoints,
            categories: selectedCats.map((c) => ({
              id: c.id,
              nameAr: c.nameAr,
              nameEn: c.nameEn,
              emoji: c.emoji,
            })),
          }),
        }
      );
      router.push(`/arcade/letter-rush/tv/${res.room.roomCode}`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to create room");
      setCreating(false);
    }
  };

  return (
    <div className="ml-arena-bg min-h-[calc(100vh-4rem)] py-8 px-4 sm:px-6">
      <form
        onSubmit={handleLaunch}
        className="max-w-5xl mx-auto space-y-6 ml-pop-in"
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="w-24 h-16 rounded-2xl overflow-hidden shadow-lg border shrink-0" style={{ borderColor: "var(--ml-primary)" }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/images/games/letter-rush.jpg" alt="Letter Rush" className="w-full h-full object-cover" />
            </div>
            <div>
              <span
                className="text-xs font-black inline-flex items-center gap-1"
                style={{ color: "var(--ml-accent)" }}
              >
                <QrCode className="w-3.5 h-3.5" />
                {isAr
                  ? "QR واحد على الشاشة • حتى 12 لاعب"
                  : "Single TV QR • Up to 12 Players"}
              </span>
              <h1 className="text-2xl sm:text-3xl font-black">
                {isAr
                  ? "إعداد سهرة «سباق الحروف»"
                  : "Setup Letter Rush Party"}
              </h1>
            </div>
          </div>

          <Link href="/arcade" className="ml-btn-secondary px-4 py-2 text-xs">
            {isAr ? "← صالة الألعاب" : "← Party Hub"}
          </Link>
        </div>

        {/* Row 1: Basic Settings */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="ml-card p-5 space-y-3">
            <label className="text-xs font-black block">
              {isAr ? "🏷️ اسم السهرة" : "🏷️ Room Name"}
            </label>
            <input
              required
              className="ml-input font-bold"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            <div className="flex gap-2 pt-1">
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
            {language === "AR" && (
              <label className="flex items-center gap-2 text-xs font-bold cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={easyLettersOnly}
                  onChange={(e) => setEasyLettersOnly(e.target.checked)}
                  className="w-4 h-4 accent-[var(--ml-primary)]"
                />
                <span>
                  {isAr
                    ? "استبعاد الحروف الصعبة (ث، ذ، ض، ظ)"
                    : "Exclude tricky Arabic letters"}
                </span>
              </label>
            )}
          </div>

          <div className="ml-card p-5 space-y-3">
            <div className="text-xs font-black flex items-center gap-1.5">
              <Clock className="w-4 h-4" style={{ color: "var(--ml-accent)" }} />
              {isAr ? "الجولات والوقت" : "Rounds & Timer"}
            </div>
            <div className="space-y-1.5">
              <span className="text-[11px] font-bold" style={{ color: "var(--ml-text-muted)" }}>
                {isAr ? "عدد الجولات:" : "Rounds:"}
              </span>
              <div className="grid grid-cols-4 gap-1.5">
                {[3, 5, 7, 10].map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setTotalRounds(r)}
                    className="py-2 rounded-xl text-xs font-black border cursor-pointer"
                    style={{
                      backgroundColor:
                        totalRounds === r
                          ? "var(--ml-primary)"
                          : "var(--ml-bg-elevated)",
                      borderColor:
                        totalRounds === r ? "var(--ml-primary)" : "var(--ml-border)",
                      color:
                        totalRounds === r ? "var(--ml-primary-fg)" : "var(--ml-text)",
                    }}
                  >
                    {r}
                  </button>
                ))}
              </div>
            </div>
            <div className="space-y-1.5">
              <span className="text-[11px] font-bold" style={{ color: "var(--ml-text-muted)" }}>
                {isAr ? "مدة الجولة (ثانية):" : "Seconds per round:"}
              </span>
              <div className="grid grid-cols-4 gap-1.5">
                {[30, 45, 60, 90].map((sec) => (
                  <button
                    key={sec}
                    type="button"
                    onClick={() => setRoundSeconds(sec)}
                    className="py-2 rounded-xl text-xs font-black border cursor-pointer"
                    style={{
                      backgroundColor:
                        roundSeconds === sec
                          ? "var(--ml-accent)"
                          : "var(--ml-bg-elevated)",
                      borderColor:
                        roundSeconds === sec ? "var(--ml-accent)" : "var(--ml-border)",
                      color: roundSeconds === sec ? "#0E111D" : "var(--ml-text)",
                    }}
                  >
                    {sec}s
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="ml-card p-5 space-y-3">
            <div className="text-xs font-black flex items-center gap-1.5">
              <Sparkles className="w-4 h-4" style={{ color: "var(--ml-primary)" }} />
              {isAr ? "نظام النقاط وزر ستوب!" : "Scoring & STOP Rule"}
            </div>
            <div className="grid grid-cols-2 gap-2">
              {[
                { u: 20, d: 10, label: isAr ? "20 فريدة / 10 مكررة" : "20 Unique / 10 Dup" },
                { u: 10, d: 5, label: isAr ? "10 فريدة / 5 مكررة" : "10 Unique / 5 Dup" },
              ].map((opt) => (
                <button
                  key={opt.u}
                  type="button"
                  onClick={() => {
                    setUniquePoints(opt.u);
                    setDuplicatePoints(opt.d);
                  }}
                  className="p-2.5 rounded-xl text-[11px] font-black border-2 cursor-pointer"
                  style={{
                    backgroundColor:
                      uniquePoints === opt.u
                        ? "color-mix(in srgb, var(--ml-primary) 16%, transparent)"
                        : "var(--ml-bg-elevated)",
                    borderColor:
                      uniquePoints === opt.u ? "var(--ml-primary)" : "var(--ml-border)",
                    color:
                      uniquePoints === opt.u ? "var(--ml-primary)" : "var(--ml-text)",
                  }}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <label className="flex items-start gap-2.5 text-xs font-bold cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={allowStopButton}
                onChange={(e) => setAllowStopButton(e.target.checked)}
                className="w-4 h-4 mt-0.5 accent-[var(--ml-primary)]"
              />
              <span>
                {isAr
                  ? `تفعيل زر «ستوب! 🛑» — أول لاعب يعبّي كل الخانات يضغطه ويعطي البقية ${stopCountdownSeconds} ثواني فقط!`
                  : `Enable «STOP! 🛑» button — first player to finish all categories triggers a ${stopCountdownSeconds}s countdown!`}
              </span>
            </label>
            {allowStopButton && (
              <div className="flex items-center gap-2 text-xs">
                <span style={{ color: "var(--ml-text-muted)" }}>
                  {isAr ? "مهلة بعد ستوب:" : "Stop grace:"}
                </span>
                {[5, 8, 10].map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setStopCountdownSeconds(s)}
                    className="px-2.5 py-1 rounded-lg font-black border cursor-pointer"
                    style={{
                      backgroundColor:
                        stopCountdownSeconds === s
                          ? "var(--ml-danger)"
                          : "var(--ml-bg-elevated)",
                      borderColor: "var(--ml-border)",
                      color: stopCountdownSeconds === s ? "#fff" : "var(--ml-text)",
                    }}
                  >
                    {s}s
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Row 2: Category Picker (3 to 8 categories!) */}
        <div className="ml-card p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-black">
                {isAr
                  ? `اختر خانات الجولة (${selectedCats.length} / 8 — الحد الأدنى 3)`
                  : `Select Round Categories (${selectedCats.length} / 8 — min 3)`}
              </h2>
              <p className="text-xs" style={{ color: "var(--ml-text-muted)" }}>
                {isAr
                  ? "الخانات الكلاسيكية مختارة تلقائياً — أضف أو شِل اللي يعجبكم أو اخترع خانة خاصة بشلّتكم!"
                  : "Classic 5 are pre-selected — toggle fun party categories or invent your own!"}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2.5">
            {LETTER_RUSH_PRESET_CATEGORIES.map((cat) => {
              const active = selectedCats.some((c) => c.id === cat.id);
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => togglePreset(cat)}
                  className="px-4 py-2.5 rounded-2xl text-sm font-black border-2 inline-flex items-center gap-2 transition cursor-pointer hover:scale-[1.03]"
                  style={{
                    backgroundColor: active
                      ? "color-mix(in srgb, var(--ml-primary) 18%, transparent)"
                      : "var(--ml-bg-elevated)",
                    borderColor: active ? "var(--ml-primary)" : "var(--ml-border)",
                    color: active ? "var(--ml-primary)" : "var(--ml-text)",
                  }}
                >
                  <span>{cat.emoji}</span>
                  <span>{isAr ? cat.nameAr : cat.nameEn}</span>
                  {active && <Check className="w-4 h-4" />}
                </button>
              );
            })}

            {/* Custom added pills */}
            {selectedCats
              .filter((c) => c.id.startsWith("custom-"))
              .map((cat) => (
                <span
                  key={cat.id}
                  className="px-4 py-2.5 rounded-2xl text-sm font-black border-2 inline-flex items-center gap-2"
                  style={{
                    backgroundColor:
                      "color-mix(in srgb, var(--ml-accent) 18%, transparent)",
                    borderColor: "var(--ml-accent)",
                    color: "var(--ml-accent)",
                  }}
                >
                  <span>{cat.emoji}</span>
                  <span>{cat.nameAr}</span>
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedCats((prev) =>
                        prev.length > 3
                          ? prev.filter((x) => x.id !== cat.id)
                          : prev
                      )
                    }
                    className="cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </span>
              ))}
          </div>

          {/* Add Custom Category */}
          <div className="flex gap-2 max-w-md pt-2">
            <input
              className="ml-input text-xs flex-1"
              placeholder={
                isAr
                  ? "أضف خانة مخصصة (مثلاً: لاعب كرة، أغنية، شخصية أنمي)..."
                  : "Add custom category (e.g. Anime, Footballer, Song)..."
              }
              value={customCatName}
              onChange={(e) => setCustomCatName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  addCustomCategory();
                }
              }}
            />
            <button
              type="button"
              onClick={addCustomCategory}
              disabled={!customCatName.trim() || selectedCats.length >= 8}
              className="ml-btn-secondary px-4 py-2 text-xs inline-flex items-center gap-1 cursor-pointer disabled:opacity-40"
            >
              <Plus className="w-4 h-4" />
              {isAr ? "إضافة" : "Add"}
            </button>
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
              ? "جاري فتح شاشة العرض والـ QR..."
              : "Launching Big Screen & QR..."
            : isAr
              ? "افتح شاشة العرض والـ QR الواحد للكل!"
              : "Launch Big TV Screen & Shared QR!"}
        </button>
      </form>
    </div>
  );
}
