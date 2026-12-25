"use client";

import { use, useEffect, useRef, useState } from "react";
import { io, type Socket } from "socket.io-client";
import {
  Bot,
  Check,
  CheckCircle2,
  Gavel,
  OctagonAlert,
  Play,
  RotateCcw,
  Sparkles,
  ThumbsDown,
  ThumbsUp,
  Trophy,
  Wifi,
  Zap,
} from "lucide-react";
import {
  wordStartsWithTargetLetter,
  type CreateLetterRushRoomInput,
  type LetterRushRoundScoreResult,
} from "@mindloop/shared";
import { useApp } from "@/providers/AppProvider";
import { ApiError, apiFetch, getWsUrl, resolveMediaUrl } from "@/lib/api";
import { PRESET_AVATARS } from "@/lib/presets";

interface StoredPlayerCreds {
  playerId: string;
  token: string;
  displayName: string;
  avatarUrl: string;
  color: string;
  isController: boolean;
}

interface LrPlayerDTO {
  id: string;
  displayName: string;
  avatarUrl: string;
  color: string;
  isController: boolean;
  isConnected: boolean;
  totalScore: number;
  lastRoundScore: number;
  filledCount: number;
}

interface LrChallengeDTO {
  key: string;
  targetPlayerId: string;
  targetPlayerName: string;
  categoryId: string;
  word: string;
  challengerId: string;
  challengerName: string;
  votes: Record<string, "ACCEPT" | "REJECT">;
}

interface LrRoomState {
  roomCode: string;
  settings: CreateLetterRushRoomInput;
  phase:
    | "LOBBY"
    | "SPINNING"
    | "TYPING"
    | "REVIEW"
    | "ROUND_RESULTS"
    | "GAME_OVER";
  currentRound: number;
  currentLetter: string;
  players: LrPlayerDTO[];
  scoring: LetterRushRoundScoreResult | null;
  myDraft?: Record<string, string>;
  activeChallenge: LrChallengeDTO | null;
  stoppedByPlayerName: string | null;
  timerEndsAt: number | null;
  serverNow: number;
}

