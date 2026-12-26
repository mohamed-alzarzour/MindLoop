"use client";

import { use, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { io, type Socket } from "socket.io-client";
import { QRCodeSVG } from "qrcode.react";
import {
  Bot,
  CheckCircle2,
  Crown,
  ExternalLink,
  Gavel,
  Home,
  Maximize2,
  Minimize2,
  OctagonAlert,
  Play,
  QrCode,
  RotateCcw,
  Sparkles,
  ThumbsDown,
  ThumbsUp,
  Trophy,
  Users,
  Wifi,
  X,
  Zap,
} from "lucide-react";
import {
  ARABIC_LETTERS_EASY,
  ENGLISH_LETTERS_ALL,
  type CreateLetterRushRoomInput,
  type LetterRushRoundScoreResult,
} from "@mindloop/shared";
import { useApp } from "@/providers/AppProvider";
import { MindLoopLogo } from "@/components/MindLoopLogo";
import { apiFetch, getWsUrl, resolveMediaUrl } from "@/lib/api";

interface LrPlayerDTO {
  id: string;
  displayName: string;
  avatarUrl: string;
  color: string;
  isController: boolean;
  isConnected: boolean;
  totalScore: number;
  lastRoundScore: number;
  totalUniqueWords: number;
  stopTriggersCount: number;
  filledCount: number;
  hasSubmittedAll: boolean;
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
  usedLetters: string[];
  players: LrPlayerDTO[];
  scoring: LetterRushRoundScoreResult | null;
  activeChallenge: LrChallengeDTO | null;
  aiJudgedThisRound: boolean;
  stoppedByPlayerId: string | null;
  stoppedByPlayerName: string | null;
  timerEndsAt: number | null;
  timerDurationSec: number;
  serverNow: number;
}

export default function LetterRushTvPage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = use(params);
  const roomCode = code.trim().toUpperCase();
  const { locale } = useApp();
  const isAr = locale === "ar";

  const socketRef = useRef<Socket | null>(null);
  const [room, setRoom] = useState<LrRoomState | null>(null);
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [qrBaseUrl, setQrBaseUrl] = useState("");
  const [showUrlEdit, setShowUrlEdit] = useState(false);
  const [qrOverlayOpen, setQrOverlayOpen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [spinPreviewLetter, setSpinPreviewLetter] = useState("أ");
  const [aiLoading, setAiLoading] = useState(false);
  const [actionMsg, setActionMsg] = useState<string | null>(null);

  // Detect LAN Wi-Fi IP so every phone on the Wi-Fi scans the single QR effortlessly!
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
    const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onFs);
    return () => document.removeEventListener("fullscreenchange", onFs);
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
    const sock = io(getWsUrl(), { withCredentials: true });
    socketRef.current = sock;

    sock.on("connect", () => {
      setConnected(true);
      sock.emit(
        "lr:join_tv",
        { roomCode },
        (res: { ok: boolean; error?: string }) => {
          if (!res.ok) setError(res.error || "Room not found");
        }
      );
    });
    sock.on("disconnect", () => setConnected(false));
    sock.on("lr:state", (state: LrRoomState) => {
      setRoom(state);
    });

    return () => {
      sock.disconnect();
      socketRef.current = null;
    };
  }, [roomCode]);

  // Animated Letter Roulette during SPINNING phase
  useEffect(() => {
    if (!room || room.phase !== "SPINNING") return;
    const letters =
      room.settings.language === "EN"
        ? ENGLISH_LETTERS_ALL
        : ARABIC_LETTERS_EASY;
    const h = window.setInterval(() => {
      const rnd = letters[Math.floor(Math.random() * letters.length)];
      setSpinPreviewLetter(rnd);
    }, 75);
    return () => window.clearInterval(h);
  }, [room]);

  // Smooth synced countdown timer
  useEffect(() => {
    if (!room || !room.timerEndsAt) {
      setSecondsLeft(0);
      return;
    }
    const clockOffset = Date.now() - room.serverNow;
    const endsAtLocal = room.timerEndsAt + clockOffset;
    const update = () => {
      const rem = Math.max(0, Math.ceil((endsAtLocal - Date.now()) / 1000));
      setSecondsLeft(rem);
    };
    update();
    const h = window.setInterval(update, 250);
    return () => window.clearInterval(h);
  }, [room]);

  if (error) {
    return (
      <div className="ml-arena-bg min-h-screen flex items-center justify-center p-6">
        <div className="ml-card p-8 text-center space-y-4">
          <p className="font-black text-lg" style={{ color: "var(--ml-danger)" }}>
            {error}
          </p>
          <Link
            href="/arcade/letter-rush"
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
      <div className="ml-arena-bg min-h-screen flex items-center justify-center">
        <p className="font-bold text-lg" style={{ color: "var(--ml-text-muted)" }}>
          {isAr ? "جاري تشغيل شاشة سباق الحروف..." : "Booting Letter Rush TV..."}
        </p>
      </div>
    );
  }

  const joinUrl = `${qrBaseUrl}/arcade/letter-rush/play/${roomCode}`;

  const handleStartRound = () => {
    socketRef.current?.emit(
      "lr:start_round",
      { roomCode },
      (res: { ok: boolean; error?: string }) => {
        if (!res.ok && res.error) setActionMsg(res.error);
      }
    );
  };

  const handleAiJudge = () => {
    setAiLoading(true);
    setActionMsg(null);
    socketRef.current?.emit(
      "lr:ai_judge",
      { roomCode },
      (res: { ok: boolean; error?: string }) => {
        setAiLoading(false);
        if (!res.ok && res.error) setActionMsg(res.error);
      }
    );
  };

  const maxScore = Math.max(1, ...room.players.map((p) => p.totalScore));
  const uniqueKing = [...room.players].sort(
    (a, b) => b.totalUniqueWords - a.totalUniqueWords
  )[0];
  const speedKing = [...room.players].sort(
    (a, b) => b.stopTriggersCount - a.stopTriggersCount
  )[0];

  return (
    <div className="ml-arena-bg min-h-screen flex flex-col justify-between p-4 sm:p-6 gap-5">
      {/* TOP BROADCAST BAR */}
      <div className="ml-card px-4 sm:px-5 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <MindLoopLogo size="sm" />
          <div>
            <div className="font-black text-base leading-tight">
              🅰️ {room.settings.name}
            </div>
            <div
              className="text-[11px] font-bold flex items-center gap-2"
              style={{ color: "var(--ml-text-muted)" }}
            >
              <Wifi
                className="w-3.5 h-3.5"
                style={{
                  color: connected ? "var(--ml-success)" : "var(--ml-danger)",
                }}
              />
              <span>
                {isAr
                  ? `الجولة ${Math.max(1, room.currentRound)} / ${room.settings.totalRounds}`
                  : `Round ${Math.max(1, room.currentRound)} / ${room.settings.totalRounds}`}
              </span>
              <span>•</span>
              <span className="font-mono" style={{ color: "var(--ml-accent)" }}>
                {roomCode}
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setQrOverlayOpen(true)}
            className="ml-btn-secondary px-3.5 py-2 text-xs font-black inline-flex items-center gap-1.5 cursor-pointer"
          >
            <QrCode className="w-4 h-4" style={{ color: "var(--ml-primary)" }} />
            {isAr ? "عرض QR الانضمام" : "Show Join QR"}
          </button>

          <button
            type="button"
            onClick={() => void toggleFullscreen()}
            className="ml-btn-secondary p-2 cursor-pointer"
            title={isAr ? "ملء الشاشة" : "Fullscreen"}
          >
            {isFullscreen ? (
              <Minimize2 className="w-4 h-4" />
            ) : (
              <Maximize2 className="w-4 h-4" />
            )}
          </button>

          <Link
            href="/arcade"
            className="ml-btn-secondary p-2"
            title={isAr ? "صالة الألعاب" : "Party Hub"}
          >
            <Home className="w-4 h-4" />
          </Link>
        </div>
      </div>

      {actionMsg && (
        <div
          className="max-w-xl mx-auto px-4 py-2 rounded-xl text-xs font-bold border text-center"
          style={{ borderColor: "var(--ml-danger)", color: "var(--ml-danger)" }}
        >
          {actionMsg}
        </div>
      )}

      {/* ==================== PHASE 1: SINGLE SHARED QR LOBBY ==================== */}
      {room.phase === "LOBBY" && (
        <div className="flex-1 max-w-7xl w-full mx-auto grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          {/* Left: GIANT SINGLE QR FOR ALL PLAYERS */}
          <div className="lg:col-span-5 flex flex-col items-center text-center gap-5 ml-pop-in">
            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full text-xs font-black border" style={{ backgroundColor: "var(--ml-surface)", borderColor: "var(--ml-primary)", color: "var(--ml-primary)" }}>
              <QrCode className="w-4 h-4" />
              {isAr
                ? "QR واحد لكل الموجودين (حتى 12 لاعب)!"
                : "ONE Shared QR for Everyone (Up to 12 Players)!"}
            </div>

            <div
              className="ml-card p-6 border-4 flex flex-col items-center gap-4 shadow-2xl"
              style={{
                borderColor: "var(--ml-primary)",
                boxShadow: "0 26px 60px -18px var(--ml-glow)",
              }}
            >
              <div className="p-4 rounded-3xl bg-white shadow-inner">
                <QRCodeSVG
                  value={joinUrl}
                  size={290}
                  level="M"
                  fgColor="#0E111D"
                  bgColor="#FFFFFF"
                />
              </div>

              <div className="space-y-1">
                <div className="text-[11px] font-bold" style={{ color: "var(--ml-text-muted)" }}>
                  {isAr ? "أو أدخل الكود في صفحة الانضمام:" : "Or enter code on /join:"}
                </div>
                <div
                  className="text-4xl font-black font-mono tracking-[0.22em]"
                  style={{ color: "var(--ml-accent)" }}
                >
                  {roomCode}
                </div>
              </div>

              <a
                href={`/arcade/letter-rush/play/${roomCode}`}
                target="_blank"
                rel="noreferrer"
                className="text-xs font-bold inline-flex items-center gap-1 underline opacity-80 hover:opacity-100"
                style={{ color: "var(--ml-text-muted)" }}
              >
                {isAr ? "فتح جوال لاعب تجريبي بنافذة جديدة" : "Open Test Player Tab"}
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>

            {/* Editable LAN Base URL */}
            <div className="text-xs" dir="ltr">
              {showUrlEdit ? (
                <div className="flex items-center gap-2">
                  <input
                    className="ml-input !py-1 !px-2.5 !w-56 text-xs font-mono"
                    value={qrBaseUrl}
                    onChange={(e) => setQrBaseUrl(e.target.value)}
                  />
                  <button
                    type="button"
                    onClick={() => setShowUrlEdit(false)}
                    className="ml-btn-secondary px-2.5 py-1 text-xs cursor-pointer"
                  >
                    OK
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setShowUrlEdit(true)}
                  className="underline font-mono text-[11px] opacity-70 cursor-pointer"
                  style={{ color: "var(--ml-text-muted)" }}
                >
                  {qrBaseUrl}
                </button>
              )}
            </div>
          </div>

          {/* Right: LIVE PLAYER ROSTER + CATEGORIES PREVIEW + START */}
          <div className="lg:col-span-7 space-y-6 ml-pop-in">
            <div className="ml-card p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-xl font-black flex items-center gap-2">
                  <Users className="w-5 h-5" style={{ color: "var(--ml-accent)" }} />
                  {isAr
                    ? `اللاعبون المتصلون (${room.players.length} / 12)`
                    : `Joined Players (${room.players.length} / 12)`}
                </h2>
                <span className="text-xs font-bold" style={{ color: "var(--ml-text-muted)" }}>
                  {room.settings.uniquePoints}{" "}
                  {isAr ? "فريدة" : "unique"} / {room.settings.duplicatePoints}{" "}
                  {isAr ? "متشابهة" : "dup"}
                </span>
              </div>

              {room.players.length === 0 ? (
                <div className="py-12 text-center space-y-2">
                  <Sparkles
                    className="w-12 h-12 mx-auto ml-spark-pulse"
                    style={{ color: "var(--ml-accent)" }}
                  />
                  <p className="font-black text-lg">
                    {isAr
                      ? "بانتظار مسح الـ QR من جوالات اللاعبين..."
                      : "Waiting for players to scan the QR..."}
                  </p>
                  <p className="text-xs" style={{ color: "var(--ml-text-muted)" }}>
                    {isAr
                      ? "المسجّلون يدخلون بصورهم وأسمائهم تلقائياً، والضيوف يكتبون اسمهم ويختارون شخصية!"
                      : "Logged-in users join automatically with their avatar; guests pick a nickname & avatar!"}
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {room.players.map((p) => (
                    <div
                      key={p.id}
                      className="ml-card-elevated p-3 flex items-center gap-3 border-2 ml-pop-in"
                      style={{
                        borderColor: p.color,
                        opacity: p.isConnected ? 1 : 0.55,
                      }}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={resolveMediaUrl(p.avatarUrl)}
                        alt={p.displayName}
                        className="w-12 h-12 rounded-xl object-cover shrink-0 border-2"
                        style={{ borderColor: p.color }}
                      />
                      <div className="min-w-0">
                        <div className="font-black text-sm truncate">
                          {p.displayName}
                        </div>
                        <div
                          className="text-[10px] font-bold"
                          style={{
                            color: p.isConnected
                              ? "var(--ml-success)"
                              : "var(--ml-text-muted)",
                          }}
                        >
                          {p.isConnected
                            ? isAr
                              ? "● جاهز"
                              : "● Ready"
                            : isAr
                              ? "○ متصل سابقاً"
                              : "○ Offline"}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Active Categories Strip */}
              <div className="pt-3 border-t space-y-2" style={{ borderColor: "var(--ml-border)" }}>
                <div className="text-xs font-bold" style={{ color: "var(--ml-text-muted)" }}>
                  {isAr ? "خانات التحدي:" : "Round Categories:"}
                </div>
                <div className="flex flex-wrap gap-2">
                  {room.settings.categories.map((c) => (
                    <span
                      key={c.id}
                      className="px-3 py-1.5 rounded-xl text-xs font-black border"
                      style={{
                        backgroundColor: "var(--ml-bg-elevated)",
                        borderColor: "var(--ml-border)",
                      }}
                    >
                      {c.emoji} {isAr ? c.nameAr : c.nameEn}
                    </span>
                  ))}
                </div>
              </div>

              <button
                type="button"
                disabled={room.players.length === 0}
                onClick={handleStartRound}
                className="ml-btn-primary w-full py-4 text-lg inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-40"
              >
                <Play className="w-5 h-5" />
                {isAr
                  ? "🎡 ابدأ الجولة الأولى ودوّر عجلة الحروف!"
                  : "🎡 Spin Letter Wheel & Start Round 1!"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================== PHASE 2: SPINNING LETTER WHEEL ==================== */}
      {room.phase === "SPINNING" && (
        <div className="flex-1 flex flex-col items-center justify-center text-center gap-6 ml-pop-in">
          <div
            className="text-sm sm:text-lg font-black uppercase tracking-widest px-5 py-2 rounded-full border"
            style={{
              borderColor: "var(--ml-accent)",
              color: "var(--ml-accent)",
              backgroundColor: "var(--ml-surface)",
            }}
          >
            {isAr
              ? `🎡 جاري اختيار حرف الجولة ${room.currentRound}...`
              : `🎡 Spinning Letter for Round ${room.currentRound}...`}
          </div>

          <div
            className="w-56 h-56 sm:w-72 sm:h-72 rounded-[3rem] flex items-center justify-center text-[9rem] sm:text-[11rem] font-black border-4 shadow-2xl ml-spark-pulse"
            style={{
              background:
                "linear-gradient(135deg, var(--ml-primary), var(--ml-pop))",
              borderColor: "var(--ml-accent)",
              color: "#fff",
              boxShadow: "0 30px 90px -20px var(--ml-glow)",
            }}
          >
            {spinPreviewLetter}
          </div>

          <p className="text-lg font-bold" style={{ color: "var(--ml-text-muted)" }}>
            {isAr ? "جهّزوا أصابعكم على الجوالات! ⚡" : "Get your thumbs ready! ⚡"}
          </p>
        </div>
      )}

      {/* ==================== PHASE 3: LIVE TYPING RACE ==================== */}
      {room.phase === "TYPING" && (
        <div className="flex-1 max-w-7xl w-full mx-auto flex flex-col justify-center gap-6 ml-pop-in">
          {/* STOP SLAM ALERT BANNER */}
          {room.stoppedByPlayerName && (
            <div
              className="p-4 rounded-2xl border-2 text-center font-black text-xl sm:text-2xl flex items-center justify-center gap-3 animate-pulse"
              style={{
                backgroundColor:
                  "color-mix(in srgb, var(--ml-danger) 24%, var(--ml-surface))",
                borderColor: "var(--ml-danger)",
                color: "#fff",
              }}
            >
              <OctagonAlert className="w-8 h-8" style={{ color: "var(--ml-danger)" }} />
              {isAr
                ? `🛑 «${room.stoppedByPlayerName}» ضغط ستوب! آخر ${secondsLeft} ثواني للجميع!`
                : `🛑 ${room.stoppedByPlayerName} slammed STOP! Final ${secondsLeft}s!`}
            </div>
          )}

          {/* Hero Letter + Giant Countdown */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
            <div className="md:col-span-5 flex flex-col items-center">
              <div
                className="w-48 h-48 sm:w-56 sm:h-56 rounded-[2.5rem] flex flex-col items-center justify-center border-4 shadow-2xl"
                style={{
                  background:
                    "linear-gradient(135deg, var(--ml-primary), var(--ml-pop))",
                  borderColor: "var(--ml-accent)",
                  color: "#fff",
                }}
              >
                <span className="text-xs font-black opacity-80">
                  {isAr ? "حرف الجولة" : "LETTER"}
                </span>
                <span className="text-8xl sm:text-9xl font-black leading-none mt-1">
                  {room.currentLetter}
                </span>
              </div>
            </div>

            <div className="md:col-span-7 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div
                  className="font-mono text-6xl sm:text-7xl font-black px-6 py-3 rounded-3xl border-2"
                  style={{
                    backgroundColor: "var(--ml-surface)",
                    borderColor:
                      secondsLeft <= 10 ? "var(--ml-danger)" : "var(--ml-accent)",
                    color:
                      secondsLeft <= 10 ? "var(--ml-danger)" : "var(--ml-accent)",
                  }}
                >
                  00:{String(secondsLeft).padStart(2, "0")}
                </div>

                <button
                  type="button"
                  onClick={() =>
                    socketRef.current?.emit("lr:end_typing_early", { roomCode })
                  }
                  className="ml-btn-secondary px-4 py-2.5 text-xs font-black cursor-pointer"
                >
                  {isAr ? "إنهاء الوقت الآن" : "End Timer Now"}
                </button>
              </div>

              <div className="flex flex-wrap gap-2">
                {room.settings.categories.map((c) => (
                  <span
                    key={c.id}
                    className="px-4 py-2 rounded-2xl text-sm sm:text-base font-black border"
                    style={{
                      backgroundColor: "var(--ml-surface)",
                      borderColor: "var(--ml-border)",
                    }}
                  >
                    {c.emoji} {isAr ? c.nameAr : c.nameEn}
                  </span>
                ))}
              </div>
            </div>
          </div>

          {/* Live Player Typing Progress Bars (No words leaked!) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {room.players.map((p) => {
              const pct = Math.round(
                (p.filledCount / Math.max(1, room.settings.categories.length)) *
                  100
              );
              return (
                <div
                  key={p.id}
                  className="ml-card p-4 space-y-2.5 border-2"
                  style={{
                    borderColor: p.hasSubmittedAll ? "var(--ml-success)" : p.color,
                  }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={resolveMediaUrl(p.avatarUrl)}
                        alt={p.displayName}
                        className="w-10 h-10 rounded-xl object-cover shrink-0"
                      />
                      <span className="font-black text-sm truncate">
                        {p.displayName}
                      </span>
                    </div>
                    <span
                      className="text-xs font-black shrink-0"
                      style={{
                        color: p.hasSubmittedAll
                          ? "var(--ml-success)"
                          : "var(--ml-accent)",
                      }}
                    >
                      {p.filledCount}/{room.settings.categories.length}
                    </span>
                  </div>
                  <div
                    className="w-full h-2.5 rounded-full overflow-hidden"
                    style={{ backgroundColor: "var(--ml-bg-elevated)" }}
                  >
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{
                        width: `${pct}%`,
                        backgroundColor: p.hasSubmittedAll
                          ? "var(--ml-success)"
                          : p.color,
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ==================== PHASE 4: REVIEW & CROWD COURT ==================== */}
      {room.phase === "REVIEW" && room.scoring && (
        <div className="flex-1 max-w-7xl w-full mx-auto space-y-5 ml-pop-in">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span
                className="w-12 h-12 rounded-2xl flex items-center justify-center text-2xl font-black text-white"
                style={{ backgroundColor: "var(--ml-primary)" }}
              >
                {room.currentLetter}
              </span>
              <div>
                <h2 className="text-xl sm:text-2xl font-black">
                  {isAr
                    ? "مراجعة الإجابات ومحكمة الشلة ⚖️"
                    : "Round Review & Crowd Court ⚖️"}
                </h2>
                <p className="text-xs" style={{ color: "var(--ml-text-muted)" }}>
                  {isAr
                    ? `أخضر = فريدة (+${room.settings.uniquePoints}) • أصفر = متشابهة (+${room.settings.duplicatePoints}) • أحمر = مرفوضة/خاطئة (0). يمكنك من شاشة الكمبيوتر الضغط على ✓ صح أو ✗ خطأ لأي إجابة لتغيير النقاط فوراً!`
                    : `Green = Unique (+${room.settings.uniquePoints}) • Amber = Duplicate (+${room.settings.duplicatePoints}) • Red = Invalid/Rejected (0). Click ✓ or ✗ on any answer right from the host screen to override points instantly!`}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={aiLoading}
                onClick={handleAiJudge}
                className="ml-btn-secondary px-4 py-2.5 text-xs font-black inline-flex items-center gap-1.5 cursor-pointer"
                style={{ borderColor: "var(--ml-accent)", color: "var(--ml-accent)" }}
              >
                <Bot className="w-4 h-4" />
                {aiLoading
                  ? isAr
                    ? "Gemini يحكّم..."
                    : "AI Judging..."
                  : isAr
                    ? "🤖 تحكيم Gemini AI"
                    : "🤖 Gemini AI Judge"}
              </button>

              <button
                type="button"
                onClick={() =>
                  socketRef.current?.emit("lr:commit_round", { roomCode })
                }
                className="ml-btn-primary px-6 py-2.5 text-sm inline-flex items-center gap-2 cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                {isAr ? "اعتماد النقاط والترتيب" : "Confirm Scores"}
              </button>
            </div>
          </div>

          {/* LIVE CROWD COURT VOTING BANNER */}
          {room.activeChallenge && (
            <div
              className="ml-card p-5 border-2 flex flex-wrap items-center justify-between gap-4 ml-pop-in"
              style={{
                borderColor: "var(--ml-accent)",
                background:
                  "linear-gradient(110deg, color-mix(in srgb, var(--ml-accent) 18%, var(--ml-surface)), var(--ml-surface))",
              }}
            >
              <div className="flex items-center gap-3">
                <Gavel className="w-8 h-8 shrink-0" style={{ color: "var(--ml-accent)" }} />
                <div>
                  <div className="text-xs font-black" style={{ color: "var(--ml-accent)" }}>
                    {isAr
                      ? `⚖️ محكمة الشلة — اعتراض من ${room.activeChallenge.challengerName} على كلمة ${room.activeChallenge.targetPlayerName}:`
                      : `⚖️ Crowd Court — ${room.activeChallenge.challengerName} challenged ${room.activeChallenge.targetPlayerName}'s word:`}
                  </div>
                  <div className="text-2xl sm:text-3xl font-black mt-0.5">
                    «{room.activeChallenge.word}»
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <span
                  className="px-4 py-2 rounded-xl text-sm font-black inline-flex items-center gap-1.5"
                  style={{
                    backgroundColor:
                      "color-mix(in srgb, var(--ml-success) 20%, transparent)",
                    color: "var(--ml-success)",
                  }}
                >
                  <ThumbsUp className="w-4 h-4" />
                  {
                    Object.values(room.activeChallenge.votes).filter(
                      (v) => v === "ACCEPT"
                    ).length
                  }
                </span>
                <span
                  className="px-4 py-2 rounded-xl text-sm font-black inline-flex items-center gap-1.5"
                  style={{
                    backgroundColor:
                      "color-mix(in srgb, var(--ml-danger) 20%, transparent)",
                    color: "var(--ml-danger)",
                  }}
                >
                  <ThumbsDown className="w-4 h-4" />
                  {
                    Object.values(room.activeChallenge.votes).filter(
                      (v) => v === "REJECT"
                    ).length
                  }
                </span>
                <button
                  type="button"
                  onClick={() =>
                    socketRef.current?.emit("lr:close_challenge", {
                      roomCode,
                      forceDecision: "ACCEPT",
                    })
                  }
                  className="ml-btn-secondary px-3 py-1.5 text-xs cursor-pointer"
                >
                  {isAr ? "قبول" : "Accept"}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    socketRef.current?.emit("lr:close_challenge", {
                      roomCode,
                      forceDecision: "REJECT",
                    })
                  }
                  className="px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer"
                  style={{ backgroundColor: "var(--ml-danger)", color: "#fff" }}
                >
                  {isAr ? "رفض" : "Reject"}
                </button>
              </div>
            </div>
          )}

          {/* FULL ANSWERS MATRIX */}
          <div className="ml-card overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b" style={{ borderColor: "var(--ml-border)" }}>
                  <th className="p-3.5 text-start font-black">
                    {isAr ? "الخانة" : "Category"}
                  </th>
                  {room.players.map((p) => (
                    <th key={p.id} className="p-3.5 text-center min-w-[140px]">
                      <div className="flex flex-col items-center gap-1">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={resolveMediaUrl(p.avatarUrl)}
                          alt={p.displayName}
                          className="w-9 h-9 rounded-full object-cover border-2"
                          style={{ borderColor: p.color }}
                        />
                        <span className="font-black text-xs">{p.displayName}</span>
                        <span
                          className="text-xs font-black px-2 py-0.5 rounded-full"
                          style={{
                            backgroundColor: "var(--ml-bg-elevated)",
                            color: "var(--ml-accent)",
                          }}
                        >
                          +{room.scoring?.roundTotals[p.id] ?? 0}
                        </span>
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y" style={{ borderColor: "var(--ml-border)" }}>
                {room.settings.categories.map((cat) => (
                  <tr key={cat.id}>
                    <td className="p-3.5 font-black whitespace-nowrap">
                      {cat.emoji} {isAr ? cat.nameAr : cat.nameEn}
                    </td>
                    {room.players.map((p) => {
                      const cell = room.scoring?.cells[p.id]?.[cat.id];
                      const status = cell?.status || "EMPTY";
                      const isAccepted =
                        status === "UNIQUE" || status === "DUPLICATE";
                      const hasWord = Boolean(cell?.rawText?.trim());
                      const badgeColor =
                        status === "UNIQUE"
                          ? "var(--ml-success)"
                          : status === "DUPLICATE"
                            ? "var(--ml-accent)"
                            : "var(--ml-danger)";

                      const judgeCell = (decision: "ACCEPT" | "REJECT") => {
                        socketRef.current?.emit("lr:host_judge_cell", {
                          roomCode,
                          targetPlayerId: p.id,
                          categoryId: cat.id,
                          decision,
                        });
                      };

                      return (
                        <td key={p.id} className="p-2.5 text-center">
                          <div
                            className="p-2.5 rounded-xl border space-y-1.5 transition-all"
                            style={{
                              borderColor:
                                status === "EMPTY"
                                  ? "var(--ml-border)"
                                  : badgeColor,
                              backgroundColor:
                                status === "EMPTY"
                                  ? "transparent"
                                  : `color-mix(in srgb, ${badgeColor} 12%, transparent)`,
                            }}
                          >
                            <div
                              className={`font-black text-sm ${
                                status === "REJECTED" ? "line-through opacity-60" : ""
                              }`}
                            >
                              {cell?.rawText || "—"}
                            </div>
                            <div
                              className="text-[11px] font-black"
                              style={{ color: badgeColor }}
                            >
                              {status === "UNIQUE"
                                ? `+${cell?.points} ✨`
                                : status === "DUPLICATE"
                                  ? `+${cell?.points} (${isAr ? "مكررة" : "Dup"})`
                                  : status === "INVALID_LETTER"
                                    ? isAr
                                      ? "0 (حرف خاطئ)"
                                      : "0 (Wrong letter)"
                                    : status === "REJECTED"
                                      ? isAr
                                        ? "0 (مرفوضة)"
                                        : "0 (Rejected)"
                                      : "0"}
                            </div>
                            {hasWord && (
                              <div className="flex items-center justify-center gap-1.5 pt-1">
                                <button
                                  type="button"
                                  onClick={() => judgeCell("ACCEPT")}
                                  className="px-2 py-1 rounded-lg text-[10px] font-black border inline-flex items-center gap-0.5 cursor-pointer transition hover:brightness-110"
                                  style={{
                                    backgroundColor: isAccepted
                                      ? "var(--ml-success)"
                                      : "var(--ml-bg-elevated)",
                                    borderColor: isAccepted
                                      ? "var(--ml-success)"
                                      : "var(--ml-border)",
                                    color: isAccepted ? "#fff" : "var(--ml-text-muted)",
                                  }}
                                  title={isAr ? "اعتماد الإجابة وإعطاء نقاط" : "Accept answer"}
                                >
                                  <CheckCircle2 className="w-3 h-3" />
                                  {isAr ? "صح" : "OK"}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => judgeCell("REJECT")}
                                  className="px-2 py-1 rounded-lg text-[10px] font-black border inline-flex items-center gap-0.5 cursor-pointer transition hover:brightness-110"
                                  style={{
                                    backgroundColor: !isAccepted
                                      ? "var(--ml-danger)"
                                      : "var(--ml-bg-elevated)",
                                    borderColor: !isAccepted
                                      ? "var(--ml-danger)"
                                      : "var(--ml-border)",
                                    color: !isAccepted ? "#fff" : "var(--ml-text-muted)",
                                  }}
                                  title={isAr ? "جعل الإجابة خاطئة (0 نقاط)" : "Mark wrong (0 pts)"}
                                >
                                  <X className="w-3 h-3" />
                                  {isAr ? "خطأ" : "Wrong"}
                                </button>
                              </div>
                            )}
                            {cell?.aiNote && (
                              <div
                                className="text-[10px]"
                                style={{ color: "var(--ml-text-muted)" }}
                              >
                                🤖 {cell.aiNote}
                              </div>
                            )}
                          </div>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ==================== PHASE 5: ROUND RESULTS SCOREBOARD ==================== */}
      {room.phase === "ROUND_RESULTS" && (
        <div className="flex-1 max-w-4xl w-full mx-auto flex flex-col justify-center gap-6 ml-pop-in">
          <div className="text-center space-y-2">
            <span
              className="px-4 py-1 rounded-full text-xs font-black"
              style={{
                backgroundColor: "var(--ml-surface)",
                color: "var(--ml-accent)",
              }}
            >
              {isAr
                ? `ترتيب اللاعبين بعد الجولة ${room.currentRound} من ${room.settings.totalRounds}`
                : `Standings After Round ${room.currentRound} of ${room.settings.totalRounds}`}
            </span>
            <h2 className="text-3xl sm:text-4xl font-black">
              {isAr ? "🏆 لوحة المتصدرين" : "🏆 Live Standings"}
            </h2>
          </div>

          <div className="space-y-3">
            {room.players.map((p, idx) => (
              <div
                key={p.id}
                className="ml-card p-4 flex items-center gap-4 border-2"
                style={{
                  borderColor: idx === 0 ? "var(--ml-accent)" : "var(--ml-border)",
                }}
              >
                <span className="text-2xl font-black w-10 text-center">
                  {idx === 0 ? "🥇" : idx === 1 ? "🥈" : idx === 2 ? "🥉" : `#${idx + 1}`}
                </span>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={resolveMediaUrl(p.avatarUrl)}
                  alt={p.displayName}
                  className="w-12 h-12 rounded-2xl object-cover border-2 shrink-0"
                  style={{ borderColor: p.color }}
                />
                <div className="flex-1 space-y-1.5 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-black text-base truncate">
                      {p.displayName}
                    </span>
                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className="text-xs font-black px-2.5 py-0.5 rounded-full"
                        style={{
                          backgroundColor:
                            "color-mix(in srgb, var(--ml-success) 18%, transparent)",
                          color: "var(--ml-success)",
                        }}
                      >
                        +{p.lastRoundScore}
                      </span>
                      <span
                        className="text-2xl font-black"
                        style={{ color: "var(--ml-accent)" }}
                      >
                        {p.totalScore}
                      </span>
                    </div>
                  </div>
                  <div
                    className="h-2.5 rounded-full overflow-hidden"
                    style={{ backgroundColor: "var(--ml-bg-elevated)" }}
                  >
                    <div
                      className="h-full rounded-full transition-all duration-700"
                      style={{
                        width: `${Math.max(8, Math.round((p.totalScore / maxScore) * 100))}%`,
                        backgroundColor: p.color,
                      }}
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>

          <button
            type="button"
            onClick={handleStartRound}
            className="ml-btn-primary py-4 px-8 text-lg mx-auto inline-flex items-center gap-2 cursor-pointer"
          >
            <Zap className="w-5 h-5" />
            {isAr
              ? `🎡 دوّر العجلة للجولة ${room.currentRound + 1}!`
              : `🎡 Spin Wheel for Round ${room.currentRound + 1}!`}
          </button>
        </div>
      )}

      {/* ==================== PHASE 6: GAME OVER CHAMPION PODIUM ==================== */}
      {room.phase === "GAME_OVER" && (
        <div className="flex-1 max-w-5xl w-full mx-auto flex flex-col items-center justify-center text-center gap-7 ml-pop-in">
          <Trophy className="w-20 h-20" style={{ color: "var(--ml-accent)" }} />
          <div className="space-y-2">
            <span className="text-sm font-black uppercase tracking-widest" style={{ color: "var(--ml-success)" }}>
              {isAr ? "بطل سهرة سباق الحروف!" : "Letter Rush Champion!"}
            </span>
            <h1 className="text-4xl sm:text-6xl font-black ml-text-gradient">
              {room.players[0]?.displayName}
            </h1>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 w-full">
            {room.players.slice(0, 3).map((p, idx) => (
              <div
                key={p.id}
                className="ml-card p-6 flex flex-col items-center gap-3 border-2"
                style={{
                  borderColor:
                    idx === 0
                      ? "var(--ml-accent)"
                      : idx === 1
                        ? "var(--ml-primary)"
                        : "var(--ml-border)",
                }}
              >
                <span className="text-3xl">
                  {idx === 0 ? "🥇" : idx === 1 ? "🥈" : "🥉"}
                </span>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={resolveMediaUrl(p.avatarUrl)}
                  alt={p.displayName}
                  className="w-20 h-20 rounded-2xl object-cover border-4"
                  style={{ borderColor: p.color }}
                />
                <div className="font-black text-xl">{p.displayName}</div>
                <div
                  className="text-4xl font-black"
                  style={{ color: "var(--ml-accent)" }}
                >
                  {p.totalScore}
                </div>
              </div>
            ))}
          </div>

          {/* Fun Superlatives */}
          <div className="flex flex-wrap justify-center gap-3 text-xs font-black">
            {uniqueKing && uniqueKing.totalUniqueWords > 0 && (
              <span className="ml-card px-4 py-2 inline-flex items-center gap-2">
                <Crown className="w-4 h-4" style={{ color: "var(--ml-accent)" }} />
                {isAr
                  ? `🧠 ملك الكلمات الفريدة: ${uniqueKing.displayName} (${uniqueKing.totalUniqueWords} كلمة)`
                  : `🧠 Unique Word King: ${uniqueKing.displayName} (${uniqueKing.totalUniqueWords})`}
              </span>
            )}
            {speedKing && speedKing.stopTriggersCount > 0 && (
              <span className="ml-card px-4 py-2 inline-flex items-center gap-2">
                <Zap className="w-4 h-4" style={{ color: "var(--ml-primary)" }} />
                {isAr
                  ? `⚡ أسرع ستوب: ${speedKing.displayName} (${speedKing.stopTriggersCount}×)`
                  : `⚡ Fastest STOP: ${speedKing.displayName} (${speedKing.stopTriggersCount}×)`}
              </span>
            )}
          </div>

          <div className="flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() =>
                socketRef.current?.emit("lr:play_again", { roomCode })
              }
              className="ml-btn-primary px-8 py-3.5 text-base inline-flex items-center gap-2 cursor-pointer"
            >
              <RotateCcw className="w-5 h-5" />
              {isAr ? "مباراة جديدة بنفس الجوالات!" : "Play Again (Same Phones!)"}
            </button>
            <Link
              href="/arcade"
              className="ml-btn-secondary px-6 py-3.5 text-base"
            >
              {isAr ? "صالة الألعاب" : "Party Hub"}
            </Link>
          </div>
        </div>
      )}

      {/* REOPEN JOIN QR FULL-SCREEN OVERLAY (ANYTIME DURING MATCH!) */}
      {qrOverlayOpen && (
        <div
          className="fixed inset-0 z-50 backdrop-blur-xl flex flex-col items-center justify-center p-6 gap-6"
          style={{
            backgroundColor: "color-mix(in srgb, var(--ml-bg) 95%, transparent)",
          }}
        >
          <button
            type="button"
            onClick={() => setQrOverlayOpen(false)}
            className="ml-btn-primary px-5 py-2.5 text-sm inline-flex items-center gap-2 cursor-pointer"
          >
            <X className="w-4 h-4" />
            {isAr ? "العودة للعبة" : "Back to Game"}
          </button>

          <div className="ml-card p-6 border-4 flex flex-col items-center gap-4" style={{ borderColor: "var(--ml-primary)" }}>
            <div className="p-5 rounded-3xl bg-white">
              <QRCodeSVG
                value={joinUrl}
                size={320}
                level="M"
                fgColor="#0E111D"
                bgColor="#FFFFFF"
              />
            </div>
            <div
              className="text-4xl font-black font-mono tracking-[0.22em]"
              style={{ color: "var(--ml-accent)" }}
            >
              {roomCode}
            </div>
            <p className="text-xs font-bold" style={{ color: "var(--ml-text-muted)" }}>
              {isAr
                ? "امسح الكود بجوالك للانضمام أو العودة للعبة فوراً"
                : "Scan on your phone to join or jump back in immediately"}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
