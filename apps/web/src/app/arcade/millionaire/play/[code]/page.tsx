"use client";

import { use, useEffect, useRef, useState } from "react";
import { io, type Socket } from "socket.io-client";
import {
  BarChart3,
  CheckCircle2,
  Crown,
  Lock,
  LogOut,
  PhoneCall,
  Play,
  RotateCcw,
  Scissors,
  Shield,
  Sparkles,
  Trophy,
  Wifi,
  XCircle,
} from "lucide-react";
import {
  formatMillionaireMoney,
  type CreateMillionaireRoomInput,
  type MillionaireLadderStep,
  type MillionaireLifelineKey,
} from "@mindloop/shared";
import { useApp } from "@/providers/AppProvider";
import { ApiError, apiFetch, getWsUrl, resolveMediaUrl } from "@/lib/api";
import { PRESET_AVATARS } from "@/lib/presets";

interface StoredMlCreds {
  playerId: string;
  token: string;
  displayName: string;
  avatarUrl: string;
  color: string;
  isController: boolean;
}

interface MlPlayerDTO {
  id: string;
  displayName: string;
  avatarUrl: string;
  color: string;
  isController: boolean;
  status: "ACTIVE" | "WALKED_AWAY" | "ELIMINATED";
  prizeMoney: number;
  speedBonus: number;
  correctCount: number;
  lastRoundOutcome: "NONE" | "CORRECT" | "WRONG" | "WALKED_AWAY" | "SPECTATING";
  lastRoundDelta: number;
  hasLockedAnswer: boolean;
  chosenOptionIndex: number | null;
}

interface MlRoomState {
  roomCode: string;
  settings: CreateMillionaireRoomInput;
  ladder: MillionaireLadderStep[];
  phase: "LOBBY" | "QUESTION_OPEN" | "REVEAL" | "GAME_OVER";
  currentStepIndex: number;
  currentStep: MillionaireLadderStep | null;
  willEndNext: boolean;
  question: {
    category: string;
    difficulty: "EASY" | "MEDIUM" | "HARD";
    text: string;
    options: [string, string, string, string];
    correctIndex: 0 | 1 | 2 | 3 | null;
    explanation: string;
  } | null;
  myLifelineState: {
    usedLifelines: {
      FIFTY_FIFTY: boolean;
      ASK_AUDIENCE: boolean;
      PHONE_FRIEND: boolean;
    };
    eliminatedOptions: number[];
    audiencePoll: [number, number, number, number] | null;
    friendTip: string | null;
    safeHavenIfWrong: number;
  } | null;
  players: MlPlayerDTO[];
  timerEndsAt: number | null;
}

const OPTION_LETTERS_AR = ["أ", "ب", "ج", "د"] as const;
const OPTION_LETTERS_EN = ["A", "B", "C", "D"] as const;

