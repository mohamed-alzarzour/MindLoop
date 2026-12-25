"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  QrCode,
  Radio,
  Smartphone,
  Users,
  Wifi,
} from "lucide-react";
import { useApp } from "@/providers/AppProvider";
import { ApiError, apiFetch, resolveMediaUrl } from "@/lib/api";
import { MINDLOOP_GAMES } from "@/lib/gamesCatalog";

function extractRoomCodeFromInput(raw: string): string {
  const trimmed = raw.trim();
  const urlMatch = trimmed.match(
    /\/(?:room|tv|controller|arcade\/(?:letter-rush|hex-letters|codenames|bluff-loop|millionaire|spy-loop|auction)\/(?:tv|play))\/([A-Za-z0-9]{4,12})/i
  );
  if (urlMatch) return urlMatch[1].toUpperCase();
  return trimmed.replace(/[^A-Za-z0-9]/g, "").toUpperCase();
}

interface JoinResponse {
  join: {
    gameId: string;
    roomCode: string;
    name: string;
    gradingMode: string;
    participantId: string;
    guestToken: string;
    displayName: string;
    teamId: string | null;
  };
}

export default function JoinOnlineRoomPage() {
  const router = useRouter();
  const { t, locale, user } = useApp();
  const isAr = locale === "ar";
  const Arrow = isAr ? ArrowLeft : ArrowRight;
  const [roomInput, setRoomInput] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const code = extractRoomCodeFromInput(roomInput);
      if (code.length < 4) {
        setError(
          isAr
            ? "أدخل كود الغرفة الصحيح أو الصق رابط الدعوة بالكامل"
            : "Enter a valid room code or paste the full invite link"
        );
        setSubmitting(false);
        return;
      }

      const lookup = await apiFetch<{
        gameType:
          | "TRIVIA_BOARD"
          | "LETTER_RUSH"
          | "HEX_LETTERS"
          | "CODENAMES"
          | "BLUFF_LOOP"
          | "MILLIONAIRE"
          | "SPY_LOOP"
          | "TOP_TEN_AUCTION";
        roomCode: string;
      }>(`/api/party/lookup/${code}`);

      if (lookup.gameType === "LETTER_RUSH") {
        const lrRes = await apiFetch<{
          join: {
            playerId: string;
            token: string;
            displayName: string;
            avatarUrl: string;
            color: string;
            isController: boolean;
          };
        }>(`/api/arcade/letter-rush/rooms/${code}/join`, {
          method: "POST",
          body: JSON.stringify(user ? {} : { displayName: displayName.trim() }),
        });
        localStorage.setItem(`mindloop_lr_${code}`, JSON.stringify(lrRes.join));
        router.push(`/arcade/letter-rush/play/${code}`);
        return;
      }

      if (lookup.gameType === "HEX_LETTERS") {
        const hxRes = await apiFetch<{
          join: {
            playerId: string;
            token: string;
            displayName: string;
            avatarUrl: string;
            team: "RED" | "GREEN";
            isController: boolean;
          };
        }>(`/api/arcade/hex-letters/rooms/${code}/join`, {
          method: "POST",
          body: JSON.stringify(user ? {} : { displayName: displayName.trim() }),
        });
        localStorage.setItem(`mindloop_hx_${code}`, JSON.stringify(hxRes.join));
        router.push(`/arcade/hex-letters/play/${code}`);
        return;
      }

      if (lookup.gameType === "CODENAMES") {
        const cnRes = await apiFetch<{
          join: {
            playerId: string;
            token: string;
            displayName: string;
            avatarUrl: string;
            team: "RED" | "BLUE";
            role: "SPYMASTER" | "OPERATIVE";
            isController: boolean;
          };
        }>(`/api/arcade/codenames/rooms/${code}/join`, {
          method: "POST",
          body: JSON.stringify(user ? {} : { displayName: displayName.trim() }),
        });
        localStorage.setItem(`mindloop_cn_${code}`, JSON.stringify(cnRes.join));
        router.push(`/arcade/codenames/play/${code}`);
        return;
      }

      if (lookup.gameType === "BLUFF_LOOP") {
        const bfRes = await apiFetch<{
          join: {
            playerId: string;
            token: string;
            displayName: string;
            avatarUrl: string;
            color: string;
            isController: boolean;
          };
        }>(`/api/arcade/bluff-loop/rooms/${code}/join`, {
          method: "POST",
          body: JSON.stringify(user ? {} : { displayName: displayName.trim() }),
        });
        localStorage.setItem(`mindloop_bf_${code}`, JSON.stringify(bfRes.join));
        router.push(`/arcade/bluff-loop/play/${code}`);
        return;
      }

      if (lookup.gameType === "MILLIONAIRE") {
        const mlRes = await apiFetch<{
          join: {
            playerId: string;
            token: string;
            displayName: string;
            avatarUrl: string;
            color: string;
            isController: boolean;
          };
        }>(`/api/arcade/millionaire/rooms/${code}/join`, {
          method: "POST",
          body: JSON.stringify(user ? {} : { displayName: displayName.trim() }),
        });
        localStorage.setItem(`mindloop_ml_${code}`, JSON.stringify(mlRes.join));
        router.push(`/arcade/millionaire/play/${code}`);
        return;
      }

      if (lookup.gameType === "SPY_LOOP") {
        const spRes = await apiFetch<{
          join: {
            playerId: string;
            token: string;
            displayName: string;
            avatarUrl: string;
            color: string;
            isController: boolean;
          };
        }>(`/api/arcade/spy-loop/rooms/${code}/join`, {
          method: "POST",
          body: JSON.stringify(user ? {} : { displayName: displayName.trim() }),
        });
        localStorage.setItem(`mindloop_sp_${code}`, JSON.stringify(spRes.join));
        router.push(`/arcade/spy-loop/play/${code}`);
        return;
      }

      if (lookup.gameType === "TOP_TEN_AUCTION") {
        const auRes = await apiFetch<{
          join: {
            playerId: string;
            token: string;
            displayName: string;
            avatarUrl: string;
            teamId: string;
            isController: boolean;
          };
        }>(`/api/arcade/auction/rooms/${code}/join`, {
          method: "POST",
          body: JSON.stringify(user ? {} : { displayName: displayName.trim() }),
        });
        localStorage.setItem(`mindloop_au_${code}`, JSON.stringify(auRes.join));
        router.push(`/arcade/auction/play/${code}`);
        return;
      }

      const res = await apiFetch<JoinResponse>("/api/online/join", {
        method: "POST",
        body: JSON.stringify({
          roomCode: code,
          ...(user ? {} : { displayName: displayName.trim() }),
        }),
      });
      localStorage.setItem(
        `mindloop_room_${code}`,
        JSON.stringify({
          guestToken: res.join.guestToken,
          participantId: res.join.participantId,
          displayName: res.join.displayName,
          teamId: res.join.teamId,
        })
      );
      router.push(`/room/${code}`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not join room");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="ml-arena-bg min-h-[calc(100vh-4rem)] flex items-center py-10 px-4 sm:px-6">
      <div className="max-w-6xl mx-auto w-full grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
        {/* Realistic Editorial Photo Showcase (Replaces the confusing bell icon!) */}
        <div className="lg:col-span-7 space-y-5 ml-pop-in">
          <div
            className="rounded-3xl border overflow-hidden shadow-xl"
            style={{
              backgroundColor: "var(--ml-surface)",
              borderColor: "var(--ml-border)",
            }}
          >
            <div className="relative aspect-[16/9] w-full overflow-hidden bg-black/40">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/images/modes/mode-tv-qr.jpg"
                alt={isAr ? "الدخول للغرفة من الجوال" : "Join Room From Your Phone"}
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-transparent" />
              <div className="absolute bottom-4 start-5 end-5 space-y-1.5">
                <span
                  className="inline-flex items-center gap-1.5 text-[11px] font-black px-3 py-1 rounded-full text-white backdrop-blur-md border border-white/20"
                  style={{ backgroundColor: "rgba(10, 12, 22, 0.72)" }}
                >
                  <Radio className="w-3.5 h-3.5 text-emerald-400" />
                  {isAr
                    ? "كود واحد يدخلك أي لعبة من ألعاب MindLoop الـ 8"
                    : "One Code Connects You to Any of the 8 MindLoop Games"}
                </span>
                <h2 className="text-xl sm:text-2xl font-black text-white">
                  {isAr
                    ? "جوالك هو أداة التحكم — ادخل خلال ثوانٍ"
                    : "Your Phone Is the Controller — Join in Seconds"}
                </h2>
              </div>
            </div>

            <div className="p-6 space-y-5">
              {/* 3 Clear Steps */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {[
                  {
                    icon: <QrCode className="w-4 h-4" />,
                    title: isAr ? "1. أدخل الكود أو الرابط" : "1. Enter Code / Link",
                    desc: isAr
                      ? "خذ كود الغرفة الظاهر على الشاشة الكبيرة"
                      : "Type the room code shown on the big TV",
                  },
                  {
                    icon: <Users className="w-4 h-4" />,
                    title: isAr ? "2. بحسابك أو كضيف" : "2. Account or Guest",
                    desc: isAr
                      ? "لا يلزم إنشاء حساب للدخول والمشاركة"
                      : "No signup required to join a friend's room",
                  },
                  {
                    icon: <Smartphone className="w-4 h-4" />,
                    title: isAr ? "3. العب فوراً" : "3. Play Live",
                    desc: isAr
                      ? "يتعرّف الموقع تلقائياً على نوع اللعبة"
                      : "Automatically routes to the active game",
                  },
                ].map((step) => (
                  <div
                    key={step.title}
                    className="ml-card-elevated p-3.5 space-y-1.5"
                  >
                    <div
                      className="w-8 h-8 rounded-xl flex items-center justify-center"
                      style={{
                        backgroundColor:
                          "color-mix(in srgb, var(--ml-primary) 16%, transparent)",
                        color: "var(--ml-primary)",
                      }}
                    >
                      {step.icon}
                    </div>
                    <div className="font-extrabold text-xs">{step.title}</div>
                    <div
                      className="text-[11px] leading-relaxed"
                      style={{ color: "var(--ml-text-muted)" }}
                    >
                      {step.desc}
                    </div>
                  </div>
                ))}
              </div>

              {/* Compact visual strip of supported games */}
              <div className="space-y-2">
                <div
                  className="text-[11px] font-bold flex items-center gap-1.5"
                  style={{ color: "var(--ml-text-muted)" }}
                >
                  <Wifi className="w-3.5 h-3.5" style={{ color: "var(--ml-accent)" }} />
                  {isAr
                    ? "يدعم الكود التوجيه التلقائي لجميع الألعاب الـ 8:"
                    : "Automatic room detection across all 8 games:"}
                </div>
                <div className="grid grid-cols-4 sm:grid-cols-8 gap-1.5">
                  {MINDLOOP_GAMES.map((g) => (
                    <div
                      key={g.id}
                      className="relative aspect-[4/3] rounded-lg overflow-hidden border"
                      style={{ borderColor: "var(--ml-border)" }}
                      title={isAr ? g.titleAr : g.titleEn}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={g.image}
                        alt={isAr ? g.titleAr : g.titleEn}
                        className="w-full h-full object-cover"
                      />
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Room Ticket Entry Form */}
        <div className="lg:col-span-5 ml-pop-in">
          <div
            className="ml-card p-7 sm:p-8 space-y-6 border-2 shadow-2xl"
            style={{
              borderColor:
                "color-mix(in srgb, var(--ml-primary) 60%, var(--ml-border))",
            }}
          >
            <div className="text-center space-y-2">
              <div
                className="w-14 h-14 mx-auto rounded-2xl flex items-center justify-center"
                style={{
                  background:
                    "linear-gradient(135deg, var(--ml-accent), var(--ml-primary))",
                  color: "#fff",
                }}
              >
                <QrCode className="w-7 h-7" />
              </div>
              <h1 className="text-2xl font-black">{t.join.title}</h1>
              <p className="text-xs" style={{ color: "var(--ml-text-muted)" }}>
                {t.join.subtitle}
              </p>
            </div>

            <form onSubmit={handleJoin} className="space-y-4">
              <div>
                <label className="block text-xs font-extrabold mb-1.5">
                  {isAr
                    ? "كود الغرفة أو رابط الدعوة"
                    : "Room Code or Full Invite Link"}
                </label>
                <input
                  type="text"
                  required
                  dir="ltr"
                  placeholder="LR4K9P  or  https://.../room/A7K9P2"
                  className="ml-input text-center text-lg font-black tracking-wider !py-4"
                  value={roomInput}
                  onChange={(e) => setRoomInput(e.target.value)}
                />
              </div>

              {user ? (
                <div
                  className="ml-card-elevated p-3.5 flex items-center gap-3 border"
                  style={{ borderColor: "var(--ml-success)" }}
                >
                  {user.avatarUrl ? (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={resolveMediaUrl(user.avatarUrl)}
                      alt={user.firstName}
                      className="w-11 h-11 rounded-full object-cover border-2"
                      style={{ borderColor: "var(--ml-primary)" }}
                    />
                  ) : (
                    <span
                      className="w-11 h-11 rounded-full flex items-center justify-center font-black text-base"
                      style={{
                        background:
                          "linear-gradient(135deg, var(--ml-primary), var(--ml-pop))",
                        color: "var(--ml-primary-fg)",
                      }}
                    >
                      {user.firstName.charAt(0)}
                    </span>
                  )}
                  <div className="min-w-0 flex-1">
                    <div
                      className="text-[11px] font-bold flex items-center gap-1"
                      style={{ color: "var(--ml-success)" }}
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {isAr ? "دخول مباشر بحسابك" : "Direct Account Entry"}
                    </div>
                    <div className="font-black text-sm truncate">
                      {user.firstName} {user.lastName}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="space-y-2">
                  <label className="block text-xs font-extrabold">
                    {t.join.displayName}
                  </label>
                  <input
                    type="text"
                    required
                    className="ml-input !py-3.5 text-base font-bold"
                    placeholder={
                      isAr ? "اكتب اسمك أو لقبك..." : "Your player nickname..."
                    }
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                  />
                  <p className="text-[11px]" style={{ color: "var(--ml-text-muted)" }}>
                    {isAr ? "عندك حساب؟ " : "Have an account? "}
                    <Link
                      href="/login"
                      className="font-bold underline"
                      style={{ color: "var(--ml-primary)" }}
                    >
                      {isAr
                        ? "سجّل دخولك لتدخل بصورتك وحسابك تلقائياً"
                        : "Sign in to join with your avatar"}
                    </Link>
                  </p>
                </div>
              )}

              {error && (
                <p
                  className="text-xs font-bold text-center p-3 rounded-xl border"
                  style={{
                    color: "var(--ml-danger)",
                    borderColor: "var(--ml-danger)",
                  }}
                >
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="ml-btn-primary w-full py-4 text-base inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                {submitting
                  ? "..."
                  : user
                    ? isAr
                      ? "دخول الغرفة بحسابي مباشرة"
                      : "Join Directly with My Account"
                    : t.join.joinBtn}
                {!submitting && <Arrow className="w-4 h-4" />}
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
