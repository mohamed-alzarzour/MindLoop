"use client";

import { use, useEffect, useRef, useState } from "react";
import { io, type Socket } from "socket.io-client";
import {
  Check,
  CheckCircle2,
  Dices,
  Play,
  RotateCcw,
  Send,
  Sparkles,
  Trophy,
  Wifi,
} from "lucide-react";
import type { CreateBluffLoopRoomInput } from "@mindloop/shared";
import { useApp } from "@/providers/AppProvider";
import { ApiError, apiFetch, getWsUrl, resolveMediaUrl } from "@/lib/api";
import { PRESET_AVATARS } from "@/lib/presets";

interface StoredBfCreds {
  playerId: string;
  token: string;
  displayName: string;
  avatarUrl: string;
  color: string;
  isController: boolean;
}

interface BfPlayerDTO {
  id: string;
  displayName: string;
  avatarUrl: string;
  color: string;
  isController: boolean;
  totalScore: number;
  lastRoundDelta: number;
}

interface BfRoomState {
  roomCode: string;
  settings: CreateBluffLoopRoomInput;
  phase: "LOBBY" | "WRITING_LIES" | "VOTING" | "REVEAL" | "GAME_OVER";
  currentRound: number;
  isFinalDouble: boolean;
  prompt: {
    category: string;
    text: string;
    truth: string;
    funFact: string;
  } | null;
  votingOptions: Array<{ id: string; text: string; isMine: boolean }>;
  myVoteOptionId: string | null;
  mySubmittedLie: string | null;
  players: BfPlayerDTO[];
  timerEndsAt: number | null;
  serverNow: number;
}