export default function MillionairePhonePage({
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
  const storageKey = `mindloop_ml_${roomCode}`;

  const [creds, setCreds] = useState<StoredMlCreds | null>(null);
  const [credsChecked, setCredsChecked] = useState(false);

  const [guestName, setGuestName] = useState("");
  const [selectedAvatar, setSelectedAvatar] = useState(PRESET_AVATARS[0].url);
  const [joining, setJoining] = useState(false);
  const [joinErr, setJoinErr] = useState<string | null>(null);

  const [room, setRoom] = useState<MlRoomState | null>(null);
  const [connected, setConnected] = useState(false);
  const [pendingOption, setPendingOption] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(0);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) setCreds(JSON.parse(raw) as StoredMlCreds);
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
      const res = await apiFetch<{ join: StoredMlCreds }>(
        `/api/arcade/millionaire/rooms/${roomCode}/join`,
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

  // Direct account auto-join when logged in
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
        "ml:join_player",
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
    socket.on("ml:state", (state: MlRoomState) => setRoom(state));

    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, [creds, roomCode, storageKey]);

  // Clear pending selection when question changes
  useEffect(() => {
    setPendingOption(null);
    setFeedback(null);
  }, [room?.currentStepIndex, room?.phase]);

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

  // Guest join screen
  if (!creds) {
    return (
      <div
        className="min-h-screen flex items-center justify-center p-5 text-white"
        style={{
          background:
            "radial-gradient(circle at 50% 0%, #172554 0%, #060B1A 75%)",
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
          className="w-full max-w-sm p-6 rounded-3xl border-2 border-amber-400/50 bg-[#0A132B]/95 space-y-5 shadow-2xl"
        >
          <div className="text-center space-y-1.5">
            <div className="text-5xl">💰</div>
            <h1 className="text-2xl font-black text-amber-300">
              {isAr ? "من سيربح المليون" : "Millionaire Arena"}
            </h1>
            <div
              dir="ltr"
              className="text-xs font-black tracking-[0.2em] text-sky-300"
            >
              {roomCode}
            </div>
          </div>

          <div className="space-y-2">
            <label className="text-xs font-black text-slate-300 block">
              {isAr ? "اسمك في المسابقة" : "Your Contestant Name"}
            </label>
            <input
              required
              minLength={2}
              maxLength={32}
              value={guestName}
              onChange={(e) => setGuestName(e.target.value)}
              placeholder={isAr ? "مثال: محمد..." : "Your name..."}
              className="w-full px-4 py-3.5 rounded-2xl bg-[#0E1B3B] border border-blue-700 text-white font-bold text-base focus:outline-none focus:border-amber-400"
            />
          </div>

          <div className="space-y-2">
            <label className="text-xs font-black text-slate-300 block">
              {isAr ? "اختر شخصيتك" : "Pick Your Avatar"}
            </label>
            <div className="grid grid-cols-4 gap-2">
              {PRESET_AVATARS.map((av) => (
                <button
                  key={av.id}
                  type="button"
                  onClick={() => setSelectedAvatar(av.url)}
                  className={`p-1 rounded-2xl border-2 transition cursor-pointer ${
                    selectedAvatar === av.url
                      ? "border-amber-400 bg-amber-400/20 scale-105"
                      : "border-blue-900 bg-blue-950/60"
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
            className="w-full py-4 rounded-2xl font-black text-base cursor-pointer"
            style={{
              background: "linear-gradient(135deg, #F59E0B, #D97706)",
              color: "#060B1A",
            }}
          >
            {joining
              ? "..."
              : isAr
                ? "🚀 ادخل على الكرسي الساخن!"
                : "🚀 Take Your Hot Seat!"}
          </button>
        </form>
      </div>
    );
  }

  if (!room) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#060B1A] text-white">
        <div className="text-center space-y-2">
          <div className="text-4xl animate-bounce">💰</div>
          <p className="text-sm font-bold text-slate-300">
            {isAr ? "جاري الاتصال بالاستوديو..." : "Connecting to studio..."}
          </p>
        </div>
      </div>
    );
  }

  const me = room.players.find((p) => p.id === creds.playerId);
  const myRank = room.players.findIndex((p) => p.id === creds.playerId) + 1;
  const isArabicGame = room.settings.language === "AR";
  const optionLetters = isArabicGame ? OPTION_LETTERS_AR : OPTION_LETTERS_EN;
  const lifelines = room.myLifelineState;

  const handleUseLifeline = (key: MillionaireLifelineKey) => {
    setFeedback(null);
    socketRef.current?.emit(
      "ml:use_lifeline",
      { roomCode: room.roomCode, lifeline: key },
      (ack: { ok: boolean; error?: string }) => {
        if (!ack?.ok && ack?.error) setFeedback(ack.error);
      }
    );
  };

  const handleConfirmFinalAnswer = () => {
    if (pendingOption === null) return;
    setFeedback(null);
    socketRef.current?.emit(
      "ml:submit_answer",
      { roomCode: room.roomCode, optionIndex: pendingOption },
      (ack: { ok: boolean; error?: string }) => {
        if (!ack?.ok && ack?.error) setFeedback(ack.error);
      }
    );
  };

  const handleWalkAway = () => {
    setFeedback(null);
    socketRef.current?.emit(
      "ml:walk_away",
      { roomCode: room.roomCode },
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
          "radial-gradient(circle at 50% 0%, #172554 0%, #060B1A 75%)",
      }}
    >
      {/* Top Personal HUD */}
      <header className="px-4 py-3 border-b border-blue-900/70 bg-[#050A18]/90 flex items-center justify-between gap-2 sticky top-0 z-20">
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
            <div className="text-[11px] font-bold text-amber-300" dir="ltr">
              {formatMillionaireMoney(me?.prizeMoney ?? 0)}
              {room.settings.mode === "SURVIVAL" &&
                lifelines &&
                lifelines.safeHavenIfWrong > 0 && (
                  <span className="text-emerald-300 ms-1.5">
                    🛡️ {formatMillionaireMoney(lifelines.safeHavenIfWrong)}
                  </span>
                )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {room.phase === "QUESTION_OPEN" && (
            <span
              className={`px-3 py-1 rounded-full text-xs font-black tabular-nums ${
                secondsLeft <= 6
                  ? "bg-red-600/30 text-red-200 border border-red-400 animate-pulse"
                  : "bg-amber-500/20 text-amber-300 border border-amber-400/50"
              }`}
            >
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
          <div className="p-6 rounded-3xl border border-amber-400/40 bg-[#0A132B]/90 text-center space-y-4">
            <div className="text-5xl">💰</div>
            <h2 className="text-xl font-black text-amber-300">
              {isAr ? "أنت الآن على الكرسي الساخن!" : "You're in the Hot Seat!"}
            </h2>
            <p className="text-xs text-slate-300 leading-relaxed">
              {isAr
                ? `متصل مع ${room.players.length} متسابقين — راقب شاشة التلفزيون حتى تبدأ المسابقة!`
                : `Connected with ${room.players.length} contestants — watch the TV screen!`}
            </p>
            <div className="flex items-center justify-center gap-1.5 text-xs font-bold text-emerald-400">
              <Wifi className="w-4 h-4" />
              {isAr ? "متصل لحظياً" : "Connected Live"}
            </div>

            {me?.isController && (
              <button
                type="button"
                onClick={() =>
                  socketRef.current?.emit("ml:start_next", {
                    roomCode: room.roomCode,
                  })
                }
                className="w-full py-4 rounded-2xl font-black text-base inline-flex items-center justify-center gap-2 cursor-pointer"
                style={{
                  background: "linear-gradient(135deg, #F59E0B, #D97706)",
                  color: "#060B1A",
                }}
              >
                <Play className="w-5 h-5 fill-current" />
                {isAr ? "ابدأ المسابقة الآن!" : "Start Game Now!"}
              </button>
            )}
          </div>
        )}

        {/* ==================== QUESTION OPEN ==================== */}
        {room.phase === "QUESTION_OPEN" && room.question && room.currentStep && me && (
          <div className="space-y-4">
            {/* Step + Prize Header */}
            <div className="flex items-center justify-between px-4 py-2.5 rounded-2xl bg-[#0D1A38] border border-amber-400/35">
              <span className="text-xs font-black text-sky-300">
                {isAr
                  ? `سؤال ${room.currentStep.stepNumber} / ${room.ladder.length}`
                  : `Q${room.currentStep.stepNumber} / ${room.ladder.length}`}{" "}
                • {room.question.category}
              </span>
              <span dir="ltr" className="text-lg font-black text-amber-300">
                {formatMillionaireMoney(room.currentStep.prize)}
              </span>
            </div>

            {/* Spectator / Walked Away Banner */}
            {me.status !== "ACTIVE" ? (
              <div className="p-6 rounded-3xl border border-blue-800 bg-[#0A132B]/90 text-center space-y-3">
                <div className="text-4xl">
                  {me.status === "WALKED_AWAY" ? "💰" : "👀"}
                </div>
                <h2 className="text-lg font-black text-amber-300">
                  {me.status === "WALKED_AWAY"
                    ? isAr
                      ? `انسحبت بسلام ومعك ${formatMillionaireMoney(me.prizeMoney)}!`
                      : `Safely banked ${formatMillionaireMoney(me.prizeMoney)}!`
                    : isAr
                      ? `أنت تشاهد الآن — رصيدك الآمن ${formatMillionaireMoney(me.prizeMoney)}`
                      : `Spectating — Safe Haven: ${formatMillionaireMoney(me.prizeMoney)}`}
                </h2>
                <p className="text-xs text-slate-400">
                  {isAr
                    ? "شجّع باقي المتسابقين على شاشة التلفزيون!"
                    : "Cheer on the remaining players on the big TV!"}
                </p>
              </div>
            ) : me.hasLockedAnswer ? (
              <div className="p-7 rounded-3xl border-2 border-emerald-400/60 bg-emerald-950/35 text-center space-y-3">
                <Lock className="w-10 h-10 text-emerald-400 mx-auto" />
                <h2 className="text-xl font-black text-emerald-300">
                  {isAr ? "تم تثبيت إجابتك النهائية!" : "Final Answer Locked!"}
                </h2>
                {me.chosenOptionIndex !== null && (
                  <div className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#0A132B] border border-emerald-400/40 font-black text-sm">
                    <span className="text-amber-300">
                      {optionLetters[me.chosenOptionIndex]}:
                    </span>
                    <span>{room.question.options[me.chosenOptionIndex]}</span>
                  </div>
                )}
                <p className="text-xs text-slate-300">
                  {isAr
                    ? "بانتظار باقي المتسابقين لكشف الإجابة على التلفزيون..."
                    : "Waiting for other players to lock in..."}
                </p>
              </div>
            ) : (
              <>
                {/* Private 3 Iconic Lifelines Bar */}
                {lifelines && (
                  <div className="grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      disabled={lifelines.usedLifelines.FIFTY_FIFTY}
                      onClick={() => handleUseLifeline("FIFTY_FIFTY")}
                      className={`py-2.5 px-2 rounded-2xl border text-[11px] font-black flex flex-col items-center gap-1 transition cursor-pointer ${
                        lifelines.usedLifelines.FIFTY_FIFTY
                          ? "border-slate-700 bg-slate-900/60 text-slate-500 line-through opacity-50"
                          : "border-amber-400/60 bg-amber-500/15 text-amber-300 active:scale-95"
                      }`}
                    >
                      <Scissors className="w-4 h-4" />
                      <span>50:50</span>
                    </button>

                    <button
                      type="button"
                      disabled={lifelines.usedLifelines.ASK_AUDIENCE}
                      onClick={() => handleUseLifeline("ASK_AUDIENCE")}
                      className={`py-2.5 px-2 rounded-2xl border text-[11px] font-black flex flex-col items-center gap-1 transition cursor-pointer ${
                        lifelines.usedLifelines.ASK_AUDIENCE
                          ? "border-slate-700 bg-slate-900/60 text-slate-500 line-through opacity-50"
                          : "border-sky-400/60 bg-sky-500/15 text-sky-300 active:scale-95"
                      }`}
                    >
                      <BarChart3 className="w-4 h-4" />
                      <span>{isAr ? "الجمهور" : "Audience"}</span>
                    </button>

                    <button
                      type="button"
                      disabled={lifelines.usedLifelines.PHONE_FRIEND}
                      onClick={() => handleUseLifeline("PHONE_FRIEND")}
                      className={`py-2.5 px-2 rounded-2xl border text-[11px] font-black flex flex-col items-center gap-1 transition cursor-pointer ${
                        lifelines.usedLifelines.PHONE_FRIEND
                          ? "border-slate-700 bg-slate-900/60 text-slate-500 line-through opacity-50"
                          : "border-emerald-400/60 bg-emerald-500/15 text-emerald-300 active:scale-95"
                      }`}
                    >
                      <PhoneCall className="w-4 h-4" />
                      <span>{isAr ? "صديق" : "Friend"}</span>
                    </button>
                  </div>
                )}

                {/* Private Ask Audience Chart */}
                {lifelines?.audiencePoll && (
                  <div className="p-3.5 rounded-2xl border border-sky-400/50 bg-sky-950/45 space-y-2">
                    <div className="text-[11px] font-black text-sky-300 flex items-center gap-1.5">
                      <BarChart3 className="w-3.5 h-3.5" />
                      {isAr ? "تصويت الجمهور (خاص بك):" : "Live Audience Poll (Private):"}
                    </div>
                    <div className="grid grid-cols-4 gap-2 items-end h-20 pt-2">
                      {lifelines.audiencePoll.map((pct, i) => (
                        <div
                          key={i}
                          className="flex flex-col items-center justify-end h-full gap-1"
                        >
                          <span className="text-[10px] font-black text-sky-200">
                            {pct}%
                          </span>
                          <div className="w-full bg-slate-900/80 rounded-t-lg flex items-end h-12 overflow-hidden">
                            <div
                              className="w-full bg-gradient-to-t from-sky-500 to-amber-300 rounded-t-lg transition-all duration-500"
                              style={{ height: `${Math.max(4, pct)}%` }}
                            />
                          </div>
                          <span className="text-[11px] font-black text-amber-300">
                            {optionLetters[i]}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Private Phone-a-Friend Hint Bubble */}
                {lifelines?.friendTip && (
                  <div
                    dir={isArabicGame ? "rtl" : "ltr"}
                    className="p-3.5 rounded-2xl border border-emerald-400/50 bg-emerald-950/45 space-y-1"
                  >
                    <div className="text-[11px] font-black text-emerald-300 flex items-center gap-1.5">
                      <PhoneCall className="w-3.5 h-3.5" />
                      {isAr ? "صديقك العبقري يقول:" : "Your Genius Friend says:"}
                    </div>
                    <p className="text-xs font-bold text-white leading-relaxed">
                      «{lifelines.friendTip}»
                    </p>
                  </div>
                )}

                {/* Question Text on Phone */}
                <div
                  dir={isArabicGame ? "rtl" : "ltr"}
                  className="p-4 rounded-2xl border border-blue-700/80 bg-[#0B1734] text-center"
                >
                  <p className="text-base font-black leading-snug">
                    {room.question.text}
                  </p>
                </div>

                {/* 4 Options */}
                <div
                  dir={isArabicGame ? "rtl" : "ltr"}
                  className="space-y-2.5"
                >
                  {room.question.options.map((optText, idx) => {
                    const isEliminated =
                      lifelines?.eliminatedOptions.includes(idx) ?? false;
                    const isSelected = pendingOption === idx;

                    return (
                      <button
                        key={idx}
                        type="button"
                        disabled={isEliminated}
                        onClick={() => setPendingOption(idx)}
                        className={`w-full p-4 rounded-2xl border-2 flex items-center gap-3 text-start transition cursor-pointer ${
                          isEliminated
                            ? "border-slate-800 bg-slate-900/40 text-slate-600 line-through opacity-40"
                            : isSelected
                              ? "border-amber-400 bg-amber-500/25 shadow-[0_0_25px_-5px_rgba(245,158,11,0.7)]"
                              : "border-blue-700/80 bg-[#0D1B3E] active:scale-[0.98]"
                        }`}
                      >
                        <span
                          className={`w-9 h-9 rounded-xl flex items-center justify-center font-black text-base shrink-0 ${
                            isSelected
                              ? "bg-amber-400 text-slate-950"
                              : "bg-blue-900/90 text-amber-300"
                          }`}
                        >
                          {optionLetters[idx]}
                        </span>
                        <span className="font-black text-base leading-snug">
                          {optText}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Confirm Final Answer Button */}
                {pendingOption !== null && (
                  <button
                    type="button"
                    onClick={handleConfirmFinalAnswer}
                    className="w-full py-4 rounded-2xl font-black text-base inline-flex items-center justify-center gap-2 cursor-pointer shadow-xl animate-pulse"
                    style={{
                      background: "linear-gradient(135deg, #10B981, #059669)",
                      color: "#fff",
                    }}
                  >
                    <Lock className="w-5 h-5" />
                    {isAr
                      ? `تثبيت الإجابة النهائية (${optionLetters[pendingOption]})!`
                      : `Lock Final Answer (${optionLetters[pendingOption]})!`}
                  </button>
                )}

                {/* Walk Away Button (Survival Mode Only, once player has > $0) */}
                {room.settings.mode === "SURVIVAL" && me.prizeMoney > 0 && (
                  <button
                    type="button"
                    onClick={handleWalkAway}
                    className="w-full py-3 rounded-2xl border border-amber-400/60 bg-amber-500/15 hover:bg-amber-500/25 text-amber-200 font-black text-xs inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <LogOut className="w-4 h-4" />
                    {isAr
                      ? `انسحب الآن واحتفظ بـ ${formatMillionaireMoney(me.prizeMoney)}`
                      : `Walk Away & Keep ${formatMillionaireMoney(me.prizeMoney)}`}
                  </button>
                )}

                {feedback && (
                  <p className="text-xs font-bold text-rose-400 text-center">
                    {feedback}
                  </p>
                )}
              </>
            )}
          </div>
        )}

        {/* ==================== REVEAL ==================== */}
        {room.phase === "REVEAL" && room.question && me && (
          <div className="space-y-4 text-center">
            <div
              className={`p-6 rounded-3xl border-2 space-y-3 ${
                me.lastRoundOutcome === "CORRECT"
                  ? "border-emerald-400 bg-emerald-950/45"
                  : me.lastRoundOutcome === "WALKED_AWAY"
                    ? "border-amber-400 bg-amber-950/45"
                    : me.lastRoundOutcome === "WRONG"
                      ? "border-rose-500 bg-rose-950/45"
                      : "border-blue-800 bg-[#0A132B]/90"
              }`}
            >
              {me.lastRoundOutcome === "CORRECT" && (
                <>
                  <CheckCircle2 className="w-12 h-12 text-emerald-400 mx-auto" />
                  <h2 className="text-2xl font-black text-emerald-300">
                    {isAr ? "إجابة صحيحة! 🎉" : "CORRECT! 🎉"}
                  </h2>
                  <div
                    dir="ltr"
                    className="text-3xl font-black text-amber-300"
                  >
                    {formatMillionaireMoney(me.prizeMoney)}
                  </div>
                </>
              )}

              {me.lastRoundOutcome === "WALKED_AWAY" && (
                <>
                  <Shield className="w-12 h-12 text-amber-400 mx-auto" />
                  <h2 className="text-2xl font-black text-amber-300">
                    {isAr ? "انسحاب ذكي!" : "Smart Walk Away!"}
                  </h2>
                  <div
                    dir="ltr"
                    className="text-3xl font-black text-amber-300"
                  >
                    {formatMillionaireMoney(me.prizeMoney)}
                  </div>
                </>
              )}

              {me.lastRoundOutcome === "WRONG" && (
                <>
                  <XCircle className="w-12 h-12 text-rose-400 mx-auto" />
                  <h2 className="text-2xl font-black text-rose-300">
                    {isAr ? "إجابة خاطئة!" : "Wrong Answer!"}
                  </h2>
                  <p className="text-xs font-bold text-slate-200">
                    {room.settings.mode === "SURVIVAL"
                      ? isAr
                        ? `توقفت عند المحطة الآمنة: ${formatMillionaireMoney(me.prizeMoney)}`
                        : `Safe Haven payout: ${formatMillionaireMoney(me.prizeMoney)}`
                      : isAr
                        ? "لا بأس! استعد للسؤال القادم لتعوض النقاط!"
                        : "No worries! Get ready for the next question!"}
                  </p>
                </>
              )}

              {me.lastRoundOutcome === "SPECTATING" && (
                <>
                  <Sparkles className="w-10 h-10 text-sky-400 mx-auto" />
                  <h2 className="text-lg font-black text-sky-200">
                    {isAr ? "تم كشف الإجابة!" : "Answer Revealed!"}
                  </h2>
                </>
              )}

              {room.question.correctIndex !== null && (
                <div
                  dir={isArabicGame ? "rtl" : "ltr"}
                  className="p-3 rounded-2xl bg-[#070E20]/80 border border-emerald-400/35 text-sm font-black text-emerald-200"
                >
                  ✅ {optionLetters[room.question.correctIndex]}:{" "}
                  {room.question.options[room.question.correctIndex]}
                </div>
              )}

              {room.question.explanation && (
                <p
                  dir={isArabicGame ? "rtl" : "ltr"}
                  className="text-xs text-slate-300 leading-relaxed"
                >
                  {room.question.explanation}
                </p>
              )}
            </div>

            {me.isController && (
              <button
                type="button"
                onClick={() =>
                  socketRef.current?.emit("ml:start_next", {
                    roomCode: room.roomCode,
                  })
                }
                className="w-full py-4 rounded-2xl font-black text-base inline-flex items-center justify-center gap-2 cursor-pointer"
                style={{
                  background: "linear-gradient(135deg, #F59E0B, #D97706)",
                  color: "#060B1A",
                }}
              >
                <Play className="w-5 h-5 fill-current" />
                {room.willEndNext
                  ? isAr
                    ? "اعرض النتائج النهائية 🏆"
                    : "Show Final Results 🏆"
                  : isAr
                    ? "السؤال التالي"
                    : "Next Question"}
              </button>
            )}
          </div>
        )}

        {/* ==================== GAME OVER ==================== */}
        {room.phase === "GAME_OVER" && me && (
          <div className="p-6 rounded-3xl border-2 border-amber-400 bg-[#0A132B]/95 text-center space-y-4 shadow-2xl">
            <div className="text-5xl">
              {myRank === 1 ? "👑" : myRank === 2 ? "🥈" : "🏆"}
            </div>
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-400/20 text-amber-300 text-xs font-black">
              <Crown className="w-3.5 h-3.5" />
              {isAr ? `المركز #${myRank}` : `Rank #${myRank}`}
            </div>
            <div dir="ltr" className="text-4xl font-black text-amber-300">
              {formatMillionaireMoney(me.prizeMoney)}
            </div>
            <div className="flex items-center justify-center gap-4 text-xs font-bold text-slate-300">
              <span className="inline-flex items-center gap-1">
                <Trophy className="w-4 h-4 text-emerald-400" />
                {me.correctCount} {isAr ? "صح" : "correct"}
              </span>
              <span>⚡ +{me.speedBonus.toLocaleString()}</span>
            </div>

            {me.isController && (
              <button
                type="button"
                onClick={() =>
                  socketRef.current?.emit("ml:play_again", {
                    roomCode: room.roomCode,
                  })
                }
                className="w-full py-4 rounded-2xl font-black text-base inline-flex items-center justify-center gap-2 cursor-pointer"
                style={{
                  background: "linear-gradient(135deg, #F59E0B, #D97706)",
                  color: "#060B1A",
                }}
              >
                <RotateCcw className="w-5 h-5" />
                {isAr ? "جولة جديدة!" : "Play Again!"}
              </button>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
