"use client";

import { use, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { io, type Socket } from "socket.io-client";
import { QRCodeSVG } from "qrcode.react";
import {
  Bell,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Flame,
  Home,
  Lightbulb,
  Maximize2,
  Minimize2,
  QrCode,
  ShieldCheck,
  Smartphone,
  Trophy,
  Wifi,
  X,
  Zap,
} from "lucide-react";
import {
  getCurrentTurnTeam,
  getRankings,
  type GameBoardState,
} from "@mindloop/game-engine";
import { useApp } from "@/providers/AppProvider";
import { MindLoopLogo } from "@/components/MindLoopLogo";
import { MediaDisplay } from "@/components/game/MediaDisplay";
import { apiFetch, getWsUrl, resolveMediaUrl } from "@/lib/api";

interface TvRoomPayload {
  gameId: string;
  roomCode: string;
  name: string;
  mode: string;
  gradingMode: "HOST_MODERATED" | "AUTO_JUDGED";
  tvMatchStarted: boolean;
  connectedTeamIds: string[];
  boardState: GameBoardState;
  buzz: { teamId: string; displayName: string } | null;
  submissions: Array<{
    teamId: string;
    displayName: string;
    isCorrect?: boolean;
    submittedText?: string;
  }>;
  timer: {
    secondsLeft: number;
    running: boolean;
    updatedAt: number;
  };
}

export default function BigScreenTvDisplayPage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = use(params);
  const roomCode = code.trim().toUpperCase();
  const { locale } = useApp();
  const isAr = locale === "ar";

  const socketRef = useRef<Socket | null>(null);
  const prevConnectedRef = useRef<string[]>([]);

  const [room, setRoom] = useState<TvRoomPayload | null>(null);
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [qrBaseUrl, setQrBaseUrl] = useState("");
  const [showUrlEdit, setShowUrlEdit] = useState(false);
  const [displaySec, setDisplaySec] = useState(0);

  // Sequential single-team QR index (shows ONLY one giant QR at a time!)
  const [qrTeamIndex, setQrTeamIndex] = useState(0);
  // In-game Reconnect QR overlay (can be opened at ANY time from TV screen!)
  const [reconnectOverlayOpen, setReconnectOverlayOpen] = useState(false);
  // Native Fullscreen state
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Detect phone-reachable LAN IP so QR codes work immediately on home Wi-Fi!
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

  // Track native Fullscreen API changes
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
    } catch {
      // Browser may block fullscreen outside gesture; fail gracefully
    }
  };

  useEffect(() => {
    const sock = io(getWsUrl(), { withCredentials: true });
    socketRef.current = sock;

    sock.on("connect", () => {
      setConnected(true);
      sock.emit(
        "room:join_tv",
        { roomCode },
        (res: { ok: boolean; error?: string }) => {
          if (!res.ok) setError(res.error || "TV room not found");
        }
      );
    });
    sock.on("disconnect", () => setConnected(false));
    sock.on("room:state", (payload: TvRoomPayload) => {
      setRoom(payload);
    });

    return () => {
      sock.disconnect();
      socketRef.current = null;
    };
  }, [roomCode]);

  // Auto-advance sequential QR lobby to the next unpaired team once the displayed team connects!
  useEffect(() => {
    if (!room || room.tvMatchStarted) {
      prevConnectedRef.current = room?.connectedTeamIds ?? [];
      return;
    }

    const teams = room.boardState.teams;
    const activeTeam = teams[qrTeamIndex];
    const prev = prevConnectedRef.current;
    const curr = room.connectedTeamIds;
    prevConnectedRef.current = curr;

    if (
      activeTeam &&
      !prev.includes(activeTeam.id) &&
      curr.includes(activeTeam.id)
    ) {
      const nextUnpairedIdx = teams.findIndex(
        (t, idx) => idx !== qrTeamIndex && !curr.includes(t.id)
      );
      if (nextUnpairedIdx !== -1) {
        const timer = window.setTimeout(() => {
          setQrTeamIndex(nextUnpairedIdx);
        }, 1200);
        return () => window.clearTimeout(timer);
      }
    }
  }, [room, qrTeamIndex]);

  useEffect(() => {
    if (!room) return;
    const calc = () => {
      if (!room.timer.running) return room.timer.secondsLeft;
      const elapsed = Math.floor((Date.now() - room.timer.updatedAt) / 1000);
      return Math.max(0, room.timer.secondsLeft - elapsed);
    };
    setDisplaySec(calc());
    if (!room.timer.running) return;
    const h = window.setInterval(() => setDisplaySec(calc()), 500);
    return () => window.clearInterval(h);
  }, [room]);

  if (error) {
    return (
      <div className="ml-arena-bg min-h-screen flex items-center justify-center p-6">
        <div className="ml-card p-8 text-center space-y-4">
          <p className="font-black text-lg" style={{ color: "var(--ml-danger)" }}>
            {error}
          </p>
          <Link href="/play" className="ml-btn-primary inline-block px-6 py-2.5 text-sm">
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
          {isAr ? "جاري تشغيل شاشة العرض..." : "Booting Big-Screen TV Display..."}
        </p>
      </div>
    );
  }

  const board = room.boardState;
  const teams = board.teams;
  const safeQrIdx = Math.min(qrTeamIndex, Math.max(0, teams.length - 1));
  const focusedQrTeam = teams[safeQrIdx];
  const focusedControllerUrl = focusedQrTeam
    ? `${qrBaseUrl}/controller/${roomCode}/${focusedQrTeam.id}`
    : "";
  const focusedIsPaired = focusedQrTeam
    ? room.connectedTeamIds.includes(focusedQrTeam.id)
    : false;
  const allConnected = teams.every((t) => room.connectedTeamIds.includes(t.id));

  const currentTeam = getCurrentTurnTeam(board);
  const aq = board.activeQuestion;
  const rankings = getRankings(board);
  const choiceLetters = isAr ? ["أ", "ب", "ج", "د"] : ["A", "B", "C", "D"];

  const stepQrTeam = (delta: number) => {
    setQrTeamIndex((prev) => (prev + delta + teams.length) % teams.length);
  };

  const openReconnectForTeam = (idx?: number) => {
    if (typeof idx === "number") {
      setQrTeamIndex(idx);
    } else {
      // Prefer first disconnected team when opening Reconnect QR overlay
      const firstDisconnected = teams.findIndex(
        (t) => !room.connectedTeamIds.includes(t.id)
      );
      setQrTeamIndex(firstDisconnected !== -1 ? firstDisconnected : 0);
    }
    setReconnectOverlayOpen(true);
  };

  // Reusable Full-Screen Single-Team Large QR Card (used in Lobby AND Reconnect Overlay)
  const renderSingleQrStage = (mode: "lobby" | "reconnect") => {
    if (!focusedQrTeam) return null;

    return (
      <div className="w-full max-w-5xl mx-auto flex flex-col items-center gap-6">
        {/* Step Indicator + Team Name */}
        <div className="text-center space-y-2">
          <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full text-xs sm:text-sm font-black border" style={{ backgroundColor: "var(--ml-surface)", borderColor: focusedQrTeam.color, color: focusedQrTeam.color }}>
            <QrCode className="w-4 h-4" />
            {mode === "lobby"
              ? isAr
                ? `الفريق ${safeQrIdx + 1} من ${teams.length} — امسح الـ QR بجوال هذا الفريق فقط`
                : `Team ${safeQrIdx + 1} of ${teams.length} — Scan with THIS team's phone only`
              : isAr
                ? `إعادة ربط جوال الفريق (${safeQrIdx + 1} / ${teams.length})`
                : `Reconnect Team Phone (${safeQrIdx + 1} / ${teams.length})`}
          </div>

          <h1
            className="text-4xl sm:text-6xl font-black tracking-tight"
            style={{ color: focusedQrTeam.color }}
          >
            {focusedQrTeam.name}
          </h1>
        </div>

        {/* Main Stage: Prev Button — GIANT QR — Next Button */}
        <div className="w-full flex items-center justify-center gap-4 sm:gap-8">
          <button
            type="button"
            onClick={() => stepQrTeam(-1)}
            className="ml-card p-3 sm:p-4 rounded-2xl border-2 hover:scale-105 transition cursor-pointer shrink-0"
            style={{ borderColor: "var(--ml-border)" }}
            title={isAr ? "الفريق السابق" : "Previous Team"}
          >
            {isAr ? (
              <ChevronRight className="w-7 h-7 sm:w-9 sm:h-9" />
            ) : (
              <ChevronLeft className="w-7 h-7 sm:w-9 sm:h-9" />
            )}
          </button>

          {/* GIANT HIGH-CONTRAST QR CARD */}
          <div
            className="ml-card p-6 sm:p-8 flex flex-col items-center gap-5 border-4 transition-all ml-pop-in"
            style={{
              borderColor: focusedIsPaired
                ? "var(--ml-success)"
                : focusedQrTeam.color,
              boxShadow: focusedIsPaired
                ? "0 28px 64px -18px rgba(16,185,129,0.55)"
                : `0 28px 64px -18px ${focusedQrTeam.color}77`,
            }}
          >
            <div className="p-5 sm:p-6 rounded-3xl bg-white shadow-2xl">
              <QRCodeSVG
                value={focusedControllerUrl}
                size={320}
                level="M"
                fgColor="#0E111D"
                bgColor="#FFFFFF"
                className="w-[240px] h-[240px] sm:w-[320px] sm:h-[320px] lg:w-[360px] lg:h-[360px]"
              />
            </div>

            {/* Live Connection Status */}
            <div
              className="w-full py-3 px-6 rounded-2xl text-sm sm:text-base font-black flex items-center justify-center gap-2.5"
              style={{
                backgroundColor: focusedIsPaired
                  ? "color-mix(in srgb, var(--ml-success) 20%, transparent)"
                  : "var(--ml-bg-elevated)",
                color: focusedIsPaired ? "var(--ml-success)" : "var(--ml-accent)",
              }}
            >
              {focusedIsPaired ? (
                <>
                  <CheckCircle2 className="w-5 h-5" />
                  {isAr
                    ? `✓ تم ربط جوال «${focusedQrTeam.name}» بنجاح!`
                    : `✓ ${focusedQrTeam.name}'s phone is paired!`}
                </>
              ) : (
                <>
                  <Smartphone className="w-5 h-5 ml-spark-pulse" />
                  {isAr
                    ? `وجّه كاميرا جوال «${focusedQrTeam.name}» هنا...`
                    : `Point ${focusedQrTeam.name}'s camera here...`}
                </>
              )}
            </div>

            {/* Direct test link on same machine */}
            <a
              href={`/controller/${roomCode}/${focusedQrTeam.id}`}
              target="_blank"
              rel="noreferrer"
              className="text-xs font-bold inline-flex items-center gap-1.5 underline opacity-75 hover:opacity-100"
              style={{ color: "var(--ml-text-muted)" }}
            >
              {isAr
                ? `فتح جوال «${focusedQrTeam.name}» بنافذة تجريبية`
                : `Open ${focusedQrTeam.name} Test Controller Tab`}
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>

          <button
            type="button"
            onClick={() => stepQrTeam(1)}
            className="ml-card p-3 sm:p-4 rounded-2xl border-2 hover:scale-105 transition cursor-pointer shrink-0"
            style={{ borderColor: "var(--ml-border)" }}
            title={isAr ? "الفريق التالي" : "Next Team"}
          >
            {isAr ? (
              <ChevronLeft className="w-7 h-7 sm:w-9 sm:h-9" />
            ) : (
              <ChevronRight className="w-7 h-7 sm:w-9 sm:h-9" />
            )}
          </button>
        </div>

        {/* Clickable Team Stepper Pills (Switch to any team's QR immediately!) */}
        <div className="flex flex-wrap items-center justify-center gap-3">
          {teams.map((tm, idx) => {
            const paired = room.connectedTeamIds.includes(tm.id);
            const active = idx === safeQrIdx;
            return (
              <button
                key={tm.id}
                type="button"
                onClick={() => setQrTeamIndex(idx)}
                className="px-4 py-2.5 rounded-2xl text-xs sm:text-sm font-black border-2 inline-flex items-center gap-2 transition cursor-pointer"
                style={{
                  backgroundColor: active
                    ? `${tm.color}28`
                    : "var(--ml-surface)",
                  borderColor: active
                    ? tm.color
                    : paired
                      ? "var(--ml-success)"
                      : "var(--ml-border)",
                  transform: active ? "scale(1.06)" : "scale(1)",
                }}
              >
                <span
                  className="w-3 h-3 rounded-full"
                  style={{ backgroundColor: tm.color }}
                />
                <span>
                  {idx + 1}. {tm.name}
                </span>
                {paired ? (
                  <CheckCircle2
                    className="w-4 h-4"
                    style={{ color: "var(--ml-success)" }}
                  />
                ) : (
                  <span
                    className="text-[10px] px-1.5 py-0.5 rounded-full"
                    style={{
                      backgroundColor: "var(--ml-bg-elevated)",
                      color: "var(--ml-text-muted)",
                    }}
                  >
                    {isAr ? "بانتظار" : "Wait"}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* All Teams Ready Banner in Lobby */}
        {mode === "lobby" && allConnected && (
          <div
            className="px-6 py-3.5 rounded-2xl border-2 text-sm sm:text-base font-black text-center ml-pop-in"
            style={{
              borderColor: "var(--ml-success)",
              backgroundColor:
                "color-mix(in srgb, var(--ml-success) 16%, transparent)",
              color: "var(--ml-success)",
            }}
          >
            {isAr
              ? "🎉 جميع الفرق متصلة! اضغطوا «ابدأ المباراة» من أي جوال الآن!"
              : "🎉 All teams connected! Tap «Start Match» on any paired phone now!"}
          </div>
        )}
      </div>
    );
  };

  // ================= PHASE A: FULL-SCREEN SEQUENTIAL QR LOBBY =================
  if (!room.tvMatchStarted) {
    return (
      <div className="ml-arena-bg min-h-screen flex flex-col justify-between p-4 sm:p-6">
        {/* Top Minimal TV Chrome */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <MindLoopLogo size="sm" animated />
            <div>
              <div className="font-black text-base sm:text-lg leading-tight">
                {room.name}
              </div>
              <div
                className="text-xs font-bold flex items-center gap-1.5"
                style={{ color: "var(--ml-text-muted)" }}
              >
                <Wifi
                  className="w-3.5 h-3.5"
                  style={{
                    color: connected ? "var(--ml-success)" : "var(--ml-danger)",
                  }}
                />
                {isAr
                  ? `المتصلون: ${room.connectedTeamIds.length} / ${teams.length}`
                  : `Paired: ${room.connectedTeamIds.length} / ${teams.length}`}
                {" • "}
                <span className="font-mono" style={{ color: "var(--ml-accent)" }}>
                  {roomCode}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void toggleFullscreen()}
              className="ml-btn-primary px-4 py-2 text-xs sm:text-sm inline-flex items-center gap-2 cursor-pointer"
            >
              {isFullscreen ? (
                <>
                  <Minimize2 className="w-4 h-4" />
                  {isAr ? "تصغير الشاشة" : "Exit Fullscreen"}
                </>
              ) : (
                <>
                  <Maximize2 className="w-4 h-4" />
                  {isAr ? "ملء الشاشة" : "Full Screen"}
                </>
              )}
            </button>
            <Link
              href="/my-games"
              className="ml-btn-secondary p-2"
              title={isAr ? "ألعابي" : "My Games"}
            >
              <Home className="w-4 h-4" />
            </Link>
          </div>
        </div>

        {/* Center Giant Single-Team QR Stage */}
        <div className="flex-1 flex items-center justify-center py-4">
          {renderSingleQrStage("lobby")}
        </div>

        {/* Subtle Bottom Wi-Fi URL Config Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs pt-2 opacity-80">
          <span style={{ color: "var(--ml-text-muted)" }}>
            {isAr
              ? "بعد ربط الفرق لن يحتاج أحد للمس الشاشة — ويمكنك إعادة عرض الـ QR بأي وقت أثناء اللعب."
              : "Once paired, nobody touches the screen — and you can reopen any team's QR mid-game anytime."}
          </span>
          <div className="flex items-center gap-2" dir="ltr">
            {showUrlEdit ? (
              <>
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
              </>
            ) : (
              <button
                type="button"
                onClick={() => setShowUrlEdit(true)}
                className="underline font-mono text-[11px] cursor-pointer"
                style={{ color: "var(--ml-text-muted)" }}
              >
                {qrBaseUrl}
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  // ================= PHASE B: PURE FULL-SCREEN BIG TV ARENA =================
  return (
    <div className="ml-arena-bg min-h-screen flex flex-col justify-between p-4 sm:p-6 gap-5">
      {/* Top Broadcast Bar with Anytime Reconnect QR + Fullscreen */}
      <div className="ml-card px-4 sm:px-5 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <MindLoopLogo size="sm" />
          <span className="font-black text-base hidden sm:inline">{room.name}</span>
        </div>

        {board.phase !== "GAME_OVER" && (
          <div
            className="px-5 py-2 rounded-full text-sm sm:text-base font-black text-white shadow-lg flex items-center gap-2"
            style={{ backgroundColor: currentTeam.color }}
          >
            <span>
              {isAr
                ? `📱 الدور الآن على جوال: ${currentTeam.name}`
                : `📱 Active Phone Turn: ${currentTeam.name}`}
            </span>
            {currentTeam.doublePointsActive && board.phase === "BOARD" && (
              <span className="px-2 py-0.5 rounded-full text-xs bg-black/30 inline-flex items-center gap-1">
                <Zap className="w-3.5 h-3.5" /> 2×
              </span>
            )}
            {currentTeam.pitTargetTeamId && board.phase === "BOARD" && (
              <span className="px-2 py-0.5 rounded-full text-xs bg-black/30 inline-flex items-center gap-1">
                <Flame className="w-3.5 h-3.5" /> {isAr ? "الحفرة" : "PIT"}
              </span>
            )}
          </div>
        )}

        <div className="flex items-center gap-2">
          {/* ANYTIME RECONNECT QR BUTTON */}
          <button
            type="button"
            onClick={() => openReconnectForTeam()}
            className="ml-btn-secondary px-3.5 py-2 text-xs font-black inline-flex items-center gap-1.5 cursor-pointer"
            style={{
              borderColor: !allConnected ? "var(--ml-accent)" : "var(--ml-border)",
              color: !allConnected ? "var(--ml-accent)" : "var(--ml-text)",
            }}
            title={
              isAr
                ? "إعادة عرض كود QR لأي فريق"
                : "Show Team QR Codes to reconnect a phone"
            }
          >
            <QrCode className="w-4 h-4" />
            <span>{isAr ? "عرض QR الفرق" : "Team QR"}</span>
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
            href="/my-games"
            className="ml-btn-secondary p-2"
            title={isAr ? "ألعابي" : "My Games"}
          >
            <Home className="w-4 h-4" />
          </Link>
        </div>
      </div>

      {/* MAIN ARENA CONTENT */}
      <div className="flex-1 flex flex-col justify-center max-w-7xl w-full mx-auto">
        {/* TV BOARD VIEW */}
        {board.phase === "BOARD" && (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5 ml-pop-in">
            {board.categories.map((cat) => {
              const leftTiles = cat.tiles.filter((t) => t.side === "LEFT");
              const rightTiles = cat.tiles.filter((t) => t.side === "RIGHT");
              const owner = teams.find((t) => t.id === cat.ownerTeamId);
              return (
                <div key={cat.subCategoryId} className="ml-card p-4">
                  <div className="flex items-stretch gap-3">
                    <div className="flex flex-col justify-between gap-2 w-16 shrink-0">
                      {leftTiles.map((tile) => (
                        <div
                          key={tile.tileId}
                          className="flex-1 min-h-[42px] rounded-xl flex items-center justify-center font-black text-base border"
                          style={{
                            backgroundColor: tile.answered
                              ? "color-mix(in srgb, var(--ml-success) 18%, transparent)"
                              : "var(--ml-bg-elevated)",
                            borderColor: tile.answered
                              ? "var(--ml-success)"
                              : "var(--ml-border)",
                            color: tile.answered
                              ? "var(--ml-success)"
                              : "var(--ml-primary)",
                            opacity: tile.answered ? 0.55 : 1,
                          }}
                        >
                          {tile.answered ? "✓" : tile.points}
                        </div>
                      ))}
                    </div>

                    <div
                      className="relative flex-1 rounded-2xl p-4 border-2 flex flex-col items-center justify-center text-center min-h-[225px] overflow-hidden"
                      style={{
                        borderColor: owner?.color || "var(--ml-border)",
                        background:
                          "linear-gradient(155deg, var(--ml-bg-elevated), var(--ml-surface))",
                      }}
                    >
                      {cat.imageUrl && (
                        <>
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={resolveMediaUrl(cat.imageUrl)}
                            alt={isAr ? cat.nameAr : cat.nameEn}
                            className="absolute inset-0 w-full h-full object-cover opacity-60"
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/45 to-black/30" />
                        </>
                      )}
                      {owner && (
                        <span
                          className="relative z-10 text-[11px] font-black px-2.5 py-0.5 rounded-full text-white mb-3 shadow"
                          style={{ backgroundColor: owner.color }}
                        >
                          {owner.name}
                        </span>
                      )}
                      <h2
                        className={`relative z-10 text-xl font-black ${
                          cat.imageUrl ? "text-white drop-shadow-md" : ""
                        }`}
                      >
                        {isAr ? cat.nameAr : cat.nameEn}
                      </h2>
                    </div>

                    {rightTiles.length > 0 && (
                      <div className="flex flex-col justify-between gap-2 w-16 shrink-0">
                        {rightTiles.map((tile) => (
                          <div
                            key={tile.tileId}
                            className="flex-1 min-h-[42px] rounded-xl flex items-center justify-center font-black text-base border"
                            style={{
                              backgroundColor: tile.answered
                                ? "color-mix(in srgb, var(--ml-success) 18%, transparent)"
                                : "var(--ml-bg-elevated)",
                              borderColor: tile.answered
                                ? "var(--ml-success)"
                                : "var(--ml-border)",
                              color: tile.answered
                                ? "var(--ml-success)"
                                : "var(--ml-primary)",
                              opacity: tile.answered ? 0.55 : 1,
                            }}
                          >
                            {tile.answered ? "✓" : tile.points}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* TV QUESTION OPEN VIEW */}
        {board.phase === "QUESTION_OPEN" && aq && (
          <div
            className="ml-card p-8 sm:p-12 space-y-8 border-2 text-center ml-pop-in"
            style={{ borderColor: "var(--ml-primary)" }}
          >
            <div className="flex flex-wrap items-center justify-between gap-4">
              <span
                className="px-4 py-1.5 rounded-full text-sm font-black"
                style={{
                  backgroundColor:
                    "color-mix(in srgb, var(--ml-primary) 18%, transparent)",
                  color: "var(--ml-primary)",
                }}
              >
                {isAr ? aq.categoryNameAr : aq.categoryNameEn} • {aq.points}{" "}
                {isAr ? "نقطة" : "PTS"}
              </span>

              <div className="flex items-center gap-2">
                {aq.doublePointsTeamId && (
                  <span
                    className="px-3.5 py-1.5 rounded-xl text-sm font-black text-white inline-flex items-center gap-1 shadow-lg"
                    style={{ backgroundColor: "var(--ml-primary)" }}
                  >
                    <Zap className="w-4 h-4" />{" "}
                    {isAr ? "دبل النقاط 2×!" : "DOUBLE POINTS 2×!"}
                  </span>
                )}
                {aq.pitActivatorTeamId && (
                  <span
                    className="px-3.5 py-1.5 rounded-xl text-sm font-black text-white inline-flex items-center gap-1"
                    style={{ backgroundColor: "var(--ml-danger)" }}
                  >
                    <Flame className="w-4 h-4" /> {isAr ? "الحفرة!" : "THE PIT!"}
                  </span>
                )}
                {board.settings.timerEnabled && (
                  <span
                    className="font-mono text-3xl sm:text-4xl font-black px-4 py-1 rounded-2xl border"
                    style={{
                      backgroundColor: "var(--ml-bg-elevated)",
                      borderColor:
                        displaySec <= 10 ? "var(--ml-danger)" : "var(--ml-border)",
                      color:
                        displaySec <= 10 ? "var(--ml-danger)" : "var(--ml-accent)",
                    }}
                  >
                    00:{String(displaySec).padStart(2, "0")}
                  </span>
                )}
              </div>
            </div>

            <h2 className="text-3xl sm:text-5xl font-black leading-snug max-w-4xl mx-auto">
              {aq.question.questionText}
            </h2>

            <MediaDisplay
              mediaType={aq.question.questionMediaType}
              mediaUrl={aq.question.questionMediaUrl}
              alt={aq.question.questionText}
            />

            {aq.hintRevealed && aq.question.hint && (
              <div
                className="max-w-2xl mx-auto p-4 rounded-2xl border-2 text-lg font-black inline-flex items-center gap-2"
                style={{
                  borderColor: "var(--ml-accent)",
                  color: "var(--ml-accent)",
                }}
              >
                <Lightbulb className="w-6 h-6" />
                {aq.question.hint}
              </div>
            )}

            {aq.choicesRevealed && aq.question.choices.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 max-w-3xl mx-auto">
                {aq.question.choices.map((ch, idx) => (
                  <div
                    key={idx}
                    className="ml-card-elevated p-5 flex items-center gap-3 text-start text-xl font-black"
                  >
                    <span
                      className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                      style={{
                        backgroundColor: "var(--ml-primary)",
                        color: "var(--ml-primary-fg)",
                      }}
                    >
                      {choiceLetters[idx]}
                    </span>
                    <span>{ch}</span>
                  </div>
                ))}
              </div>
            )}

            {/* Live Phone Buzz / Submission Status Strip */}
            <div className="flex flex-wrap justify-center gap-3 pt-4">
              {room.buzz && (
                <div
                  className="px-6 py-3 rounded-2xl text-xl font-black border-2 inline-flex items-center gap-2 ml-pop-in"
                  style={{
                    borderColor: "var(--ml-accent)",
                    color: "var(--ml-accent)",
                    backgroundColor: "var(--ml-bg-elevated)",
                  }}
                >
                  <Bell className="w-6 h-6" />
                  {teams.find((t) => t.id === room.buzz?.teamId)?.name}
                </div>
              )}
              {room.submissions.map((sub) => (
                <span
                  key={sub.teamId}
                  className="px-4 py-2 rounded-xl text-sm font-black inline-flex items-center gap-1.5"
                  style={{
                    backgroundColor:
                      "color-mix(in srgb, var(--ml-success) 18%, transparent)",
                    color: "var(--ml-success)",
                  }}
                >
                  <CheckCircle2 className="w-4 h-4" />
                  {teams.find((t) => t.id === sub.teamId)?.name}{" "}
                  {isAr ? "أرسل إجابته!" : "Answered!"}
                </span>
              ))}
            </div>
          </div>
        )}

        {/* TV ANSWER REVEAL VIEW */}
        {(board.phase === "ANSWER_REVEAL" || board.phase === "AWARD_SELECT") &&
          aq && (
            <div
              className="ml-card p-10 text-center space-y-6 border-2 ml-pop-in"
              style={{ borderColor: "var(--ml-success)" }}
            >
              <div
                className="text-sm font-black uppercase tracking-widest"
                style={{ color: "var(--ml-success)" }}
              >
                {isAr ? "الإجابة الصحيحة" : "Correct Answer"}
              </div>
              <h2 className="text-4xl sm:text-6xl font-black">
                {aq.question.answerText}
              </h2>
              {aq.question.answerExplanation && (
                <p
                  className="text-lg max-w-2xl mx-auto"
                  style={{ color: "var(--ml-text-muted)" }}
                >
                  {aq.question.answerExplanation}
                </p>
              )}
              {aq.question.sourceUrl && (
                <div className="flex justify-center">
                  <a
                    href={aq.question.sourceUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full text-xs font-bold border hover:opacity-90"
                    style={{
                      backgroundColor: "var(--ml-bg-elevated)",
                      borderColor: "var(--ml-border)",
                      color: "var(--ml-accent)",
                    }}
                  >
                    <span>
                      {isAr ? "المصدر الموثّق:" : "Verified Source:"}
                    </span>
                    <span dir="ltr" className="underline">
                      {(() => {
                        try {
                          return new URL(aq.question.sourceUrl).hostname.replace(
                            /^www\./,
                            ""
                          );
                        } catch {
                          return aq.question.sourceUrl;
                        }
                      })()}
                    </span>
                  </a>
                </div>
              )}
              <MediaDisplay
                mediaType={aq.question.answerMediaType}
                mediaUrl={aq.question.answerMediaUrl}
                alt={aq.question.answerText}
              />
              {room.submissions.length > 0 && (
                <div className="flex flex-wrap justify-center gap-3 pt-4">
                  {room.submissions.map((sub) => (
                    <div
                      key={sub.teamId}
                      className="px-5 py-2.5 rounded-2xl border-2 text-sm font-black"
                      style={{
                        borderColor: sub.isCorrect
                          ? "var(--ml-success)"
                          : "var(--ml-danger)",
                        color: sub.isCorrect
                          ? "var(--ml-success)"
                          : "var(--ml-danger)",
                      }}
                    >
                      {teams.find((t) => t.id === sub.teamId)?.name}:{" "}
                      {sub.isCorrect ? "✓" : "✕"} {sub.submittedText || ""}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

        {/* TV WINNER PODIUM */}
        {board.phase === "GAME_OVER" && (
          <div className="ml-card p-12 text-center space-y-8 ml-pop-in">
            <Trophy
              className="w-20 h-20 mx-auto"
              style={{ color: "var(--ml-accent)" }}
            />
            <h2 className="text-4xl sm:text-6xl font-black ml-text-gradient">
              {isAr
                ? `مبروك الفوز: ${rankings[0]?.name}!`
                : `Champion: ${rankings[0]?.name}!`}
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {rankings.map((r) => (
                <div
                  key={r.teamId}
                  className="ml-card-elevated p-5 text-center space-y-1 border-2"
                  style={{
                    borderColor:
                      r.rank === 1 ? "var(--ml-success)" : "var(--ml-border)",
                  }}
                >
                  <div className="text-xs font-black">#{r.rank}</div>
                  <div className="text-xl font-black">{r.name}</div>
                  <div
                    className="text-3xl font-black"
                    style={{ color: "var(--ml-accent)" }}
                  >
                    {r.score}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Bottom Live Team Scoreboard (with per-team Reconnect QR button + pre-armed badges) */}
      <div className="max-w-7xl w-full mx-auto grid grid-cols-2 lg:grid-cols-4 gap-4">
        {teams.map((tm, idx) => {
          const teamConnected = room.connectedTeamIds.includes(tm.id);
          return (
            <div
              key={tm.id}
              className="ml-card p-4 flex items-center justify-between gap-2 border-2"
              style={{
                borderColor:
                  tm.id === currentTeam.id ? tm.color : "var(--ml-border)",
              }}
            >
              <div className="space-y-1 min-w-0">
                <div className="font-black text-base flex items-center gap-2 truncate">
                  <span
                    className="w-3 h-3 rounded-full shrink-0"
                    style={{ backgroundColor: tm.color }}
                  />
                  <span className="truncate">{tm.name}</span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => openReconnectForTeam(idx)}
                    className="text-[10px] font-bold px-2 py-0.5 rounded-full inline-flex items-center gap-1 border cursor-pointer hover:opacity-90"
                    style={{
                      borderColor: teamConnected
                        ? "var(--ml-success)"
                        : "var(--ml-danger)",
                      color: teamConnected
                        ? "var(--ml-success)"
                        : "var(--ml-danger)",
                      backgroundColor: "var(--ml-bg-elevated)",
                    }}
                    title={isAr ? "عرض QR هذا الفريق" : "Show this team's QR"}
                  >
                    <QrCode className="w-3 h-3" />
                    {teamConnected
                      ? isAr
                        ? "متصل"
                        : "Online"
                      : isAr
                        ? "أعد الربط QR"
                        : "Reconnect QR"}
                  </button>

                  {tm.doublePointsActive && (
                    <span
                      className="text-[10px] font-black inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full"
                      style={{
                        backgroundColor:
                          "color-mix(in srgb, var(--ml-primary) 20%, transparent)",
                        color: "var(--ml-primary)",
                      }}
                    >
                      <Zap className="w-3 h-3" /> 2×
                    </span>
                  )}

                  {tm.pitTargetTeamId && (
                    <span
                      className="text-[10px] font-black inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full"
                      style={{
                        backgroundColor:
                          "color-mix(in srgb, var(--ml-danger) 20%, transparent)",
                        color: "var(--ml-danger)",
                      }}
                    >
                      <Flame className="w-3 h-3" /> {isAr ? "حفرة" : "Pit"}
                    </span>
                  )}

                  {tm.shieldActive && (
                    <span
                      className="text-[10px] font-bold inline-flex items-center gap-1"
                      style={{ color: "var(--ml-success)" }}
                    >
                      <ShieldCheck className="w-3.5 h-3.5" />
                      {isAr ? "درع" : "Shield"}
                    </span>
                  )}
                </div>
              </div>

              <div
                className="text-3xl font-black shrink-0"
                style={{
                  color: tm.score < 0 ? "var(--ml-danger)" : "var(--ml-accent)",
                }}
              >
                {tm.score}
              </div>
            </div>
          );
        })}
      </div>

      {/* FULL-SCREEN IN-GAME RECONNECT QR OVERLAY */}
      {reconnectOverlayOpen && (
        <div
          className="fixed inset-0 z-50 ml-arena-bg/98 backdrop-blur-xl flex flex-col justify-between p-4 sm:p-8 overflow-y-auto"
          style={{
            backgroundColor: "color-mix(in srgb, var(--ml-bg) 96%, transparent)",
          }}
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 font-black text-base sm:text-lg">
              <QrCode className="w-5 h-5" style={{ color: "var(--ml-primary)" }} />
              {isAr
                ? "إعادة ربط جوالات الفرق (المباراة مستمرة)"
                : "Reconnect Team Phones (Match Preserved)"}
            </div>
            <button
              type="button"
              onClick={() => setReconnectOverlayOpen(false)}
              className="ml-btn-primary px-5 py-2.5 text-sm inline-flex items-center gap-2 cursor-pointer"
            >
              <X className="w-4 h-4" />
              {isAr ? "العودة للمباراة" : "Back to Match"}
            </button>
          </div>

          <div className="flex-1 flex items-center justify-center py-6">
            {renderSingleQrStage("reconnect")}
          </div>

          <div className="text-center text-xs" style={{ color: "var(--ml-text-muted)" }}>
            {isAr
              ? "اختر الفريق المطلوب أعلاه ليمسح الـ QR بجواله ويرجع لنفس النقطة فوراً بدون فقدان أي نقاط."
              : "Pick the team above so their phone can scan and jump straight back into the live match."}
          </div>
        </div>
      )}
    </div>
  );
}