export default function BluffLoopPhonePage({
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
  const storageKey = `mindloop_bf_${roomCode}`;

  const [creds, setCreds] = useState<StoredBfCreds | null>(null);
  const [credsChecked, setCredsChecked] = useState(false);

  const [guestName, setGuestName] = useState("");
  const [selectedAvatar, setSelectedAvatar] = useState(PRESET_AVATARS[4].url);
  const [joining, setJoining] = useState(false);
  const [joinErr, setJoinErr] = useState<string | null>(null);

  const [room, setRoom] = useState<BfRoomState | null>(null);
  const [connected, setConnected] = useState(false);
  const [lieInput, setLieInput] = useState("");
  const [feedback, setFeedback] = useState<string | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(0);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) setCreds(JSON.parse(raw) as StoredBfCreds);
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
      const res = await apiFetch<{ join: StoredBfCreds }>(
        `/api/arcade/bluff-loop/rooms/${roomCode}/join`,
        { method: "POST", body: JSON.stringify(payload) }
      );
      localStorage.setItem(storageKey, JSON.stringify(res.join));
      setCreds(res.join);
    } catch (err) {
      setJoinErr(err instanceof ApiError ? err.message : "Join failed");
    } finally {
      setJoining(false);
    }
  };

  useEffect(() => {
    if (!credsChecked || authLoading || creds || !user || autoJoinedRef.current) {
      return;
    }
    autoJoinedRef.current = true;
    void performJoin({});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [credsChecked, authLoading, creds, user, roomCode]);

  useEffect(() => {
    if (!creds) return;
    const sock = io(getWsUrl(), { withCredentials: true });
    socketRef.current = sock;

    sock.on("connect", () => {
      setConnected(true);
      sock.emit(
        "bf:join_player",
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
    sock.on("bf:state", (state: BfRoomState) => {
      setRoom(state);
      if (state.currentRound !== lastRound && state.phase === "WRITING_LIES") {
        lastRound = state.currentRound;
        setLieInput("");
        setFeedback(null);
      }
    });

    return () => {
      sock.disconnect();
      socketRef.current = null;
    };
  }, [creds, roomCode, storageKey]);

  useEffect(() => {
    if (!room || !room.timerEndsAt) {
      setSecondsLeft(0);
      return;
    }
    const offset = Date.now() - room.serverNow;
    const endsLocal = room.timerEndsAt + offset;
    const tick = () =>
      setSecondsLeft(Math.max(0, Math.ceil((endsLocal - Date.now()) / 1000)));
    tick();
    const h = window.setInterval(tick, 250);
    return () => window.clearInterval(h);
  }, [room]);

  if (!creds) {
    if (authLoading || !credsChecked || (user && joining && !joinErr)) {
      return (
        <div className="min-h-screen flex items-center justify-center p-6 text-center font-bold" style={{ color: "var(--ml-text-muted)" }}>
          {user
            ? isAr
              ? `جاري الدخول مباشرة بحسابك (${user.firstName})...`
              : `Joining directly as ${user.firstName}...`
            : "..."}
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
          style={{ borderColor: "#EC4899" }}
        >
          <div className="text-center space-y-1">
            <span className="inline-block px-3 py-1 rounded-full text-xs font-black font-mono" style={{ backgroundColor: "var(--ml-bg-elevated)", color: "var(--ml-accent)" }}>
              🎭 {roomCode}
            </span>
            <h1 className="text-2xl font-black">
              {isAr ? "ادخل سهرة الفخ والكذّاب!" : "Join Bluff Loop!"}
            </h1>
          </div>

          <input
            required
            minLength={2}
            className="ml-input text-base font-black text-center !py-3.5"
            placeholder={isAr ? "اسمك أو لقبك..." : "Your nickname..."}
            value={guestName}
            onChange={(e) => setGuestName(e.target.value)}
          />

          <div className="grid grid-cols-4 gap-2">
            {PRESET_AVATARS.map((av) => {
              const active = selectedAvatar === av.url;
              return (
                <button
                  key={av.id}
                  type="button"
                  onClick={() => setSelectedAvatar(av.url)}
                  className="relative p-1 rounded-2xl border-2 cursor-pointer"
                  style={{
                    borderColor: active ? "#EC4899" : "var(--ml-border)",
                  }}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={av.url}
                    alt={av.labelAr}
                    className="w-full aspect-square rounded-xl object-cover"
                  />
                  {active && (
                    <span className="absolute -top-1 -end-1 w-5 h-5 rounded-full flex items-center justify-center bg-pink-500 text-white">
                      <Check className="w-3 h-3" />
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {joinErr && (
            <p className="text-xs font-bold text-center" style={{ color: "var(--ml-danger)" }}>
              {joinErr}
            </p>
          )}

          <button type="submit" disabled={joining} className="ml-btn-primary w-full py-4 text-base cursor-pointer">
            {joining ? "..." : isAr ? "🚀 دخول السهرة!" : "🚀 Join Party!"}
          </button>
        </form>
      </div>
    );
  }

  if (!room) {
    return (
      <div className="min-h-screen flex items-center justify-center font-bold" style={{ color: "var(--ml-text-muted)" }}>
        {isAr ? "جاري الاتصال..." : "Connecting..."}
      </div>
    );
  }

  const me = room.players.find((p) => p.id === creds.playerId);
  const myRank = room.players.findIndex((p) => p.id === creds.playerId) + 1;
  const isController = Boolean(me?.isController || creds.isController);

  const handleSubmitLie = (e: React.FormEvent) => {
    e.preventDefault();
    if (!lieInput.trim()) return;
    setFeedback(null);
    socketRef.current?.emit(
      "bf:submit_lie",
      { roomCode, text: lieInput },
      (res: { ok: boolean; code?: string; error?: string }) => {
        if (!res.ok) {
          if (res.code === "MATCHED_TRUTH") {
            setFeedback(
              isAr
                ? "🎯 يا عبقري! أنت كتبت الحقيقة نفسها — اكتب كذبة مختلفة لتخدع الشلة!"
                : "🎯 Genius! You typed the REAL truth — write a fake lie to fool everyone!"
            );
            setLieInput("");
          } else {
            setFeedback(res.error || "Failed");
          }
        }
      }
    );
  };

  const handleSuggestDecoy = () => {
    socketRef.current?.emit(
      "bf:suggest_decoy",
      { roomCode },
      (res: { ok: boolean; decoy?: string }) => {
        if (res.ok && res.decoy) setLieInput(res.decoy);
      }
    );
  };

  return (
    <div className="max-w-md mx-auto px-4 py-4 space-y-4">
      {/* Player Header */}
      <div
        className="ml-card p-3.5 flex items-center justify-between gap-2 border-2"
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
              <Wifi className="w-3 h-3" style={{ color: connected ? "var(--ml-success)" : "var(--ml-danger)" }} />
              {roomCode} • #{myRank || 1}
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

      {/* LOBBY */}
      {room.phase === "LOBBY" && (
        <div className="ml-card p-6 text-center space-y-5">
          <Sparkles className="w-12 h-12 mx-auto text-pink-400" />
          <div className="space-y-1">
            <h2 className="text-xl font-black">
              {isAr ? "أنت جاهز للخداع! 🎭" : "Ready to Bluff! 🎭"}
            </h2>
            <p className="text-xs" style={{ color: "var(--ml-text-muted)" }}>
              {isAr
                ? `اللاعبون المتصلون: ${room.players.length} — شوف الشاشة الكبيرة`
                : `Players connected: ${room.players.length} — watch the TV`}
            </p>
          </div>
          {isController && (
            <button
              type="button"
              onClick={() =>
                socketRef.current?.emit("bf:start_round", { roomCode })
              }
              className="ml-btn-primary w-full py-4 text-base inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <Play className="w-5 h-5" />
              {isAr ? "🎭 ابدأ الجولة الأولى!" : "🎭 Start Round 1!"}
            </button>
          )}
        </div>
      )}

      {/* WRITING LIES */}
      {room.phase === "WRITING_LIES" && room.prompt && (
        <div className="space-y-4">
          <div className="ml-card p-4 space-y-2 border-2" style={{ borderColor: "#EC4899" }}>
            <div className="flex items-center justify-between text-xs font-black">
              <span className="text-pink-400">🎭 {room.prompt.category}</span>
              <span className="font-mono text-xl" style={{ color: secondsLeft <= 10 ? "var(--ml-danger)" : "var(--ml-accent)" }}>
                {secondsLeft}s
              </span>
            </div>
            <p className="font-black text-base leading-relaxed">
              {room.prompt.text}
            </p>
          </div>

          {room.mySubmittedLie ? (
            <div className="ml-card p-6 text-center space-y-3">
              <CheckCircle2 className="w-12 h-12 mx-auto text-emerald-400" />
              <div className="font-black text-base">
                {isAr ? "تم إرسال فخك بنجاح! 🤫" : "Your bluff is locked in! 🤫"}
              </div>
              <div className="text-sm font-bold px-3 py-1.5 rounded-xl bg-[var(--ml-bg-elevated)]">
                «{room.mySubmittedLie}»
              </div>
              <p className="text-xs" style={{ color: "var(--ml-text-muted)" }}>
                {isAr ? "بانتظار باقي اللاعبين..." : "Waiting for other players..."}
              </p>
            </div>
          ) : (
            <form onSubmit={handleSubmitLie} className="ml-card p-4 space-y-3">
              <label className="text-xs font-black block">
                {isAr ? "اكتب كذبة مقنعة لتخدع الشلة:" : "Write a convincing lie:"}
              </label>
              <input
                autoFocus
                required
                minLength={2}
                maxLength={70}
                className="ml-input text-base font-black !py-3.5"
                placeholder={isAr ? "اكتب فخك هنا..." : "Type your bluff..."}
                value={lieInput}
                onChange={(e) => setLieInput(e.target.value)}
              />
              {feedback && (
                <p className="text-xs font-extrabold p-2.5 rounded-xl border border-amber-400 text-amber-300">
                  {feedback}
                </p>
              )}
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={handleSuggestDecoy}
                  className="ml-btn-secondary px-3.5 py-3 text-xs font-black inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Dices className="w-4 h-4 text-pink-400" />
                  {isAr ? "اقترح لي كذبة" : "Decoy Me"}
                </button>
                <button
                  type="submit"
                  className="ml-btn-primary flex-1 py-3 text-sm inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Send className="w-4 h-4" />
                  {isAr ? "إرسال الفخ!" : "Lock Bluff!"}
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      {/* VOTING */}
      {room.phase === "VOTING" && (
        <div className="space-y-3">
          <div className="ml-card p-3.5 flex items-center justify-between border-2 border-amber-400">
            <span className="text-xs font-black text-amber-300">
              🔍 {isAr ? "اختر الإجابة الحقيقية!" : "Pick the REAL truth!"}
            </span>
            <span className="font-mono text-xl font-black text-amber-400">
              {secondsLeft}s
            </span>
          </div>

          {room.myVoteOptionId ? (
            <div className="ml-card p-6 text-center space-y-2">
              <CheckCircle2 className="w-10 h-10 mx-auto text-emerald-400" />
              <div className="font-black text-base">
                {isAr ? "تم تسجيل صوتك! شوف الشاشة..." : "Vote locked! Watch TV..."}
              </div>
            </div>
          ) : (
            <div className="space-y-2.5">
              {room.votingOptions.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  disabled={opt.isMine}
                  onClick={() =>
                    socketRef.current?.emit("bf:submit_vote", {
                      roomCode,
                      optionId: opt.id,
                    })
                  }
                  className="ml-card w-full p-4 text-start font-black text-base flex items-center justify-between gap-2 border-2 transition cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed hover:border-amber-400"
                  style={{ borderColor: "var(--ml-border)" }}
                >
                  <span>{opt.text}</span>
                  {opt.isMine && (
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-pink-500/20 text-pink-300 shrink-0">
                      {isAr ? "كذبتك 🎭" : "Your Lie"}
                    </span>
                  )}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* REVEAL */}
      {room.phase === "REVEAL" && room.prompt && (
        <div className="ml-card p-6 text-center space-y-4">
          <div className="text-xs font-black text-emerald-400">
            {isAr ? "الحقيقة كانت:" : "The real truth was:"}
          </div>
          <div className="text-2xl font-black text-emerald-300">
            «{room.prompt.truth}»
          </div>
          <div className="text-lg font-black" style={{ color: "var(--ml-accent)" }}>
            {isAr
              ? `كسبت هذه الجولة: +${me?.lastRoundDelta ?? 0} نقطة!`
              : `Round earned: +${me?.lastRoundDelta ?? 0} pts!`}
          </div>
          {isController && (
            <button
              type="button"
              onClick={() =>
                socketRef.current?.emit("bf:start_round", { roomCode })
              }
              className="ml-btn-primary w-full py-3.5 text-sm cursor-pointer"
            >
              {room.currentRound >= room.settings.totalRounds
                ? isAr
                  ? "🏆 إعلان الفائز!"
                  : "🏆 Final Podium!"
                : isAr
                  ? `الجولة التالية (${room.currentRound + 1})`
                  : `Next Round (${room.currentRound + 1})`}
            </button>
          )}
        </div>
      )}

      {/* GAME OVER */}
      {room.phase === "GAME_OVER" && (
        <div className="ml-card p-6 text-center space-y-4">
          <Trophy className="w-14 h-14 mx-auto text-yellow-400" />
          <h2 className="text-2xl font-black">
            {isAr
              ? `الفائز: ${room.players[0]?.displayName}!`
              : `Champion: ${room.players[0]?.displayName}!`}
          </h2>
          <p className="text-sm font-bold" style={{ color: "var(--ml-text-muted)" }}>
            {isAr
              ? `ترتيبك: #${myRank} بمجموع ${me?.totalScore ?? 0} نقطة`
              : `Your rank: #${myRank} with ${me?.totalScore ?? 0} pts`}
          </p>
          {isController && (
            <button
              type="button"
              onClick={() =>
                socketRef.current?.emit("bf:play_again", { roomCode })
              }
              className="ml-btn-primary w-full py-3.5 text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              {isAr ? "مباراة جديدة!" : "Play Again!"}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
