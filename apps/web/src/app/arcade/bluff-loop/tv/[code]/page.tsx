"use client";

import { use, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { io, type Socket } from "socket.io-client";
import { QRCodeSVG } from "qrcode.react";
import {
  CheckCircle2,
  Crown,
  ExternalLink,
  Home,
  Maximize2,
  Minimize2,
  Play,
  QrCode,
  RotateCcw,
  Search,
  Sparkles,
  Trophy,
  Users,
  Wifi,
  X,
  Zap,
} from "lucide-react";
import type {
  BluffRoundScoreSummary,
  CreateBluffLoopRoomInput,
} from "@mindloop/shared";
import { useApp } from "@/providers/AppProvider";
import { MindLoopLogo } from "@/components/MindLoopLogo";
import { apiFetch, getWsUrl, resolveMediaUrl } from "@/lib/api";

interface BfPlayerDTO {
  id: string;
  displayName: string;
  avatarUrl: string;
  color: string;
  isController: boolean;
  isConnected: boolean;
  totalScore: number;
  lastRoundDelta: number;
  totalFooledCount: number;
  totalTruthsFound: number;
  hasSubmittedLie: boolean;
  hasVoted: boolean;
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
  revealSummary: BluffRoundScoreSummary | null;
  players: BfPlayerDTO[];
  timerEndsAt: number | null;
  serverNow: number;
}

export default function BluffLoopTvPage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = use(params);
  const roomCode = code.trim().toUpperCase();
  const { locale } = useApp();
  const isAr = locale === "ar";

  const socketRef = useRef<Socket | null>(null);
  const [room, setRoom] = useState<BfRoomState | null>(null);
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
        "bf:join_tv",
        { roomCode },
        (res: { ok: boolean; error?: string }) => {
          if (!res.ok) setError(res.error || "Room not found");
        }
      );
    });
    sock.on("disconnect", () => setConnected(false));
    sock.on("bf:state", (state: BfRoomState) => setRoom(state));

    return () => {
      sock.disconnect();
      socketRef.current = null;
    };
  }, [roomCode]);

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

  if (error) {
    return (
      <div className="ml-arena-bg min-h-screen flex items-center justify-center p-6">
        <div className="ml-card p-8 text-center space-y-4">
          <p className="font-black text-lg" style={{ color: "var(--ml-danger)" }}>
            {error}
          </p>
          <Link
            href="/arcade/bluff-loop"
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
          {isAr ? "جاري تشغيل الفخ والكذّاب..." : "Booting Bluff Loop TV..."}
        </p>
      </div>
    );
  }

  const joinUrl = `${qrBaseUrl}/arcade/bluff-loop/play/${roomCode}`;
  const masterBluffer = [...room.players].sort(
    (a, b) => b.totalFooledCount - a.totalFooledCount
  )[0];
  const truthDetective = [...room.players].sort(
    (a, b) => b.totalTruthsFound - a.totalTruthsFound
  )[0];

  const renderPromptWithBlank = (text: string, filledTruth?: string) => {
    const parts = text.split("______");
    if (parts.length < 2) return text;
    return (
      <>
        {parts[0]}
        <span
          className="inline-block px-4 py-0.5 mx-1 rounded-2xl border-2 align-baseline"
          style={{
            borderColor: filledTruth ? "var(--ml-success)" : "#EC4899",
            backgroundColor: filledTruth
              ? "color-mix(in srgb, var(--ml-success) 20%, transparent)"
              : "rgba(236,72,153,0.18)",
            color: filledTruth ? "var(--ml-success)" : "#F472B6",
          }}
        >
          {filledTruth || "؟؟؟؟؟"}
        </span>
        {parts.slice(1).join("______")}
      </>
    );
  };

  return (
    <div className="ml-arena-bg min-h-screen flex flex-col justify-between p-4 sm:p-6 gap-5">
      {/* TOP BAR */}
      <div className="ml-card px-4 sm:px-5 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <MindLoopLogo size="sm" />
          <div>
            <div className="font-black text-base leading-tight">
              🎭 {room.settings.name}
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

        {room.isFinalDouble && room.phase !== "LOBBY" && room.phase !== "GAME_OVER" && (
          <span className="px-4 py-1.5 rounded-full text-xs sm:text-sm font-black text-white bg-gradient-to-r from-pink-500 to-amber-500 shadow-lg inline-flex items-center gap-1.5">
            <Zap className="w-4 h-4" />
            {isAr ? "الجولة الأخيرة — نقاط مضاعفة 2×!" : "FINAL ROUND — 2× DOUBLE POINTS!"}
          </span>
        )}

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setQrOverlayOpen(true)}
            className="ml-btn-secondary px-3.5 py-2 text-xs font-black inline-flex items-center gap-1.5 cursor-pointer"
          >
            <QrCode className="w-4 h-4" style={{ color: "#EC4899" }} />
            {isAr ? "عرض QR" : "Join QR"}
          </button>
          <button
            type="button"
            onClick={() => void toggleFullscreen()}
            className="ml-btn-secondary p-2 cursor-pointer"
          >
            {isFullscreen ? (
              <Minimize2 className="w-4 h-4" />
            ) : (
              <Maximize2 className="w-4 h-4" />
            )}
          </button>
          <Link href="/arcade" className="ml-btn-secondary p-2">
            <Home className="w-4 h-4" />
          </Link>
        </div>
      </div>

      {/* ==================== PHASE 1: LOBBY ==================== */}
      {room.phase === "LOBBY" && (
        <div className="flex-1 max-w-7xl w-full mx-auto grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-5 flex flex-col items-center text-center gap-4 ml-pop-in">
            <div className="ml-card p-6 border-4 flex flex-col items-center gap-4 shadow-2xl" style={{ borderColor: "#EC4899" }}>
              <div className="p-4 rounded-3xl bg-white">
                <QRCodeSVG
                  value={joinUrl}
                  size={280}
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
              <a
                href={`/arcade/bluff-loop/play/${roomCode}`}
                target="_blank"
                rel="noreferrer"
                className="text-xs font-bold inline-flex items-center gap-1 underline opacity-80"
                style={{ color: "var(--ml-text-muted)" }}
              >
                {isAr ? "فتح جوال لاعب تجريبي" : "Open Test Player Tab"}
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>

            <div className="text-xs" dir="ltr">
              {showUrlEdit ? (
                <div className="flex gap-2">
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

          <div className="lg:col-span-7 ml-card p-6 space-y-5 ml-pop-in">
            <h2 className="text-xl font-black flex items-center gap-2">
              <Users className="w-5 h-5 text-pink-400" />
              {isAr
                ? `المتحدون المتصلون (${room.players.length} / 10)`
                : `Joined Players (${room.players.length} / 10)`}
            </h2>

            {room.players.length === 0 ? (
              <div className="py-12 text-center space-y-2">
                <Sparkles className="w-12 h-12 mx-auto text-pink-400 ml-spark-pulse" />
                <p className="font-black text-lg">
                  {isAr
                    ? "امسحوا الـ QR بجوالاتكم واستعدوا للخداع والضحك!"
                    : "Scan the QR on your phones and prepare to bluff!"}
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {room.players.map((p) => (
                  <div
                    key={p.id}
                    className="ml-card-elevated p-3 flex items-center gap-2.5 border-2 ml-pop-in"
                    style={{ borderColor: p.color }}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={resolveMediaUrl(p.avatarUrl)}
                      alt={p.displayName}
                      className="w-11 h-11 rounded-xl object-cover shrink-0"
                    />
                    <span className="font-black text-sm truncate">
                      {p.displayName}
                    </span>
                  </div>
                ))}
              </div>
            )}

            <button
              type="button"
              disabled={room.players.length === 0}
              onClick={() =>
                socketRef.current?.emit("bf:start_round", { roomCode })
              }
              className="ml-btn-primary w-full py-4 text-lg inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-40"
            >
              <Play className="w-5 h-5" />
              {isAr ? "🎭 ابدأ الجولة الأولى!" : "🎭 Start Round 1!"}
            </button>
          </div>
        </div>
      )}

      {/* ==================== PHASE 2: WRITING LIES ==================== */}
      {room.phase === "WRITING_LIES" && room.prompt && (
        <div className="flex-1 max-w-5xl w-full mx-auto flex flex-col justify-center gap-7 text-center ml-pop-in">
          <div className="flex items-center justify-between gap-4">
            <span className="px-4 py-1.5 rounded-full text-sm font-black bg-pink-500/20 text-pink-300 border border-pink-500/40">
              🎭 {room.prompt.category}
            </span>
            <div className="flex items-center gap-2">
              <span
                className="font-mono text-4xl sm:text-5xl font-black px-5 py-1.5 rounded-2xl border-2"
                style={{
                  backgroundColor: "var(--ml-surface)",
                  borderColor:
                    secondsLeft <= 10 ? "var(--ml-danger)" : "#EC4899",
                  color: secondsLeft <= 10 ? "var(--ml-danger)" : "#F472B6",
                }}
              >
                {secondsLeft}s
              </span>
              <button
                type="button"
                onClick={() =>
                  socketRef.current?.emit("bf:force_advance", { roomCode })
                }
                className="ml-btn-secondary px-3 py-2 text-xs cursor-pointer"
              >
                {isAr ? "تخطي ←" : "Skip →"}
              </button>
            </div>
          </div>

          <div className="ml-card p-8 sm:p-12 border-2" style={{ borderColor: "#EC4899" }}>
            <h2 className="text-2xl sm:text-4xl lg:text-5xl font-black leading-relaxed">
              {renderPromptWithBlank(room.prompt.text)}
            </h2>
            <p className="text-sm sm:text-base mt-6 font-bold" style={{ color: "var(--ml-text-muted)" }}>
              {isAr
                ? "✍️ اكتبوا كذبة مقنعة على جوالاتكم الآن لخداع أصدقائكم!"
                : "✍️ Type a convincing fake lie on your phones to trap everyone!"}
            </p>
          </div>

          {/* Live Player Submission Badges */}
          <div className="flex flex-wrap justify-center gap-3">
            {room.players.map((p) => (
              <div
                key={p.id}
                className="ml-card px-4 py-2.5 flex items-center gap-2.5 border-2 transition"
                style={{
                  borderColor: p.hasSubmittedLie
                    ? "var(--ml-success)"
                    : "var(--ml-border)",
                }}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={resolveMediaUrl(p.avatarUrl)}
                  alt={p.displayName}
                  className="w-9 h-9 rounded-xl object-cover"
                />
                <span className="font-black text-sm">{p.displayName}</span>
                {p.hasSubmittedLie ? (
                  <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                ) : (
                  <span className="text-xs opacity-60">✍️...</span>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ==================== PHASE 3: VOTING ==================== */}
      {room.phase === "VOTING" && room.prompt && (
        <div className="flex-1 max-w-6xl w-full mx-auto flex flex-col justify-center gap-6 text-center ml-pop-in">
          <div className="flex items-center justify-between gap-4">
            <span className="px-4 py-1.5 rounded-full text-sm font-black bg-amber-500/20 text-amber-300 border border-amber-500/40">
              🔍 {isAr ? "أي إجابة هي الحقيقة؟ صوّتوا من جوالاتكم!" : "Spot the REAL Truth! Vote on your phones!"}
            </span>
            <div className="flex items-center gap-2">
              <span className="font-mono text-4xl font-black px-5 py-1.5 rounded-2xl border-2 border-amber-400 text-amber-400 bg-[var(--ml-surface)]">
                {secondsLeft}s
              </span>
              <button
                type="button"
                onClick={() =>
                  socketRef.current?.emit("bf:force_advance", { roomCode })
                }
                className="ml-btn-secondary px-3 py-2 text-xs cursor-pointer"
              >
                {isAr ? "اكشف الآن" : "Reveal"}
              </button>
            </div>
          </div>

          <h2 className="text-2xl sm:text-3xl font-black leading-relaxed max-w-4xl mx-auto">
            {renderPromptWithBlank(room.prompt.text)}
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {room.votingOptions.map((opt, idx) => (
              <div
                key={opt.id}
                className="ml-card p-6 border-2 flex items-center justify-center text-center min-h-[100px] shadow-lg ml-pop-in"
                style={{ borderColor: "var(--ml-border)" }}
              >
                <span className="text-xl sm:text-2xl font-black">
                  <span className="text-xs opacity-50 me-2">#{idx + 1}</span>
                  {opt.text}
                </span>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap justify-center gap-2.5">
            {room.players.map((p) => (
              <span
                key={p.id}
                className="px-3.5 py-1.5 rounded-full text-xs font-black border inline-flex items-center gap-1.5"
                style={{
                  borderColor: p.hasVoted ? "var(--ml-success)" : "var(--ml-border)",
                  color: p.hasVoted ? "var(--ml-success)" : "var(--ml-text-muted)",
                }}
              >
                {p.displayName} {p.hasVoted ? "✓" : "🤔"}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* ==================== PHASE 4: DRAMATIC TRAP REVEAL ==================== */}
      {room.phase === "REVEAL" && room.prompt && room.revealSummary && (
        <div className="flex-1 max-w-6xl w-full mx-auto flex flex-col justify-center gap-5 ml-pop-in">
          <div className="text-center space-y-2">
            <h2 className="text-2xl sm:text-3xl font-black leading-relaxed">
              {renderPromptWithBlank(room.prompt.text, room.prompt.truth)}
            </h2>
            {room.prompt.funFact && (
              <p
                className="text-sm max-w-3xl mx-auto p-3 rounded-2xl border"
                style={{
                  backgroundColor: "var(--ml-surface)",
                  borderColor: "var(--ml-success)",
                  color: "var(--ml-text-muted)",
                }}
              >
                💡 {room.prompt.funFact}
              </p>
            )}
          </div>

          {/* All Revealed Cards: Traps + Truth */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {room.revealSummary.options.map((opt) => (
              <div
                key={opt.id}
                className="ml-card p-5 border-2 space-y-3 flex flex-col justify-between"
                style={{
                  borderColor: opt.isTruth
                    ? "var(--ml-success)"
                    : opt.voterNames.length > 0
                      ? "#EC4899"
                      : "var(--ml-border)",
                  backgroundColor: opt.isTruth
                    ? "color-mix(in srgb, var(--ml-success) 16%, var(--ml-surface))"
                    : "var(--ml-surface)",
                }}
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-xs font-black">
                    {opt.isTruth ? (
                      <span className="px-2.5 py-0.5 rounded-full bg-emerald-500 text-white">
                        ✅ {isAr ? "الحقيقة!" : "THE TRUTH!"} (+
                        {room.revealSummary?.truthPoints})
                      </span>
                    ) : (
                      <span className="px-2.5 py-0.5 rounded-full bg-pink-500/20 text-pink-300">
                        🎭{" "}
                        {opt.authorNames.length > 0
                          ? `${isAr ? "كذبة:" : "Bluff by"} ${opt.authorNames.join(" & ")}`
                          : isAr
                            ? "فخ المنصة!"
                            : "House Decoy!"}
                      </span>
                    )}
                    {!opt.isTruth && opt.voterNames.length > 0 && opt.authorNames.length > 0 && (
                      <span className="text-amber-400">
                        +{opt.voterNames.length * (room.revealSummary?.foolPointsPerVictim || 250)}
                      </span>
                    )}
                  </div>
                  <div className="text-xl font-black">{opt.text}</div>
                </div>

                <div className="pt-2 border-t text-xs" style={{ borderColor: "var(--ml-border)" }}>
                  {opt.voterNames.length === 0 ? (
                    <span className="opacity-55">
                      {opt.isTruth
                        ? isAr
                          ? "لم يكشفها أحد! 😱"
                          : "Nobody spotted it! 😱"
                        : isAr
                          ? "لم يقع أحد في الفخ"
                          : "No victims"}
                    </span>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      <span className="font-bold opacity-75">
                        {opt.isTruth
                          ? isAr
                            ? "كشفوها:"
                            : "Spotted by:"
                          : isAr
                            ? "وقعوا بالفخ 😂:"
                            : "Fooled 😂:"}
                      </span>
                      {opt.voterNames.map((n) => (
                        <span
                          key={n}
                          className="px-2 py-0.5 rounded-full font-black"
                          style={{
                            backgroundColor: opt.isTruth
                              ? "rgba(16,185,129,0.22)"
                              : "rgba(236,72,153,0.22)",
                          }}
                        >
                          {n}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>

          {/* Mini Leaderboard + Next Round */}
          <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
            <div className="flex flex-wrap gap-2">
              {room.players.slice(0, 5).map((p, i) => (
                <div
                  key={p.id}
                  className="ml-card px-3.5 py-2 flex items-center gap-2 text-xs font-black"
                >
                  <span>#{i + 1}</span>
                  <span>{p.displayName}</span>
                  <span style={{ color: "var(--ml-accent)" }}>{p.totalScore}</span>
                  {p.lastRoundDelta > 0 && (
                    <span style={{ color: "var(--ml-success)" }}>
                      (+{p.lastRoundDelta})
                    </span>
                  )}
                </div>
              ))}
            </div>

            <button
              type="button"
              onClick={() =>
                socketRef.current?.emit("bf:start_round", { roomCode })
              }
              className="ml-btn-primary px-7 py-3 text-base cursor-pointer"
            >
              {room.currentRound >= room.settings.totalRounds
                ? isAr
                  ? "🏆 عرض منصة التتويج!"
                  : "🏆 Show Final Podium!"
                : isAr
                  ? `الجولة التالية (${room.currentRound + 1}) ←`
                  : `Next Round (${room.currentRound + 1}) →`}
            </button>
          </div>
        </div>
      )}

      {/* ==================== PHASE 5: GAME OVER PODIUM ==================== */}
      {room.phase === "GAME_OVER" && (
        <div className="flex-1 max-w-5xl w-full mx-auto flex flex-col items-center justify-center text-center gap-7 ml-pop-in">
          <Trophy className="w-20 h-20 text-yellow-400" />
          <div className="space-y-1">
            <span className="text-sm font-black uppercase tracking-widest text-pink-400">
              {isAr ? "بطل الفخ والخداع!" : "Ultimate Bluff Loop Champion!"}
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
                  borderColor: idx === 0 ? "#FACC15" : "var(--ml-border)",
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
                <div className="text-4xl font-black" style={{ color: "var(--ml-accent)" }}>
                  {p.totalScore}
                </div>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap justify-center gap-3 text-xs font-black">
            {masterBluffer && masterBluffer.totalFooledCount > 0 && (
              <span className="ml-card px-4 py-2 inline-flex items-center gap-2">
                <Crown className="w-4 h-4 text-pink-400" />
                {isAr
                  ? `🎭 أخطر مخادع: ${masterBluffer.displayName} (خدع ${masterBluffer.totalFooledCount} أشخاص!)`
                  : `🎭 Master Bluffer: ${masterBluffer.displayName} (fooled ${masterBluffer.totalFooledCount}!)`}
              </span>
            )}
            {truthDetective && truthDetective.totalTruthsFound > 0 && (
              <span className="ml-card px-4 py-2 inline-flex items-center gap-2">
                <Search className="w-4 h-4 text-emerald-400" />
                {isAr
                  ? `🔍 كاشف الحقائق: ${truthDetective.displayName} (${truthDetective.totalTruthsFound} حقائق)`
                  : `🔍 Truth Detective: ${truthDetective.displayName} (${truthDetective.totalTruthsFound})`}
              </span>
            )}
          </div>

          <div className="flex gap-3">
            <button
              type="button"
              onClick={() =>
                socketRef.current?.emit("bf:play_again", { roomCode })
              }
              className="ml-btn-primary px-8 py-3.5 text-base inline-flex items-center gap-2 cursor-pointer"
            >
              <RotateCcw className="w-5 h-5" />
              {isAr ? "مباراة جديدة بنفس الجوالات!" : "Play Again!"}
            </button>
            <Link href="/arcade" className="ml-btn-secondary px-6 py-3.5 text-base">
              {isAr ? "صالة الألعاب" : "Party Hub"}
            </Link>
          </div>
        </div>
      )}

      {/* REOPEN QR OVERLAY */}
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
          <div className="ml-card p-6 border-4 flex flex-col items-center gap-4" style={{ borderColor: "#EC4899" }}>
            <div className="p-5 rounded-3xl bg-white">
              <QRCodeSVG
                value={joinUrl}
                size={310}
                level="M"
                fgColor="#0E111D"
                bgColor="#FFFFFF"
              />
            </div>
            <div className="text-4xl font-black font-mono tracking-[0.22em]" style={{ color: "var(--ml-accent)" }}>
              {roomCode}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
