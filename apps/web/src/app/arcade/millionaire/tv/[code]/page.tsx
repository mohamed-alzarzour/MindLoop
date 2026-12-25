"use client";

import { use, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { io, type Socket } from "socket.io-client";
import { QRCodeSVG } from "qrcode.react";
import {
  CheckCircle2,
  Crown,
  ExternalLink,
  Flame,
  Home,
  Lock,
  Maximize2,
  Minimize2,
  Play,
  QrCode,
  RotateCcw,
  Shield,
  Sparkles,
  Trophy,
  Users,
  Wifi,
  X,
  Zap,
} from "lucide-react";
import {
  formatMillionaireMoney,
  type CreateMillionaireRoomInput,
  type MillionaireLadderStep,
} from "@mindloop/shared";
import { useApp } from "@/providers/AppProvider";
import { MindLoopLogo } from "@/components/MindLoopLogo";
import { apiFetch, getWsUrl, resolveMediaUrl } from "@/lib/api";

interface MlPlayerDTO {
  id: string;
  displayName: string;
  avatarUrl: string;
  color: string;
  isController: boolean;
  isConnected: boolean;
  status: "ACTIVE" | "WALKED_AWAY" | "ELIMINATED";
  prizeMoney: number;
  speedBonus: number;
  correctCount: number;
  clearedStep: number;
  lastRoundOutcome: "NONE" | "CORRECT" | "WRONG" | "WALKED_AWAY" | "SPECTATING";
  lastRoundDelta: number;
  hasLockedAnswer: boolean;
  chosenOptionIndex: number | null;
  usedLifelines: {
    FIFTY_FIFTY: boolean;
    ASK_AUDIENCE: boolean;
    PHONE_FRIEND: boolean;
  };
}

interface MlRevealSummary {
  correctIndex: 0 | 1 | 2 | 3;
  explanation: string;
  optionCounts: [number, number, number, number];
  correctPlayerIds: string[];
  wrongPlayerIds: string[];
  walkedAwayPlayerIds: string[];
  fastestPlayerId: string | null;
  fastestResponseMs: number | null;
}

interface MlRoomState {
  roomCode: string;
  settings: CreateMillionaireRoomInput;
  ladder: MillionaireLadderStep[];
  phase: "LOBBY" | "QUESTION_OPEN" | "REVEAL" | "GAME_OVER";
  currentStepIndex: number;
  currentStep: MillionaireLadderStep | null;
  activeRemainingCount: number;
  willEndNext: boolean;
  question: {
    category: string;
    difficulty: "EASY" | "MEDIUM" | "HARD";
    text: string;
    options: [string, string, string, string];
    correctIndex: 0 | 1 | 2 | 3 | null;
    explanation: string;
  } | null;
  revealSummary: MlRevealSummary | null;
  players: MlPlayerDTO[];
  timerEndsAt: number | null;
  serverNow: number;
}

const OPTION_LETTERS_AR = ["أ", "ب", "ج", "د"] as const;
const OPTION_LETTERS_EN = ["A", "B", "C", "D"] as const;

export default function MillionaireTvPage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = use(params);
  const roomCode = code.trim().toUpperCase();
  const { locale } = useApp();
  const isAr = locale === "ar";

  const socketRef = useRef<Socket | null>(null);
  const [room, setRoom] = useState<MlRoomState | null>(null);
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [qrBaseUrl, setQrBaseUrl] = useState("");
  const [showUrlEdit, setShowUrlEdit] = useState(false);
  const [qrOverlayOpen, setQrOverlayOpen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(0);

  useEffect(() => {
    const origin = window.location.origin;
    setQrBaseUrl(origin);
    if (origin.includes("localhost") || origin.includes("127.0.0.1")) {
      apiFetch<{ suggestedWebOrigin: string | null }>("/api/network-info")
        .then((info) => {
          if (info.suggestedWebOrigin) setQrBaseUrl(info.suggestedWebOrigin);
        })
        .catch(() => {});
    }
  }, []);

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
  }, []);

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {}
  };

  useEffect(() => {
    const socket = io(getWsUrl(), {
      withCredentials: true,
      transports: ["websocket", "polling"],
    });
    socketRef.current = socket;

    socket.on("connect", () => {
      setConnected(true);
      socket.emit(
        "ml:join_tv",
        { roomCode },
        (ack: { ok: boolean; error?: string }) => {
          if (!ack?.ok) setError(ack?.error || "Millionaire room not found");
        }
      );
    });

    socket.on("disconnect", () => setConnected(false));
    socket.on("ml:state", (state: MlRoomState) => {
      setRoom(state);
      setError(null);
    });

    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, [roomCode]);

  useEffect(() => {
    if (!room?.timerEndsAt) {
      setSecondsLeft(0);
      return;
    }
    const tick = () => {
      const rem = Math.max(
        0,
        Math.ceil((room.timerEndsAt! - Date.now()) / 1000)
      );
      setSecondsLeft(rem);
    };
    tick();
    const id = setInterval(tick, 250);
    return () => clearInterval(id);
  }, [room?.timerEndsAt]);

  if (error) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6 bg-[#060B1A] text-white">
        <div className="ml-card p-8 max-w-md text-center space-y-4">
          <div className="text-4xl">💰</div>
          <h1 className="text-xl font-black">{error}</h1>
          <Link
            href="/arcade/millionaire"
            className="ml-btn-primary inline-block px-6 py-2.5 text-sm"
          >
            {isAr ? "إنشاء غرفة جديدة" : "Create New Room"}
          </Link>
        </div>
      </div>
    );
  }

  if (!room) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#060B1A] text-white">
        <div className="text-center space-y-3">
          <div className="text-5xl animate-bounce">💰</div>
          <p className="font-bold text-slate-300">
            {isAr ? "جاري تشغيل استوديو المليون..." : "Loading Millionaire Studio..."}
          </p>
        </div>
      </div>
    );
  }

  const joinUrl = `${(qrBaseUrl || "").replace(/\/$/, "")}/arcade/millionaire/play/${room.roomCode}`;
  const isArabicGame = room.settings.language === "AR";
  const optionLetters = isArabicGame ? OPTION_LETTERS_AR : OPTION_LETTERS_EN;
  const reversedLadder = [...room.ladder].reverse();
  const fastestPlayer = room.revealSummary?.fastestPlayerId
    ? room.players.find((p) => p.id === room.revealSummary?.fastestPlayerId)
    : null;

  return (
    <div
      className="min-h-screen flex flex-col text-white select-none relative overflow-x-hidden"
      style={{
        background:
          "radial-gradient(circle at 50% 10%, #172554 0%, #090F24 55%, #040712 100%)",
      }}
    >
      {/* Top Studio Bar */}
      <header className="px-5 py-3 border-b border-blue-900/60 bg-[#050A18]/85 backdrop-blur-md flex flex-wrap items-center justify-between gap-3 z-20">
        <div className="flex items-center gap-3">
          <MindLoopLogo size="sm" />
          <div className="h-6 w-px bg-blue-800/70" />
          <span className="font-black text-base sm:text-lg text-amber-300 flex items-center gap-1.5">
            💰 {room.settings.name}
          </span>
          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-black bg-blue-900/70 border border-blue-500/40 text-sky-300">
            {room.settings.mode === "SURVIVAL"
              ? isAr
                ? "🔥 وضع البقاء والانسحاب"
                : "🔥 Survival Mode"
              : isAr
                ? "🎉 سباق الشلة"
                : "🎉 Party Race"}
          </span>
          {room.currentStep && room.phase !== "LOBBY" && (
            <span className="px-3 py-0.5 rounded-full text-xs font-black bg-amber-500/20 border border-amber-400/50 text-amber-300">
              {isAr
                ? `سؤال ${room.currentStep.stepNumber} / ${room.ladder.length}`
                : `Q${room.currentStep.stepNumber} / ${room.ladder.length}`}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          {room.phase === "QUESTION_OPEN" && (
            <div
              className={`px-4 py-1.5 rounded-full font-black text-base border-2 tabular-nums ${
                secondsLeft <= 6
                  ? "bg-red-600/30 border-red-400 text-red-200 animate-pulse"
                  : "bg-amber-500/20 border-amber-400 text-amber-300"
              }`}
            >
              ⏱ {secondsLeft}s
            </div>
          )}

          <button
            type="button"
            onClick={() => setQrOverlayOpen(true)}
            className="px-3 py-1.5 rounded-xl bg-blue-950/90 hover:bg-blue-900 border border-blue-500/40 text-xs font-black inline-flex items-center gap-1.5 cursor-pointer"
          >
            <QrCode className="w-4 h-4 text-amber-400" />
            <span>{room.roomCode}</span>
          </button>

          <button
            type="button"
            onClick={toggleFullscreen}
            className="p-2 rounded-xl bg-blue-950/90 hover:bg-blue-900 border border-blue-500/40 cursor-pointer"
            title="Fullscreen"
          >
            {isFullscreen ? (
              <Minimize2 className="w-4 h-4" />
            ) : (
              <Maximize2 className="w-4 h-4" />
            )}
          </button>

          <Link
            href="/arcade"
            className="p-2 rounded-xl bg-blue-950/90 hover:bg-blue-900 border border-blue-500/40"
            title="Back to Party Hub"
          >
            <Home className="w-4 h-4" />
          </Link>

          <span
            className={`w-2.5 h-2.5 rounded-full ${
              connected ? "bg-emerald-400" : "bg-red-500"
            }`}
            title={connected ? "Live" : "Reconnecting"}
          />
        </div>
      </header>

      {/* ==================== LOBBY PHASE ==================== */}
      {room.phase === "LOBBY" && (
        <main className="flex-1 max-w-7xl w-full mx-auto p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          {/* Giant Single TV QR */}
          <div className="lg:col-span-5 flex flex-col items-center text-center space-y-5 p-7 rounded-3xl border-2 border-amber-400/50 bg-[#0A132B]/90 shadow-[0_0_60px_-15px_rgba(245,158,11,0.35)]">
            <span className="px-4 py-1 rounded-full text-xs font-black bg-amber-500/20 text-amber-300 border border-amber-400/40 inline-flex items-center gap-1.5">
              <Sparkles className="w-4 h-4" />
              {isAr
                ? "امسح الكود بجوالك للدخول على الكرسي الساخن!"
                : "Scan QR on your phone to join the Hot Seat!"}
            </span>

            <div className="p-5 bg-white rounded-3xl shadow-2xl">
              <QRCodeSVG
                value={joinUrl}
                size={270}
                level="M"
                bgColor="#FFFFFF"
                fgColor="#060B1A"
              />
            </div>

            <div className="space-y-1">
              <div className="text-xs font-bold text-slate-400">
                {isAr ? "كود الغرفة" : "ROOM CODE"}
              </div>
              <div
                dir="ltr"
                className="text-4xl font-black tracking-[0.22em] text-amber-300"
              >
                {room.roomCode}
              </div>
            </div>

            <div className="w-full space-y-2">
              <div className="flex items-center justify-center gap-2 text-xs">
                <a
                  href={joinUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="text-sky-300 underline inline-flex items-center gap-1 font-bold break-all"
                >
                  <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                  {joinUrl}
                </a>
              </div>
              <button
                type="button"
                onClick={() => setShowUrlEdit((v) => !v)}
                className="text-[11px] font-bold text-slate-400 hover:text-amber-300 underline cursor-pointer"
              >
                {isAr ? "تعديل عنوان الشبكة للـ QR" : "Edit QR LAN URL"}
              </button>
              {showUrlEdit && (
                <input
                  dir="ltr"
                  value={qrBaseUrl}
                  onChange={(e) => setQrBaseUrl(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-blue-700 text-xs text-center font-mono text-white"
                  placeholder="http://192.168.1.x:3000"
                />
              )}
            </div>
          </div>

          {/* Players Waiting + Money Ladder Preview */}
          <div className="lg:col-span-7 space-y-5">
            <div className="p-6 rounded-3xl border border-blue-800/70 bg-[#0A132B]/85 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-xl font-black flex items-center gap-2">
                  <Users className="w-5 h-5 text-amber-400" />
                  {isAr
                    ? `المتسابقون الجاهزون (${room.players.length}/12)`
                    : `Contestants Ready (${room.players.length}/12)`}
                </h2>
                <span className="text-xs font-bold text-sky-300">
                  {room.ladder.length} {isAr ? "درجة حتى $1,000,000" : "rungs to $1,000,000"}
                </span>
              </div>

              {room.players.length === 0 ? (
                <div className="py-10 text-center rounded-2xl border border-dashed border-blue-800 text-slate-400 space-y-2">
                  <div className="text-4xl">📱</div>
                  <p className="text-sm font-bold">
                    {isAr
                      ? "بانتظار دخول المتسابقين بمسح الـ QR..."
                      : "Waiting for contestants to scan the QR..."}
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {room.players.map((p) => (
                    <div
                      key={p.id}
                      className="p-3 rounded-2xl border bg-[#0E1B3B] flex items-center gap-3"
                      style={{ borderColor: p.color }}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={resolveMediaUrl(p.avatarUrl)}
                        alt={p.displayName}
                        className="w-11 h-11 rounded-full object-cover border-2 shrink-0"
                        style={{ borderColor: p.color }}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="font-black text-sm truncate">
                          {p.displayName}
                        </div>
                        <div className="text-[11px] font-bold text-emerald-400 flex items-center gap-1">
                          <Wifi className="w-3 h-3" />
                          {p.isController
                            ? isAr
                              ? "متحكّم"
                              : "Controller"
                            : isAr
                              ? "جاهز"
                              : "Ready"}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Compact Money Ladder Preview */}
              <div className="pt-2">
                <div className="text-xs font-black text-amber-300 mb-2">
                  🏆 {isAr ? "سلّم الجوائز (المحطات الآمنة باللون الذهبي):" : "Prize Ladder (Gold = Safe Havens):"}
                </div>
                <div className="flex flex-wrap gap-1.5" dir="ltr">
                  {room.ladder.map((step) => (
                    <span
                      key={step.stepNumber}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-black border ${
                        step.stepNumber === room.ladder.length
                          ? "bg-amber-400 text-slate-950 border-amber-300"
                          : step.isSafeHaven
                            ? "bg-amber-500/20 text-amber-300 border-amber-400/60"
                            : "bg-blue-950/80 text-blue-200 border-blue-800"
                      }`}
                    >
                      {step.isSafeHaven ? "🛡️ " : ""}
                      {formatMillionaireMoney(step.prize)}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            <button
              type="button"
              disabled={room.players.length < 1}
              onClick={() =>
                socketRef.current?.emit("ml:start_next", {
                  roomCode: room.roomCode,
                })
              }
              className="w-full py-5 rounded-3xl font-black text-xl inline-flex items-center justify-center gap-3 transition cursor-pointer disabled:opacity-40 shadow-[0_20px_50px_-15px_rgba(245,158,11,0.65)]"
              style={{
                background: "linear-gradient(135deg, #F59E0B, #D97706)",
                color: "#060B1A",
              }}
            >
              <Play className="w-7 h-7 fill-current" />
              {isAr ? "ابدأ مسابقة المليون الآن!" : "Start Millionaire Arena!"}
            </button>
          </div>
        </main>
      )}

      {/* ==================== QUESTION OPEN & REVEAL ==================== */}
      {(room.phase === "QUESTION_OPEN" || room.phase === "REVEAL") &&
        room.question &&
        room.currentStep && (
          <main className="flex-1 max-w-[1440px] w-full mx-auto p-4 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
            {/* LEFT/CENTER STAGE (9 cols) */}
            <div className="lg:col-span-9 flex flex-col justify-between gap-4">
              {/* Top Prize & Category Banner */}
              <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 rounded-2xl border border-amber-400/40 bg-gradient-to-r from-[#0C1838] via-[#132556] to-[#0C1838]">
                <div className="flex items-center gap-2.5">
                  <span className="px-3 py-1 rounded-full text-xs font-black bg-blue-800/80 text-sky-200 border border-sky-400/30">
                    {room.question.category}
                  </span>
                  <span
                    className={`px-3 py-1 rounded-full text-xs font-black ${
                      room.currentStep.difficulty === "EASY"
                        ? "bg-emerald-500/20 text-emerald-300"
                        : room.currentStep.difficulty === "MEDIUM"
                          ? "bg-amber-500/20 text-amber-300"
                          : "bg-rose-500/20 text-rose-300"
                    }`}
                  >
                    {room.currentStep.difficulty === "EASY"
                      ? isAr
                        ? "مستوى سهل"
                        : "EASY"
                      : room.currentStep.difficulty === "MEDIUM"
                        ? isAr
                          ? "مستوى متوسط"
                          : "MEDIUM"
                        : isAr
                          ? "مستوى المليون"
                          : "HARD"}
                  </span>
                  {room.currentStep.isSafeHaven && (
                    <span className="px-3 py-1 rounded-full text-xs font-black bg-amber-400 text-slate-950 inline-flex items-center gap-1">
                      <Shield className="w-3.5 h-3.5" />
                      {isAr ? "محطة آمنة!" : "SAFE HAVEN!"}
                    </span>
                  )}
                </div>

                <div
                  dir="ltr"
                  className="text-2xl sm:text-4xl font-black text-amber-300 drop-shadow-[0_0_20px_rgba(251,191,36,0.55)]"
                >
                  {formatMillionaireMoney(room.currentStep.prize)}
                </div>
              </div>

              {/* Iconic Question Spotlight */}
              <div
                dir={isArabicGame ? "rtl" : "ltr"}
                className="p-6 sm:p-9 rounded-3xl border-2 border-sky-400/50 bg-gradient-to-b from-[#0E1E46] to-[#071029] text-center shadow-[0_0_60px_-15px_rgba(56,189,248,0.4)]"
              >
                <h1 className="text-2xl sm:text-4xl font-black leading-snug text-white">
                  {room.question.text}
                </h1>
              </div>

              {/* 4 Iconic A/B/C/D Answer Cards */}
              <div
                dir={isArabicGame ? "rtl" : "ltr"}
                className="grid grid-cols-1 sm:grid-cols-2 gap-4"
              >
                {room.question.options.map((optText, idx) => {
                  const isReveal = room.phase === "REVEAL";
                  const isCorrect =
                    isReveal && room.revealSummary?.correctIndex === idx;
                  const voteCount =
                    isReveal && room.revealSummary
                      ? room.revealSummary.optionCounts[idx]
                      : 0;

                  return (
                    <div
                      key={idx}
                      className={`p-5 rounded-2xl border-2 flex items-center justify-between gap-4 transition-all duration-300 ${
                        isCorrect
                          ? "bg-emerald-600/35 border-emerald-400 scale-[1.02] shadow-[0_0_35px_-5px_rgba(16,185,129,0.7)]"
                          : isReveal
                            ? "bg-[#091229]/70 border-slate-700/60 opacity-65"
                            : "bg-gradient-to-r from-[#0E1D44] to-[#13295E] border-sky-400/50"
                      }`}
                    >
                      <div className="flex items-center gap-4 min-w-0">
                        <span
                          className={`w-11 h-11 rounded-xl flex items-center justify-center font-black text-xl shrink-0 border ${
                            isCorrect
                              ? "bg-emerald-400 text-slate-950 border-emerald-200"
                              : "bg-amber-400/15 text-amber-300 border-amber-400/50"
                          }`}
                        >
                          {optionLetters[idx]}
                        </span>
                        <span className="font-black text-lg sm:text-2xl text-white leading-snug">
                          {optText}
                        </span>
                      </div>

                      {isReveal && (
                        <div className="flex items-center gap-2 shrink-0">
                          {voteCount > 0 && (
                            <span className="px-2.5 py-1 rounded-full text-xs font-black bg-slate-950/70 border border-slate-600">
                              {voteCount} {isAr ? "لاعب" : "votes"}
                            </span>
                          )}
                          {isCorrect && (
                            <CheckCircle2 className="w-7 h-7 text-emerald-400" />
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Reveal Explanation & Fastest Finger */}
              {room.phase === "REVEAL" && room.revealSummary && (
                <div className="p-4 sm:p-5 rounded-2xl border border-emerald-400/40 bg-emerald-950/40 flex flex-wrap items-center justify-between gap-3">
                  <div className="space-y-1 flex-1 min-w-[240px]">
                    <div className="text-xs font-black text-emerald-300">
                      💡 {isAr ? "معلومة السؤال" : "Did you know?"}
                    </div>
                    <p
                      dir={isArabicGame ? "rtl" : "ltr"}
                      className="text-sm sm:text-base font-bold text-slate-100"
                    >
                      {room.revealSummary.explanation}
                    </p>
                  </div>

                  {fastestPlayer && room.revealSummary.fastestResponseMs && (
                    <div className="px-4 py-2 rounded-xl bg-amber-500/20 border border-amber-400/50 text-amber-200 text-xs font-black flex items-center gap-2">
                      <Zap className="w-4 h-4 text-amber-400" />
                      <span>
                        {isAr ? "الأسرع:" : "Fastest:"} {fastestPlayer.displayName}{" "}
                        ({(room.revealSummary.fastestResponseMs / 1000).toFixed(1)}s)
                      </span>
                    </div>
                  )}
                </div>
              )}

              {/* Live Contestant Status Strip + Host Action Button */}
              <div className="p-4 rounded-2xl border border-blue-900/70 bg-[#081024]/90 flex flex-wrap items-center justify-between gap-4">
                <div className="flex flex-wrap gap-2 flex-1">
                  {room.players.map((p) => {
                    const isReveal = room.phase === "REVEAL";
                    let badge = "";
                    let borderClass = "border-blue-800";
                    if (isReveal) {
                      if (p.lastRoundOutcome === "CORRECT") {
                        badge = "✅";
                        borderClass = "border-emerald-400 bg-emerald-950/50";
                      } else if (p.lastRoundOutcome === "WALKED_AWAY") {
                        badge = "💰";
                        borderClass = "border-amber-400 bg-amber-950/50";
                      } else if (p.lastRoundOutcome === "WRONG") {
                        badge = "❌";
                        borderClass = "border-rose-500 bg-rose-950/50";
                      } else {
                        badge = "👀";
                        borderClass = "border-slate-700 opacity-60";
                      }
                    } else if (p.status === "WALKED_AWAY") {
                      badge = "💰";
                      borderClass = "border-amber-400/60 opacity-80";
                    } else if (p.status === "ELIMINATED") {
                      badge = "💀";
                      borderClass = "border-slate-700 opacity-45";
                    } else if (p.hasLockedAnswer) {
                      badge = "🔒";
                      borderClass = "border-emerald-400 bg-emerald-950/40";
                    } else {
                      badge = "🤔";
                      borderClass = "border-sky-500/40";
                    }

                    return (
                      <div
                        key={p.id}
                        className={`px-3 py-1.5 rounded-xl border flex items-center gap-2 text-xs font-bold ${borderClass}`}
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={resolveMediaUrl(p.avatarUrl)}
                          alt={p.displayName}
                          className="w-6 h-6 rounded-full object-cover"
                        />
                        <span className="max-w-[90px] truncate">
                          {p.displayName}
                        </span>
                        <span className="text-amber-300 font-black" dir="ltr">
                          {formatMillionaireMoney(p.prizeMoney)}
                        </span>
                        <span>{badge}</span>
                      </div>
                    );
                  })}
                </div>

                <div className="shrink-0">
                  {room.phase === "QUESTION_OPEN" ? (
                    <button
                      type="button"
                      onClick={() =>
                        socketRef.current?.emit("ml:force_reveal", {
                          roomCode: room.roomCode,
                        })
                      }
                      className="px-5 py-3 rounded-xl font-black text-sm bg-blue-800 hover:bg-blue-700 border border-sky-400/40 inline-flex items-center gap-2 cursor-pointer"
                    >
                      <Lock className="w-4 h-4" />
                      {isAr ? "اكشف الإجابة الآن" : "Reveal Answer Now"}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() =>
                        socketRef.current?.emit("ml:start_next", {
                          roomCode: room.roomCode,
                        })
                      }
                      className="px-6 py-3 rounded-xl font-black text-base inline-flex items-center gap-2 cursor-pointer shadow-lg"
                      style={{
                        background: "linear-gradient(135deg, #F59E0B, #D97706)",
                        color: "#060B1A",
                      }}
                    >
                      <Play className="w-5 h-5 fill-current" />
                      {room.willEndNext
                        ? isAr
                          ? "إعلان النتائج النهائية 🏆"
                          : "Final Results 🏆"
                        : isAr
                          ? "السؤال التالي ←"
                          : "Next Question →"}
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* RIGHT SIDEBAR: GLOWING MONEY LADDER (3 cols) */}
            <aside className="lg:col-span-3 p-4 rounded-3xl border border-amber-400/35 bg-[#070E22]/95 flex flex-col justify-between gap-3">
              <div>
                <div className="text-center text-xs font-black text-amber-300 tracking-wider uppercase pb-2 mb-2 border-b border-blue-900">
                  🏆 {isAr ? "سلّم المليون" : "MONEY LADDER"}
                </div>
                <div className="space-y-1">
                  {reversedLadder.map((step) => {
                    const isCurrent =
                      step.stepNumber === room.currentStep?.stepNumber;
                    const isPassed =
                      step.stepNumber < (room.currentStep?.stepNumber || 0);

                    return (
                      <div
                        key={step.stepNumber}
                        className={`px-3 py-1.5 rounded-xl flex items-center justify-between text-xs font-black transition-all ${
                          isCurrent
                            ? "bg-gradient-to-r from-amber-500 to-yellow-400 text-slate-950 scale-[1.03] shadow-[0_0_20px_rgba(245,158,11,0.65)]"
                            : step.isSafeHaven || step.stepNumber === room.ladder.length
                              ? isPassed
                                ? "bg-emerald-500/20 text-emerald-300 border border-emerald-400/40"
                                : "bg-amber-500/10 text-amber-200 border border-amber-400/30"
                              : isPassed
                                ? "text-emerald-400/80"
                                : "text-slate-400"
                        }`}
                      >
                        <span className="flex items-center gap-1.5">
                          <span className="w-5 text-center opacity-75">
                            {step.stepNumber}
                          </span>
                          {step.isSafeHaven && <span>🛡️</span>}
                          {step.stepNumber === room.ladder.length && <span>👑</span>}
                        </span>
                        <span dir="ltr">{formatMillionaireMoney(step.prize)}</span>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="pt-2 border-t border-blue-900 text-center text-[11px] font-bold text-sky-300">
                {room.settings.mode === "SURVIVAL"
                  ? isAr
                    ? `🔥 متبقي في السباق: ${room.activeRemainingCount}`
                    : `🔥 Still Alive: ${room.activeRemainingCount}`
                  : isAr
                    ? `🎉 الكل يتنافس حتى النهاية!`
                    : `🎉 Everyone plays all rungs!`}
              </div>
            </aside>
          </main>
        )}

      {/* ==================== GAME OVER PODIUM ==================== */}
      {room.phase === "GAME_OVER" && (
        <main className="flex-1 max-w-5xl w-full mx-auto p-6 flex flex-col items-center justify-center space-y-7 text-center">
          <div className="space-y-2">
            <span className="px-4 py-1.5 rounded-full text-xs font-black bg-amber-400 text-slate-950 inline-flex items-center gap-1.5">
              <Crown className="w-4 h-4" />
              {isAr ? "نهاية مسابقة المليون!" : "MILLIONAIRE ARENA FINALE!"}
            </span>
            <h1 className="text-3xl sm:text-5xl font-black text-amber-300">
              {room.players[0]?.prizeMoney >= 1000000
                ? isAr
                  ? `🎉 مبروك للمليونير ${room.players[0].displayName}!`
                  : `🎉 ${room.players[0].displayName} IS A MILLIONAIRE!`
                : isAr
                  ? `🏆 بطل السهرة: ${room.players[0]?.displayName || ""}`
                  : `🏆 Champion: ${room.players[0]?.displayName || ""}`}
            </h1>
          </div>

          {/* Top 3 Podium */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 w-full items-end">
            {room.players.slice(0, 3).map((p, i) => (
              <div
                key={p.id}
                className={`p-6 rounded-3xl border-2 flex flex-col items-center gap-3 ${
                  i === 0
                    ? "border-amber-400 bg-gradient-to-b from-amber-500/25 to-[#0B1530] sm:scale-105 shadow-[0_0_50px_-10px_rgba(245,158,11,0.5)]"
                    : "border-blue-800 bg-[#0A132B]/90"
                }`}
              >
                <div className="text-3xl">
                  {i === 0 ? "🥇" : i === 1 ? "🥈" : "🥉"}
                </div>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={resolveMediaUrl(p.avatarUrl)}
                  alt={p.displayName}
                  className="w-20 h-20 rounded-full object-cover border-4"
                  style={{ borderColor: i === 0 ? "#FBBF24" : p.color }}
                />
                <div className="font-black text-xl">{p.displayName}</div>
                <div
                  dir="ltr"
                  className="text-2xl sm:text-3xl font-black text-amber-300"
                >
                  {formatMillionaireMoney(p.prizeMoney)}
                </div>
                <div className="text-xs font-bold text-slate-300">
                  ✅ {p.correctCount} {isAr ? "إجابة صحيحة" : "correct"} • ⚡ +
                  {p.speedBonus.toLocaleString()}
                </div>
              </div>
            ))}
          </div>

          {/* Full Standings if > 3 players */}
          {room.players.length > 3 && (
            <div className="w-full max-w-2xl p-4 rounded-2xl border border-blue-900 bg-[#0A132B]/80 space-y-2">
              {room.players.slice(3).map((p, idx) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between px-3 py-2 rounded-xl bg-[#0E1A38] text-sm font-bold"
                >
                  <div className="flex items-center gap-3">
                    <span className="text-slate-400 w-6">#{idx + 4}</span>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={resolveMediaUrl(p.avatarUrl)}
                      alt={p.displayName}
                      className="w-7 h-7 rounded-full object-cover"
                    />
                    <span>{p.displayName}</span>
                  </div>
                  <span dir="ltr" className="font-black text-amber-300">
                    {formatMillionaireMoney(p.prizeMoney)}
                  </span>
                </div>
              ))}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-center gap-4 pt-2">
            <button
              type="button"
              onClick={() =>
                socketRef.current?.emit("ml:play_again", {
                  roomCode: room.roomCode,
                })
              }
              className="px-8 py-4 rounded-2xl font-black text-lg inline-flex items-center gap-2 cursor-pointer"
              style={{
                background: "linear-gradient(135deg, #F59E0B, #D97706)",
                color: "#060B1A",
              }}
            >
              <RotateCcw className="w-5 h-5" />
              {isAr ? "لعب جولة جديدة!" : "Play Again!"}
            </button>
            <Link
              href="/arcade"
              className="px-6 py-4 rounded-2xl font-black text-sm border border-blue-700 bg-blue-950/70 hover:bg-blue-900 inline-flex items-center gap-2"
            >
              <Trophy className="w-4 h-4 text-amber-400" />
              {isAr ? "العودة لصالة الألعاب" : "Back to Party Hub"}
            </Link>
          </div>
        </main>
      )}

      {/* Anytime Reconnect QR Modal */}
      {qrOverlayOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setQrOverlayOpen(false)}
        >
          <div
            className="p-7 rounded-3xl border-2 border-amber-400 bg-[#0A132B] max-w-md w-full text-center space-y-4 relative"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setQrOverlayOpen(false)}
              className="absolute top-4 end-4 p-2 rounded-xl bg-slate-800 hover:bg-slate-700 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
            <div className="font-black text-lg text-amber-300 flex items-center justify-center gap-2">
              <Flame className="w-5 h-5" />
              {isAr ? "امسح الـ QR لإعادة الاتصال" : "Scan QR to Join / Reconnect"}
            </div>
            <div className="p-4 bg-white rounded-2xl inline-block">
              <QRCodeSVG value={joinUrl} size={260} level="M" />
            </div>
            <div
              dir="ltr"
              className="text-3xl font-black tracking-[0.22em] text-amber-300"
            >
              {room.roomCode}
            </div>
            <p className="text-xs text-sky-300 break-all">{joinUrl}</p>
          </div>
        </div>
      )}
    </div>
  );
}
