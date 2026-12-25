"use client";

import { use, useEffect, useRef, useState } from "react";
import { io, type Socket } from "socket.io-client";
import {
  CheckCircle2,
  Crown,
  Eye,
  EyeOff,
  Play,
  RefreshCw,
  RotateCcw,
  Target,
  Vote,
  Wifi,
} from "lucide-react";
import type {
  CreateSpyLoopRoomInput,
  SpyRoundScoreSummary,
} from "@mindloop/shared";
import { useApp } from "@/providers/AppProvider";
import { ApiError, apiFetch, getWsUrl, resolveMediaUrl } from "@/lib/api";
import { PRESET_AVATARS } from "@/lib/presets";

interface StoredSpyCreds {
  playerId: string;
  token: string;
  displayName: string;
  avatarUrl: string;
  color: string;
  isController: boolean;
}

interface SpyPlayerDTO {
  id: string;
  displayName: string;
  avatarUrl: string;
  color: string;
  isController: boolean;
  totalScore: number;
  lastRoundDelta: number;
  isReady: boolean;
  hasVoted: boolean;
  isSpy: boolean;
}

interface SpyRoomState {
  roomCode: string;
  settings: CreateSpyLoopRoomInput;
  phase:
    | "LOBBY"
    | "SECRET_ROLES"
    | "DISCUSSION"
    | "VOTING"
    | "SPY_GUESS"
    | "ROUND_REVEAL"
    | "GAME_OVER";
  currentRound: number;
  category: { id: string; emoji: string; name: string } | null;
  secretWord: string;
  guessChoices: string[];
  currentDiscussionPair: {
    askerId: string;
    askerName: string;
    targetId: string;
    targetName: string;
  } | null;
  revealSummary: SpyRoundScoreSummary | null;
  mySecretCard: {
    role: "SPY" | "INSIDER";
    word: string | null;
    categoryHint: string | null;
    fellowSpyNames: string[];
    myVoteTargetId: string | null;
  } | null;
  players: SpyPlayerDTO[];
  timerEndsAt: number | null;
}