export default function LetterRushPhonePage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = use(params);
  const roomCode = code.trim().toUpperCase();
  const { locale, user, authLoading } = useApp();
  const isAr = locale === "ar";

  const socketRef = useRef<Socket | null>(null);
  const autoJoinedRef = useRef(false);

  const [creds, setCreds] = useState<StoredPlayerCreds | null>(null);
  const [credsChecked, setCredsChecked] = useState(false);

  // Guest join form
  const [guestName, setGuestName] = useState("");
  const [selectedAvatar, setSelectedAvatar] = useState(PRESET_AVATARS[0].url);
  const [joining, setJoining] = useState(false);
  const [joinErr, setJoinErr] = useState<string | null>(null);

  const [room, setRoom] = useState<LrRoomState | null>(null);
  const [connected, setConnected] = useState(false);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [toast, setToast] = useState<string | null>(null);
  const [aiBusy, setAiBusy] = useState(false);

  const storageKey = `mindloop_lr_${roomCode}`;

  useEffect(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) setCreds(JSON.parse(raw) as StoredPlayerCreds);
    } catch {}
    setCredsChecked(true);
  }, [storageKey]);

  const performJoin = async (payload: {
    displayName?: string;
    avatarUrl?: string;
  }) => {
    setJoining(true);
    setJoinErr(null);
    try {
      const res = await apiFetch<{ join: StoredPlayerCreds }>(
        `/api/arcade/letter-rush/rooms/${roomCode}/join`,
        {
          method: "POST",
          body: JSON.stringify(payload),
        }
      );
      localStorage.setItem(storageKey, JSON.stringify(res.join));
      setCreds(res.join);
    } catch (err) {
      setJoinErr(err instanceof ApiError ? err.message : "Could not join room");
    } finally {
      setJoining(false);
    }
  };

  // Auto-join directly with logged-in account (name + avatar)!
  useEffect(() => {
    if (!credsChecked || authLoading || creds || !user || autoJoinedRef.current) {
      return;
    }
    autoJoinedRef.current = true;
    void performJoin({});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [credsChecked, authLoading, creds, user, roomCode]);

  // Connect Socket.IO once joined
  useEffect(() => {
    if (!creds) return;
    const sock = io(getWsUrl(), { withCredentials: true });
    socketRef.current = sock;

    sock.on("connect", () => {
      setConnected(true);
      sock.emit(
        "lr:join_player",
        { roomCode, token: creds.token },
        (res: { ok: boolean; error?: string }) => {
          if (!res.ok) {
            localStorage.removeItem(storageKey);
            setCreds(null);
            autoJoinedRef.current = false;
            setJoinErr(res.error || "Session expired — please re-join");
          }
        }
      );
    });
    sock.on("disconnect", () => setConnected(false));

    let lastRound = -1;
    sock.on("lr:state", (state: LrRoomState) => {
      setRoom(state);
      if (state.currentRound !== lastRound) {
        lastRound = state.currentRound;
        setAnswers(state.myDraft && Object.keys(state.myDraft).length > 0 ? state.myDraft : {});
        setToast(null);
      } else if (state.myDraft && Object.keys(state.myDraft).length > 0) {
        setAnswers((prev) =>
          Object.keys(prev).length === 0 ? state.myDraft! : prev
        );
      }
    });

    return () => {
      sock.disconnect();
      socketRef.current = null;
    };
  }, [creds, roomCode, storageKey]);

  // Synced countdown
  useEffect(() => {
    if (!room || !room.timerEndsAt) {
      setSecondsLeft(0);
      return;
    }
    const offset = Date.now() - room.serverNow;
    const endsLocal = room.timerEndsAt + offset;
    const tick = () => {
      setSecondsLeft(Math.max(0, Math.ceil((endsLocal - Date.now()) / 1000)));
    };
    tick();
    const h = window.setInterval(tick, 250);
    return () => window.clearInterval(h);
  }, [room]);

  const handleFieldChange = (catId: string, val: string) => {
    const next = { ...answers, [catId]: val };
    setAnswers(next);
    socketRef.current?.emit("lr:update_draft", { roomCode, answers: next });
  };

  const handleSlamStop = () => {
    socketRef.current?.emit(
      "lr:trigger_stop",
      { roomCode, answers },
      (res: { ok: boolean; error?: string }) => {
        if (!res.ok && res.error) setToast(res.error);
      }
    );
  };

  const handleAiJudge = () => {
    setAiBusy(true);
    socketRef.current?.emit(
      "lr:ai_judge",
      { roomCode },
      (res: { ok: boolean; error?: string }) => {
        setAiBusy(false);
        if (!res.ok && res.error) setToast(res.error);
      }
    );
  };

  // ==================== GUEST / AUTO-JOIN GATE ====================
  if (!creds) {
    if (authLoading || !credsChecked || (user && joining && !joinErr)) {
      return (
        <div className="min-h-screen flex items-center justify-center p-6 text-center">
          <p className="font-bold" style={{ color: "var(--ml-text-muted)" }}>
            {user
              ? isAr
                ? `جاري الدخول مباشرة بحسابك (${user.firstName})...`
                : `Joining directly as ${user.firstName}...`
              : "..."}
          </p>
        </div>
      );
    }

    return (
      <div className="ml-arena-bg min-h-screen flex items-center justify-center p-4">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void performJoin({
              displayName: guestName.trim(),
              avatarUrl: selectedAvatar,
            });
          }}
          className="ml-card p-6 max-w-md w-full space-y-5 border-2 ml-pop-in"
          style={{ borderColor: "var(--ml-primary)" }}
        >
          <div className="text-center space-y-1.5">
            <span
              className="inline-block px-3 py-1 rounded-full text-xs font-black font-mono"
              style={{
                backgroundColor: "var(--ml-bg-elevated)",
                color: "var(--ml-accent)",
              }}
            >
              🅰️ {roomCode}
            </span>
            <h1 className="text-2xl font-black">
              {isAr ? "ادخل سباق الحروف!" : "Join Letter Rush!"}
            </h1>
            <p className="text-xs" style={{ color: "var(--ml-text-muted)" }}>
              {isAr
                ? "اكتب اسمك واختر شخصيتك لتظهر فوراً على الشاشة الكبيرة"
                : "Pick your nickname & avatar to pop onto the TV screen"}
            </p>
          </div>

          <input
            required
            minLength={2}
            maxLength={32}
            className="ml-input text-base font-black text-center !py-3.5"
            placeholder={isAr ? "اسمك أو لقبك..." : "Your nickname..."}
            value={guestName}
            onChange={(e) => setGuestName(e.target.value)}
          />

          <div className="space-y-2">
            <div className="text-xs font-bold text-center" style={{ color: "var(--ml-text-muted)" }}>
              {isAr ? "اختر شخصيتك:" : "Choose Avatar:"}
            </div>
            <div className="grid grid-cols-4 gap-2">
              {PRESET_AVATARS.map((av) => {
                const active = selectedAvatar === av.url;
                return (
                  <button
                    key={av.id}
                    type="button"
                    onClick={() => setSelectedAvatar(av.url)}
                    className="relative p-1 rounded-2xl border-2 cursor-pointer transition"
                    style={{
                      borderColor: active ? "var(--ml-primary)" : "var(--ml-border)",
                      backgroundColor: active
                        ? "color-mix(in srgb, var(--ml-primary) 20%, transparent)"
                        : "var(--ml-bg-elevated)",
                    }}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={av.url}
                      alt={av.labelAr}
                      className="w-full aspect-square rounded-xl object-cover"
                    />
                    {active && (
                      <span
                        className="absolute -top-1 -end-1 w-5 h-5 rounded-full flex items-center justify-center"
                        style={{ backgroundColor: "var(--ml-primary)", color: "#fff" }}
                      >
                        <Check className="w-3 h-3" />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {joinErr && (
            <p className="text-xs font-bold text-center" style={{ color: "var(--ml-danger)" }}>
              {joinErr}
            </p>
          )}

          <button
            type="submit"
            disabled={joining}
            className="ml-btn-primary w-full py-4 text-base cursor-pointer"
          >
            {joining ? "..." : isAr ? "🚀 دخول اللعبة الآن!" : "🚀 Join Now!"}
          </button>
        </form>
      </div>
    );
  }

  if (!room) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6 text-center font-bold" style={{ color: "var(--ml-text-muted)" }}>
        {isAr ? "جاري الاتصال بالغرفة..." : "Connecting to room..."}
      </div>
    );
  }

  const me = room.players.find((p) => p.id === creds.playerId);
  const myRank = room.players.findIndex((p) => p.id === creds.playerId) + 1;
  const allFilled = room.settings.categories.every(
    (c) => (answers[c.id] || "").trim().length >= 2
  );
  const isController = Boolean(me?.isController || creds.isController);

  return (
    <div className="max-w-lg mx-auto px-4 py-4 space-y-4">
      {/* Player Header Bar */}
      <div
        className="ml-card p-3.5 flex items-center justify-between gap-3 border-2"
        style={{ borderColor: me?.color || creds.color }}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={resolveMediaUrl(me?.avatarUrl || creds.avatarUrl)}
            alt={creds.displayName}
            className="w-11 h-11 rounded-xl object-cover border-2 shrink-0"
            style={{ borderColor: me?.color || creds.color }}
          />
          <div className="min-w-0">
            <div className="font-black text-base truncate">
              {me?.displayName || creds.displayName}
            </div>
            <div className="text-[11px] font-bold flex items-center gap-1" style={{ color: "var(--ml-text-muted)" }}>
              <Wifi
                className="w-3 h-3"
                style={{ color: connected ? "var(--ml-success)" : "var(--ml-danger)" }}
              />
              {roomCode} • {isAr ? `المركز #${myRank || 1}` : `Rank #${myRank || 1}`}
            </div>
          </div>
        </div>

        <div className="text-end shrink-0">
          <div className="text-[10px] font-bold" style={{ color: "var(--ml-text-muted)" }}>
            {isAr ? "نقاطك" : "SCORE"}
          </div>
          <div className="text-2xl font-black" style={{ color: "var(--ml-accent)" }}>
            {me?.totalScore ?? 0}
          </div>
        </div>
      </div>

      {toast && (
        <div
          className="p-3 rounded-xl text-xs font-extrabold text-center border"
          style={{ borderColor: "var(--ml-accent)", color: "var(--ml-accent)" }}
        >
          {toast}
        </div>
      )}

      {/* ==================== LOBBY ON PHONE ==================== */}
      {room.phase === "LOBBY" && (
        <div className="ml-card p-6 text-center space-y-5">
          <Sparkles className="w-12 h-12 mx-auto" style={{ color: "var(--ml-accent)" }} />
          <div className="space-y-1">
            <h2 className="text-xl font-black">
              {isAr ? "أنت داخل السهرة! 🎉" : "You're In! 🎉"}
            </h2>
            <p className="text-xs" style={{ color: "var(--ml-text-muted)" }}>
              {isAr
                ? `اللاعبون المتصلون الآن: ${room.players.length} — شوف الشاشة الكبيرة!`
                : `Players connected: ${room.players.length} — watch the Big TV!`}
            </p>
          </div>

          {isController && (
            <button
              type="button"
              onClick={() =>
                socketRef.current?.emit("lr:start_round", { roomCode })
              }
              className="ml-btn-primary w-full py-4 text-base inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <Play className="w-5 h-5" />
              {isAr ? "🎡 ابدأ الجولة ودوّر العجلة!" : "🎡 Start & Spin Wheel!"}
            </button>
          )}
        </div>
      )}

      {/* ==================== SPINNING ON PHONE ==================== */}
      {room.phase === "SPINNING" && (
        <div className="ml-card p-10 text-center space-y-4">
          <div className="text-6xl ml-spark-pulse">🎡</div>
          <h2 className="text-2xl font-black">
            {isAr ? "استعد للكتابة!" : "Get Ready to Type!"}
          </h2>
          <p className="text-xs" style={{ color: "var(--ml-text-muted)" }}>
            {isAr
              ? "العجلة تدور على الشاشة الكبيرة..."
              : "The Letter Wheel is spinning on TV..."}
          </p>
        </div>
      )}

      {/* ==================== TYPING PHASE ON PHONE ==================== */}
      {room.phase === "TYPING" && (
        <div className="space-y-4">
          {/* Sticky Letter & Countdown Bar */}
          <div
            className="sticky top-2 z-20 ml-card p-3.5 flex items-center justify-between border-2 shadow-xl"
            style={{
              borderColor: room.stoppedByPlayerName
                ? "var(--ml-danger)"
                : "var(--ml-primary)",
            }}
          >
            <div className="flex items-center gap-3">
              <div
                className="w-14 h-14 rounded-2xl flex items-center justify-center text-4xl font-black text-white shadow"
                style={{
                  background:
                    "linear-gradient(135deg, var(--ml-primary), var(--ml-pop))",
                }}
              >
                {room.currentLetter}
              </div>
              <div>
                <div className="text-xs font-black" style={{ color: "var(--ml-text-muted)" }}>
                  {isAr ? "اكتب كلمات تبدأ بحرف:" : "Words starting with:"}
                </div>
                {room.stoppedByPlayerName ? (
                  <div className="text-xs font-black" style={{ color: "var(--ml-danger)" }}>
                    🛑 {room.stoppedByPlayerName}{" "}
                    {isAr ? "ضغط ستوب!" : "hit STOP!"}
                  </div>
                ) : (
                  <div className="text-sm font-black">
                    {isAr
                      ? `الجولة ${room.currentRound} / ${room.settings.totalRounds}`
                      : `Round ${room.currentRound} / ${room.settings.totalRounds}`}
                  </div>
                )}
              </div>
            </div>

            <div
              className="font-mono text-3xl font-black px-3 py-1 rounded-xl"
              style={{
                backgroundColor: "var(--ml-bg-elevated)",
                color: secondsLeft <= 10 ? "var(--ml-danger)" : "var(--ml-accent)",
              }}
            >
              {secondsLeft}s
            </div>
          </div>

          {/* Category Inputs */}
          <div className="space-y-3">
            {room.settings.categories.map((cat) => {
              const val = answers[cat.id] || "";
              const validStart =
                val.trim().length >= 2 &&
                wordStartsWithTargetLetter(
                  val,
                  room.currentLetter,
                  room.settings.language
                );
              const wrongStart = val.trim().length >= 2 && !validStart;

              return (
                <div key={cat.id} className="ml-card p-3.5 space-y-1.5">
                  <div className="flex items-center justify-between text-xs font-black">
                    <span>
                      {cat.emoji} {isAr ? cat.nameAr : cat.nameEn}
                    </span>
                    {validStart && (
                      <span
                        className="inline-flex items-center gap-1 text-[11px]"
                        style={{ color: "var(--ml-success)" }}
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" /> ✓
                      </span>
                    )}
                    {wrongStart && (
                      <span
                        className="text-[11px]"
                        style={{ color: "var(--ml-danger)" }}
                      >
                        {isAr
                          ? `لا يبدأ بحرف «${room.currentLetter}»`
                          : `Must start with "${room.currentLetter}"`}
                      </span>
                    )}
                  </div>
                  <input
                    className="ml-input text-base font-bold !py-3"
                    placeholder={`${isAr ? "اكتب" : "Type"} ${isAr ? cat.nameAr : cat.nameEn} (${room.currentLetter})...`}
                    value={val}
                    onChange={(e) => handleFieldChange(cat.id, e.target.value)}
                    autoComplete="off"
                  />
                </div>
              );
            })}
          </div>

          {/* GIANT STOP! BUTTON */}
          {room.settings.allowStopButton && !room.stoppedByPlayerName && (
            <button
              type="button"
              disabled={!allFilled}
              onClick={handleSlamStop}
              className="w-full py-4 rounded-2xl text-lg font-black flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed shadow-xl"
              style={{
                backgroundColor: allFilled ? "var(--ml-danger)" : "var(--ml-surface)",
                color: allFilled ? "#fff" : "var(--ml-text-muted)",
                border: "2px solid var(--ml-danger)",
              }}
            >
              <OctagonAlert className="w-6 h-6" />
              {allFilled
                ? isAr
                  ? `🛑 ستوب! أوقف الوقت (${room.settings.stopCountdownSeconds}ث للباقي)!`
                  : `🛑 STOP! (${room.settings.stopCountdownSeconds}s left for others!)`
                : isAr
                  ? "عبّي كل الخانات لتفعيل زر «ستوب!»"
                  : "Fill all fields to unlock STOP!"}
            </button>
          )}
        </div>
      )}

      {/* ==================== REVIEW & CROWD COURT ON PHONE ==================== */}
      {room.phase === "REVIEW" && room.scoring && (
        <div className="space-y-4">
          {/* LIVE CROWD COURT VOTING CARD */}
          {room.activeChallenge && (
            <div
              className="ml-card p-4 border-2 space-y-3 ml-pop-in"
              style={{ borderColor: "var(--ml-accent)" }}
            >
              <div className="flex items-center gap-2 text-xs font-black" style={{ color: "var(--ml-accent)" }}>
                <Gavel className="w-4 h-4" />
                {isAr
                  ? `محكمة الشلة على كلمة ${room.activeChallenge.targetPlayerName}:`
                  : `Crowd Court on ${room.activeChallenge.targetPlayerName}'s word:`}
              </div>
              <div className="text-2xl font-black text-center">
                «{room.activeChallenge.word}»
              </div>
              {room.activeChallenge.targetPlayerId === creds.playerId ? (
                <p className="text-xs text-center font-bold" style={{ color: "var(--ml-text-muted)" }}>
                  {isAr
                    ? "الشلة تصوّت على كلمتك الآن..."
                    : "Other players are voting on your word..."}
                </p>
              ) : (
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() =>
                      socketRef.current?.emit("lr:vote_challenge", {
                        roomCode,
                        decision: "ACCEPT",
                      })
                    }
                    className="py-3 rounded-xl font-black text-sm text-white inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    style={{ backgroundColor: "var(--ml-success)" }}
                  >
                    <ThumbsUp className="w-4 h-4" />
                    {isAr ? "مقبولة!" : "Accept!"}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      socketRef.current?.emit("lr:vote_challenge", {
                        roomCode,
                        decision: "REJECT",
                      })
                    }
                    className="py-3 rounded-xl font-black text-sm text-white inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    style={{ backgroundColor: "var(--ml-danger)" }}
                  >
                    <ThumbsDown className="w-4 h-4" />
                    {isAr ? "مرفوضة!" : "Reject!"}
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Review all categories & challenge any word */}
          <div className="space-y-3">
            {room.settings.categories.map((cat) => (
              <div key={cat.id} className="ml-card p-3.5 space-y-2">
                <div className="font-black text-sm">
                  {cat.emoji} {isAr ? cat.nameAr : cat.nameEn}
                </div>
                <div className="space-y-1.5">
                  {room.players.map((p) => {
                    const cell = room.scoring?.cells[p.id]?.[cat.id];
                    const status = cell?.status || "EMPTY";
                    const color =
                      status === "UNIQUE"
                        ? "var(--ml-success)"
                        : status === "DUPLICATE"
                          ? "var(--ml-accent)"
                          : "var(--ml-danger)";

                    return (
                      <div
                        key={p.id}
                        className="ml-card-elevated px-3 py-2 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <span className="font-bold opacity-75">
                            {p.displayName}:{" "}
                          </span>
                          <span
                            className={`font-black ${
                              status === "REJECTED" ? "line-through opacity-55" : ""
                            }`}
                          >
                            {cell?.rawText || "—"}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="font-black" style={{ color }}>
                            +{cell?.points ?? 0}
                          </span>
                          {cell?.rawText &&
                            status !== "INVALID_LETTER" &&
                            p.id !== creds.playerId && (
                              <button
                                type="button"
                                onClick={() =>
                                  socketRef.current?.emit("lr:challenge_word", {
                                    roomCode,
                                    targetPlayerId: p.id,
                                    categoryId: cat.id,
                                  })
                                }
                                className="px-2 py-1 rounded-lg text-[10px] font-black border cursor-pointer"
                                style={{
                                  borderColor: "var(--ml-border)",
                                  color: "var(--ml-accent)",
                                }}
                              >
                                ⚖️ {status === "REJECTED" ? (isAr ? "تراجع" : "Undo") : (isAr ? "اعترض" : "Challenge")}
                              </button>
                            )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>

          {isController && (
            <div className="grid grid-cols-2 gap-2 pt-2">
              <button
                type="button"
                disabled={aiBusy}
                onClick={handleAiJudge}
                className="ml-btn-secondary py-3 text-xs font-black inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Bot className="w-4 h-4" style={{ color: "var(--ml-accent)" }} />
                {aiBusy ? "..." : isAr ? "🤖 تحكيم AI" : "🤖 AI Judge"}
              </button>
              <button
                type="button"
                onClick={() =>
                  socketRef.current?.emit("lr:commit_round", { roomCode })
                }
                className="ml-btn-primary py-3 text-xs font-black inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                {isAr ? "اعتماد النقاط" : "Confirm Round"}
              </button>
            </div>
          )}
        </div>
      )}

      {/* ==================== ROUND RESULTS ON PHONE ==================== */}
      {room.phase === "ROUND_RESULTS" && (
        <div className="ml-card p-6 text-center space-y-5">
          <div className="text-xs font-black" style={{ color: "var(--ml-success)" }}>
            {isAr
              ? `كسبت هذه الجولة: +${me?.lastRoundScore ?? 0} نقطة!`
              : `Earned this round: +${me?.lastRoundScore ?? 0} pts!`}
          </div>
          <div className="text-4xl font-black" style={{ color: "var(--ml-accent)" }}>
            #{myRank} • {me?.totalScore ?? 0}
          </div>
          {isController && (
            <button
              type="button"
              onClick={() =>
                socketRef.current?.emit("lr:start_round", { roomCode })
              }
              className="ml-btn-primary w-full py-4 text-base inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <Zap className="w-5 h-5" />
              {isAr
                ? `🎡 الجولة التالية (${room.currentRound + 1})`
                : `🎡 Next Round (${room.currentRound + 1})`}
            </button>
          )}
        </div>
      )}

      {/* ==================== GAME OVER ON PHONE ==================== */}
      {room.phase === "GAME_OVER" && (
        <div className="ml-card p-6 text-center space-y-5">
          <Trophy className="w-14 h-14 mx-auto" style={{ color: "var(--ml-accent)" }} />
          <div className="space-y-1">
            <div className="text-xs font-black" style={{ color: "var(--ml-success)" }}>
              {isAr ? "انتهت السهرة!" : "Game Over!"}
            </div>
            <h2 className="text-2xl font-black">
              {isAr
                ? `الفائز: ${room.players[0]?.displayName}`
                : `Champion: ${room.players[0]?.displayName}`}
            </h2>
            <p className="text-sm font-bold" style={{ color: "var(--ml-text-muted)" }}>
              {isAr
                ? `ترتيبك: #${myRank} بمجموع ${me?.totalScore ?? 0} نقطة`
                : `Your rank: #${myRank} with ${me?.totalScore ?? 0} pts`}
            </p>
          </div>
          {isController && (
            <button
              type="button"
              onClick={() =>
                socketRef.current?.emit("lr:play_again", { roomCode })
              }
              className="ml-btn-primary w-full py-3.5 text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              {isAr ? "مباراة جديدة بنفس الجوالات!" : "Play Again!"}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