export default function SpyLoopPhonePage({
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
  const storageKey = `mindloop_sp_${roomCode}`;

  const [creds, setCreds] = useState<StoredSpyCreds | null>(null);
  const [credsChecked, setCredsChecked] = useState(false);

  const [guestName, setGuestName] = useState("");
  const [selectedAvatar, setSelectedAvatar] = useState(PRESET_AVATARS[2].url);
  const [joining, setJoining] = useState(false);
  const [joinErr, setJoinErr] = useState<string | null>(null);

  const [room, setRoom] = useState<SpyRoomState | null>(null);
  const [connected, setConnected] = useState(false);
  const [cardVisible, setCardVisible] = useState(true);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(0);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) setCreds(JSON.parse(raw) as StoredSpyCreds);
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
      const res = await apiFetch<{ join: StoredSpyCreds }>(
        `/api/arcade/spy-loop/rooms/${roomCode}/join`,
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
    if (!credsChecked || authLoading || creds || !user || autoJoinedRef.current)
      return;
    autoJoinedRef.current = true;
    void performJoin({});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [credsChecked, authLoading, creds, user]);

  useEffect(() => {
    if (!creds) return;
    const socket = io(getWsUrl(), {
      withCredentials: true,
      transports: ["websocket", "polling"],
    });
    socketRef.current = socket;

    socket.on("connect", () => {
      setConnected(true);
      socket.emit(
        "sp:join_player",
        { roomCode, token: creds.token },
        (ack: { ok: boolean; error?: string }) => {
          if (!ack?.ok) {
            localStorage.removeItem(storageKey);
            setCreds(null);
            setJoinErr(ack?.error || "Session expired — join again");
          }
        }
      );
    });

    socket.on("disconnect", () => setConnected(false));
    socket.on("sp:state", (state: SpyRoomState) => setRoom(state));

    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, [creds, roomCode, storageKey]);

  // Auto-hide secret card when entering DISCUSSION so shoulder-peeking never spoils it!
  useEffect(() => {
    if (room?.phase === "SECRET_ROLES") setCardVisible(true);
    if (room?.phase === "DISCUSSION") setCardVisible(false);
    setFeedback(null);
  }, [room?.phase, room?.currentRound]);

  useEffect(() => {
    if (!room?.timerEndsAt) {
      setSecondsLeft(0);
      return;
    }
    const tick = () =>
      setSecondsLeft(
        Math.max(0, Math.ceil((room.timerEndsAt! - Date.now()) / 1000))
      );
    tick();
    const id = setInterval(tick, 250);
    return () => clearInterval(id);
  }, [room?.timerEndsAt]);

  if (!creds) {
    return (
      <div
        className="min-h-screen flex items-center justify-center p-5 text-white"
        style={{
          background:
            "radial-gradient(circle at 50% 0%, #311022 0%, #090710 75%)",
        }}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (guestName.trim().length < 2) return;
            void performJoin({
              displayName: guestName.trim(),
              avatarUrl: selectedAvatar,
            });
          }}
          className="w-full max-w-sm p-6 rounded-3xl border-2 border-rose-500/50 bg-[#130D20]/95 space-y-5 shadow-2xl"
        >
          <div className="text-center space-y-1.5">
            <div className="text-5xl">🕵️</div>
            <h1 className="text-2xl font-black text-rose-300">
              {isAr ? "برا السالفة / الجاسوس" : "Spy / Imposter Loop"}
            </h1>
            <div
              dir="ltr"
              className="text-xs font-black tracking-[0.2em] text-amber-300"
            >
              {roomCode}
            </div>
          </div>

          <div className="space-y-2">
            <label className="text-xs font-black text-slate-300 block">
              {isAr ? "اسمك في السهرة" : "Your Player Name"}
            </label>
            <input
              required
              minLength={2}
              maxLength={32}
              value={guestName}
              onChange={(e) => setGuestName(e.target.value)}
              placeholder={isAr ? "مثال: خالد..." : "Your name..."}
              className="w-full px-4 py-3.5 rounded-2xl bg-[#1C122E] border border-rose-800 text-white font-bold text-base focus:outline-none focus:border-rose-400"
            />
          </div>

          <div className="space-y-2">
            <label className="text-xs font-black text-slate-300 block">
              {isAr ? "اختر صورتك" : "Pick Your Avatar"}
            </label>
            <div className="grid grid-cols-4 gap-2">
              {PRESET_AVATARS.map((av) => (
                <button
                  key={av.id}
                  type="button"
                  onClick={() => setSelectedAvatar(av.url)}
                  className={`p-1 rounded-2xl border-2 transition cursor-pointer ${
                    selectedAvatar === av.url
                      ? "border-rose-400 bg-rose-500/20 scale-105"
                      : "border-rose-950 bg-[#1A112A]"
                  }`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={av.url}
                    alt={av.labelEn}
                    className="w-full aspect-square rounded-xl object-cover"
                  />
                </button>
              ))}
            </div>
          </div>

          {joinErr && (
            <p className="text-xs font-bold text-rose-400 text-center">
              {joinErr}
            </p>
          )}

          <button
            type="submit"
            disabled={joining}
            className="w-full py-4 rounded-2xl font-black text-base bg-rose-600 hover:bg-rose-500 cursor-pointer"
          >
            {joining
              ? "..."
              : isAr
                ? "🕵️ ادخل السهرة!"
                : "🕵️ Join the Mission!"}
          </button>
        </form>
      </div>
    );
  }

  if (!room) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#090710] text-white">
        <div className="text-center space-y-2">
          <div className="text-4xl animate-bounce">🕵️</div>
          <p className="text-sm font-bold text-slate-300">
            {isAr ? "جاري الاتصال بالغرفة..." : "Connecting to room..."}
          </p>
        </div>
      </div>
    );
  }

  const me = room.players.find((p) => p.id === creds.playerId);
  const myRank = room.players.findIndex((p) => p.id === creds.playerId) + 1;
  const card = room.mySecretCard;
  const isArabicGame = room.settings.language === "AR";

  const handleVote = (targetPlayerId: string) => {
    setFeedback(null);
    socketRef.current?.emit(
      "sp:submit_vote",
      { roomCode: room.roomCode, targetPlayerId },
      (ack: { ok: boolean; error?: string }) => {
        if (!ack?.ok && ack?.error) setFeedback(ack.error);
      }
    );
  };

  const handleSpyGuess = (word: string) => {
    setFeedback(null);
    socketRef.current?.emit(
      "sp:spy_guess",
      { roomCode: room.roomCode, word },
      (ack: { ok: boolean; error?: string }) => {
        if (!ack?.ok && ack?.error) setFeedback(ack.error);
      }
    );
  };

  return (
    <div
      className="min-h-screen flex flex-col text-white"
      style={{
        background:
          "radial-gradient(circle at 50% 0%, #311022 0%, #090710 75%)",
      }}
    >
      {/* Top Player Bar */}
      <header className="px-4 py-3 border-b border-rose-900/50 bg-[#08060F]/90 flex items-center justify-between gap-2 sticky top-0 z-20">
        <div className="flex items-center gap-2.5 min-w-0">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={resolveMediaUrl(creds.avatarUrl)}
            alt={creds.displayName}
            className="w-9 h-9 rounded-full object-cover border-2 shrink-0"
            style={{ borderColor: creds.color }}
          />
          <div className="min-w-0">
            <div className="font-black text-sm truncate">
              {creds.displayName}
            </div>
            <div className="text-[11px] font-bold text-amber-300">
              {me?.totalScore ?? 0} {isAr ? "نقطة" : "PTS"}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {room.timerEndsAt && (
            <span className="px-3 py-1 rounded-full text-xs font-black bg-amber-500/20 text-amber-300 border border-amber-400/50 tabular-nums">
              ⏱ {secondsLeft}s
            </span>
          )}
          <span
            className={`w-2.5 h-2.5 rounded-full ${
              connected ? "bg-emerald-400" : "bg-red-500"
            }`}
          />
        </div>
      </header>

      <main className="flex-1 p-4 max-w-md w-full mx-auto flex flex-col justify-center space-y-4">
        {/* ==================== LOBBY ==================== */}
        {room.phase === "LOBBY" && (
          <div className="p-6 rounded-3xl border border-rose-500/40 bg-[#130D20]/90 text-center space-y-4">
            <div className="text-5xl">🕵️</div>
            <h2 className="text-xl font-black text-rose-300">
              {isAr ? "أنت داخل غرفة برا السالفة!" : "You're in the Spy Lobby!"}
            </h2>
            <p className="text-xs text-slate-300">
              {isAr
                ? `عدد اللاعبين الآن: ${room.players.length} (يلزم 3 لاعبين على الأقل)`
                : `Players joined: ${room.players.length} (minimum 3 needed)`}
            </p>
            <div className="flex items-center justify-center gap-1.5 text-xs font-bold text-emerald-400">
              <Wifi className="w-4 h-4" />
              {isAr ? "متصل لحظياً" : "Connected Live"}
            </div>

            {me?.isController && (
              <button
                type="button"
                disabled={room.players.length < 3}
                onClick={() =>
                  socketRef.current?.emit("sp:start_round", {
                    roomCode: room.roomCode,
                  })
                }
                className="w-full py-4 rounded-2xl font-black text-base bg-rose-600 hover:bg-rose-500 disabled:opacity-40 inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <Play className="w-5 h-5 fill-current" />
                {isAr ? "ابدأ الجولة الآن!" : "Start Round Now!"}
              </button>
            )}
          </div>
        )}

        {/* ==================== SECRET ROLES & DISCUSSION ==================== */}
        {(room.phase === "SECRET_ROLES" || room.phase === "DISCUSSION") &&
          card &&
          me && (
            <div className="space-y-4">
              {/* Privacy Toggle Secret Role Card */}
              <div
                className={`p-6 rounded-3xl border-2 text-center space-y-4 transition-all ${
                  !cardVisible
                    ? "border-slate-700 bg-[#140F22]"
                    : card.role === "SPY"
                      ? "border-rose-500 bg-gradient-to-b from-rose-950/75 to-[#150C1F] shadow-[0_0_45px_-10px_rgba(239,68,68,0.65)]"
                      : "border-emerald-400 bg-gradient-to-b from-emerald-950/60 to-[#0F172A] shadow-[0_0_45px_-10px_rgba(16,185,129,0.5)]"
                }`}
              >
                <button
                  type="button"
                  onClick={() => setCardVisible((v) => !v)}
                  className="mx-auto px-4 py-1.5 rounded-full text-xs font-black bg-black/40 border border-white/15 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {cardVisible ? (
                    <>
                      <EyeOff className="w-3.5 h-3.5" />
                      {isAr ? "إخفاء بطاقتي السرية" : "Hide My Secret Card"}
                    </>
                  ) : (
                    <>
                      <Eye className="w-3.5 h-3.5" />
                      {isAr ? "اضغط لإظهار بطاقتي" : "Tap to Peek at Role"}
                    </>
                  )}
                </button>

                {!cardVisible ? (
                  <div className="py-8 space-y-2">
                    <div className="text-4xl">🔒</div>
                    <p className="text-sm font-black text-slate-300">
                      {isAr
                        ? "البطاقة مخفية لحمايتك من التلصص!"
                        : "Card hidden to block peeking!"}
                    </p>
                  </div>
                ) : card.role === "SPY" ? (
                  <div className="space-y-3 py-2">
                    <div className="text-5xl">🕵️</div>
                    <div className="text-xs font-black text-rose-300 uppercase tracking-widest">
                      {isAr ? "مهمة سرية للغاية" : "TOP SECRET MISSION"}
                    </div>
                    <h2 className="text-3xl font-black text-white">
                      {isAr ? "أنت برا السالفة!" : "YOU ARE THE SPY!"}
                    </h2>
                    {card.categoryHint && (
                      <div className="inline-block px-4 py-1.5 rounded-xl bg-amber-500/20 border border-amber-400/50 text-amber-200 text-sm font-black">
                        {isAr ? "التصنيف:" : "Category:"} {card.categoryHint}
                      </div>
                    )}
                    {card.fellowSpyNames.length > 0 && (
                      <p className="text-xs font-bold text-rose-200">
                        🤝 {isAr ? "شريكك الجاسوس:" : "Fellow Spy:"}{" "}
                        {card.fellowSpyNames.join("، ")}
                      </p>
                    )}
                    <p className="text-xs text-slate-300 leading-relaxed">
                      {isAr
                        ? "موّه على الشباب، اسمع إجاباتهم، وحاول تفهم الكلمة السرية بدون ما يشكّون فيك!"
                        : "Blend in, listen closely, and deduce the secret word without getting exposed!"}
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3 py-2">
                    <div className="text-5xl">🤫</div>
                    <div className="text-xs font-black text-emerald-300">
                      {isAr ? "أنت داخل السالفة!" : "YOU ARE AN INSIDER!"}
                    </div>
                    {card.categoryHint && (
                      <div className="text-xs font-bold text-slate-300">
                        {card.categoryHint}
                      </div>
                    )}
                    <div
                      dir={isArabicGame ? "rtl" : "ltr"}
                      className="py-4 px-5 rounded-2xl bg-emerald-500/20 border border-emerald-400/60 text-3xl font-black text-white"
                    >
                      {card.word}
                    </div>
                    <p className="text-xs text-slate-300">
                      {isAr
                        ? "لا تنطق الكلمة مباشرة! اسأل وجاوب بذكاء لتكشف الجاسوس!"
                        : "Don't say the word directly! Ask clever questions to spot the Spy!"}
                    </p>
                  </div>
                )}
              </div>

              {room.phase === "SECRET_ROLES" && (
                <button
                  type="button"
                  disabled={me.isReady}
                  onClick={() =>
                    socketRef.current?.emit("sp:ready_role", {
                      roomCode: room.roomCode,
                    })
                  }
                  className={`w-full py-4 rounded-2xl font-black text-base inline-flex items-center justify-center gap-2 cursor-pointer ${
                    me.isReady
                      ? "bg-emerald-900/50 border border-emerald-400 text-emerald-300"
                      : "bg-emerald-600 hover:bg-emerald-500 text-white"
                  }`}
                >
                  <CheckCircle2 className="w-5 h-5" />
                  {me.isReady
                    ? isAr
                      ? "✅ جاهز — بانتظار البقية..."
                      : "✅ Ready — Waiting for others..."
                    : isAr
                      ? "فهمت دوري — جاهز!"
                      : "Got My Role — I'm Ready!"}
                </button>
              )}

              {room.phase === "DISCUSSION" && room.currentDiscussionPair && (
                <div className="p-4 rounded-2xl border border-rose-900/60 bg-[#150E24] text-center space-y-3">
                  <div className="text-xs font-black text-amber-300">
                    🗣️ {room.currentDiscussionPair.askerName}{" "}
                    {isAr ? "يسأل" : "asks"}{" "}
                    {room.currentDiscussionPair.targetName}
                  </div>
                  {me.isController && (
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          socketRef.current?.emit("sp:next_pair", {
                            roomCode: room.roomCode,
                          })
                        }
                        className="flex-1 py-3 rounded-xl bg-[#221738] text-xs font-black inline-flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <RefreshCw className="w-4 h-4 text-amber-300" />
                        {isAr ? "الزوج التالي" : "Next Pair"}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          socketRef.current?.emit("sp:force_advance", {
                            roomCode: room.roomCode,
                          })
                        }
                        className="flex-1 py-3 rounded-xl bg-rose-600 text-xs font-black inline-flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Vote className="w-4 h-4" />
                        {isAr ? "افتح التصويت" : "Open Vote"}
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

        {/* ==================== VOTING ==================== */}
        {room.phase === "VOTING" && me && (
          <div className="space-y-4">
            <div className="text-center space-y-1">
              <h2 className="text-2xl font-black text-rose-300">
                🗳️ {isAr ? "صوّت على الجاسوس!" : "Vote for the Spy!"}
              </h2>
              <p className="text-xs text-slate-300">
                {isAr
                  ? "اضغط على الشخص الذي تشك أنه «برا السالفة»"
                  : "Tap the player you suspect is the Spy"}
              </p>
            </div>

            {me.hasVoted ? (
              <div className="p-6 rounded-3xl border-2 border-emerald-400 bg-emerald-950/35 text-center space-y-2">
                <CheckCircle2 className="w-10 h-10 text-emerald-400 mx-auto" />
                <h3 className="text-lg font-black text-emerald-300">
                  {isAr ? "تم إرسال صوتك!" : "Vote Locked In!"}
                </h3>
                <p className="text-xs text-slate-300">
                  {isAr
                    ? "راقب التلفزيون لمعرفة من هو الجاسوس الحقيقي..."
                    : "Watch the TV for the Spy reveal..."}
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {room.players
                  .filter((p) => p.id !== creds.playerId)
                  .map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => handleVote(p.id)}
                      className="w-full p-3.5 rounded-2xl border-2 border-rose-900/70 bg-[#160F26] hover:border-rose-400 active:scale-[0.98] flex items-center gap-3 transition cursor-pointer"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={resolveMediaUrl(p.avatarUrl)}
                        alt={p.displayName}
                        className="w-12 h-12 rounded-full object-cover border-2"
                        style={{ borderColor: p.color }}
                      />
                      <span className="font-black text-lg flex-1 text-start">
                        {p.displayName}
                      </span>
                      <Vote className="w-5 h-5 text-rose-400" />
                    </button>
                  ))}
              </div>
            )}

            {feedback && (
              <p className="text-xs font-bold text-rose-400 text-center">
                {feedback}
              </p>
            )}
          </div>
        )}

        {/* ==================== SPY FINAL GUESS ==================== */}
        {room.phase === "SPY_GUESS" && card && (
          <div className="space-y-4 text-center">
            {card.role === "SPY" ? (
              <>
                <div className="p-4 rounded-2xl border border-amber-400 bg-amber-950/40 space-y-1">
                  <div className="text-lg font-black text-amber-300 flex items-center justify-center gap-2">
                    <Target className="w-5 h-5" />
                    {isAr
                      ? "فرصتك الذهبية (+150 نقطة)!"
                      : "Your Final Shot (+150 pts)!"}
                  </div>
                  <p className="text-xs text-slate-200">
                    {isAr
                      ? "اختر الكلمة التي تعتقد أن الشباب كانوا يتكلمون عنها:"
                      : "Pick the secret word everyone was talking about:"}
                  </p>
                </div>

                <div
                  dir={isArabicGame ? "rtl" : "ltr"}
                  className="grid grid-cols-2 gap-2.5"
                >
                  {room.guessChoices.map((word) => (
                    <button
                      key={word}
                      type="button"
                      onClick={() => handleSpyGuess(word)}
                      className="p-4 rounded-2xl border-2 border-amber-400/50 bg-[#1B122E] hover:bg-amber-500/25 active:scale-95 font-black text-base text-white cursor-pointer transition"
                    >
                      {word}
                    </button>
                  ))}
                </div>
              </>
            ) : (
              <div className="p-7 rounded-3xl border-2 border-rose-500/50 bg-[#150E24] space-y-3">
                <div className="text-5xl animate-pulse">🎯</div>
                <h2 className="text-xl font-black text-amber-300">
                  {isAr
                    ? "الجاسوس يخمن الكلمة الآن!"
                    : "The Spy is Guessing the Word!"}
                </h2>
                <p className="text-xs text-slate-300">
                  {isAr
                    ? "راقب شاشة التلفزيون — يا رب ما يعرفها!"
                    : "Watch the big TV screen — hope they miss!"}
                </p>
              </div>
            )}
          </div>
        )}

        {/* ==================== ROUND REVEAL ==================== */}
        {room.phase === "ROUND_REVEAL" && room.revealSummary && me && (
          <div className="space-y-4 text-center">
            <div className="p-6 rounded-3xl border-2 border-emerald-400 bg-[#130D20] space-y-3">
              <div className="text-xs font-black text-emerald-300">
                ✅ {isAr ? "الكلمة السرية كانت" : "SECRET WORD"}
              </div>
              <div className="text-3xl font-black text-white">
                {room.revealSummary.secretWord}
              </div>
              <div className="text-2xl font-black text-amber-300">
                {me.lastRoundDelta > 0
                  ? `+${me.lastRoundDelta} ${isAr ? "نقطة!" : "PTS!"}`
                  : isAr
                    ? "0 نقاط هذه الجولة"
                    : "0 pts this round"}
              </div>
              <div className="text-xs font-bold text-slate-300">
                {isAr ? "مجموعك:" : "Total:"} {me.totalScore} • #{myRank}
              </div>
            </div>

            {me.isController && (
              <button
                type="button"
                onClick={() =>
                  socketRef.current?.emit("sp:start_round", {
                    roomCode: room.roomCode,
                  })
                }
                className="w-full py-4 rounded-2xl font-black text-base bg-rose-600 hover:bg-rose-500 inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <Play className="w-5 h-5 fill-current" />
                {room.currentRound >= room.settings.totalRounds
                  ? isAr
                    ? "النتائج النهائية 🏆"
                    : "Final Results 🏆"
                  : isAr
                    ? "الجولة التالية"
                    : "Next Round"}
              </button>
            )}
          </div>
        )}

        {/* ==================== GAME OVER ==================== */}
        {room.phase === "GAME_OVER" && me && (
          <div className="p-6 rounded-3xl border-2 border-amber-400 bg-[#130D20] text-center space-y-4">
            <div className="text-5xl">
              {myRank === 1 ? "👑" : myRank === 2 ? "🥈" : "🕵️"}
            </div>
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-400/20 text-amber-300 text-xs font-black">
              <Crown className="w-3.5 h-3.5" />
              {isAr ? `المركز #${myRank}` : `Rank #${myRank}`}
            </div>
            <div className="text-4xl font-black text-amber-300">
              {me.totalScore} {isAr ? "نقطة" : "PTS"}
            </div>
            {me.isController && (
              <button
                type="button"
                onClick={() =>
                  socketRef.current?.emit("sp:play_again", {
                    roomCode: room.roomCode,
                  })
                }
                className="w-full py-4 rounded-2xl font-black text-base bg-rose-600 hover:bg-rose-500 inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <RotateCcw className="w-5 h-5" />
                {isAr ? "سهرة جديدة!" : "Play Again!"}
              </button>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
