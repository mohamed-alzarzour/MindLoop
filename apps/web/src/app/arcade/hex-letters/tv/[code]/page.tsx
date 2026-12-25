"use client";

import { use, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { io, type Socket } from "socket.io-client";
import { QRCodeSVG } from "qrcode.react";
import {
  Bell,
  ExternalLink,
  Eye,
  Home,
  Lightbulb,
  Maximize2,
  Minimize2,
  Play,
  QrCode,
  RefreshCw,
  RotateCcw,
  Trophy,
  Wifi,
  X,
} from "lucide-react";
import type {
  CreateHexLettersRoomInput,
  HexCell,
  HexTeamId,
} from "@mindloop/shared";
import { useApp } from "@/providers/AppProvider";
import { MindLoopLogo } from "@/components/MindLoopLogo";
import { HexGridBoard } from "@/components/arcade/HexGridBoard";
import { apiFetch, getWsUrl, resolveMediaUrl } from "@/lib/api";

interface HexPlayerDTO {
  id: string;
  displayName: string;
  avatarUrl: string;
  team: HexTeamId;
  isController: boolean;
  isConnected: boolean;
  cellsWon: number;
}

interface HexRoomState {
  roomCode: string;
  settings: CreateHexLettersRoomInput;
  phase: "LOBBY" | "BOARD" | "QUESTION_OPEN" | "ANSWER_REVEAL" | "GAME_OVER";
  cells: HexCell[];
  redCells: number;
  greenCells: number;
  currentTurnTeam: HexTeamId;
  players: HexPlayerDTO[];
  activeQuestion: {
    cellIndex: number;
    letter: string;
    questionText: string;
    hint: string | null;
    hintAvailable: boolean;
    answerText: string;
    buzz: {
      playerId: string;
      displayName: string;
      avatarUrl: string;
      team: HexTeamId;
    } | null;
    failedTeams: HexTeamId[];
    lastAttemptFeedback: string | null;
  } | null;
  winnerTeam: HexTeamId | null;
  winningPath: number[];
  timerEndsAt: number | null;
  serverNow: number;
}

export default function HexLettersTvPage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = use(params);
  const roomCode = code.trim().toUpperCase();
  const { locale } = useApp();
  const isAr = locale === "ar";

  const socketRef = useRef<Socket | null>(null);
  const [room, setRoom] = useState<HexRoomState | null>(null);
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
        "hx:join_tv",
        { roomCode },
        (res: { ok: boolean; error?: string }) => {
          if (!res.ok) setError(res.error || "Room not found");
        }
      );
    });
    sock.on("disconnect", () => setConnected(false));
    sock.on("hx:state", (state: HexRoomState) => setRoom(state));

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
            href="/arcade/hex-letters"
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
          {isAr ? "جاري تشغيل خلية الحروف..." : "Booting Hex Letters TV..."}
        </p>
      </div>
    );
  }

  const joinUrl = `${qrBaseUrl}/arcade/hex-letters/play/${roomCode}`;
  const redPlayers = room.players.filter((p) => p.team === "RED");
  const greenPlayers = room.players.filter((p) => p.team === "GREEN");
  const aq = room.activeQuestion;

  return (
    <div className="ml-arena-bg min-h-screen flex flex-col justify-between p-4 sm:p-6 gap-4">
      {/* Top Broadcast Chrome */}
      <div className="ml-card px-4 sm:px-5 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <MindLoopLogo size="sm" />
          <div>
            <div className="font-black text-base leading-tight">
              🐝 {room.settings.name}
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
              <span className="font-mono" style={{ color: "var(--ml-accent)" }}>
                {roomCode}
              </span>
              <span>•</span>
              <span className="text-red-400">
                🔴 {room.redCells}
              </span>
              <span className="text-emerald-400">
                🟢 {room.greenCells}
              </span>
            </div>
          </div>
        </div>

        {room.phase === "BOARD" && (
          <div
            className="px-5 py-1.5 rounded-full text-sm font-black text-white shadow-lg"
            style={{
              backgroundColor:
                room.currentTurnTeam === "RED" ? "#EF4444" : "#10B981",
            }}
          >
            {isAr
              ? `دور اختيار الحرف: ${
                  room.currentTurnTeam === "RED"
                    ? room.settings.redTeamName
                    : room.settings.greenTeamName
                }`
              : `Letter Pick Turn: ${
                  room.currentTurnTeam === "RED"
                    ? room.settings.redTeamName
                    : room.settings.greenTeamName
                }`}
          </div>
        )}

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setQrOverlayOpen(true)}
            className="ml-btn-secondary px-3.5 py-2 text-xs font-black inline-flex items-center gap-1.5 cursor-pointer"
          >
            <QrCode className="w-4 h-4" style={{ color: "var(--ml-primary)" }} />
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

      {/* ==================== PHASE 1: SINGLE SHARED QR LOBBY ==================== */}
      {room.phase === "LOBBY" && (
        <div className="flex-1 max-w-7xl w-full mx-auto grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-5 flex flex-col items-center text-center gap-4 ml-pop-in">
            <div className="ml-card p-6 border-4 flex flex-col items-center gap-4 shadow-2xl" style={{ borderColor: "var(--ml-success)" }}>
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
                href={`/arcade/hex-letters/play/${roomCode}`}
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

          <div className="lg:col-span-7 space-y-5 ml-pop-in">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* RED SQUAD */}
              <div className="ml-card p-5 border-2 space-y-3" style={{ borderColor: "#EF4444" }}>
                <div className="flex items-center justify-between">
                  <h2 className="font-black text-lg text-red-400">
                    🔴 {room.settings.redTeamName}
                  </h2>
                  <span className="text-xs font-bold text-red-300">
                    {isAr ? "فوق ↕ تحت" : "Top ↕ Bottom"}
                  </span>
                </div>
                <div className="space-y-2 min-h-[120px]">
                  {redPlayers.length === 0 ? (
                    <p className="text-xs py-6 text-center opacity-60">
                      {isAr ? "بانتظار لاعبي الأحمر..." : "Waiting for Red squad..."}
                    </p>
                  ) : (
                    redPlayers.map((p) => (
                      <div key={p.id} className="ml-card-elevated p-2.5 flex items-center gap-2.5">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={resolveMediaUrl(p.avatarUrl)}
                          alt={p.displayName}
                          className="w-9 h-9 rounded-xl object-cover"
                        />
                        <span className="font-black text-sm">{p.displayName}</span>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* GREEN SQUAD */}
              <div className="ml-card p-5 border-2 space-y-3" style={{ borderColor: "#10B981" }}>
                <div className="flex items-center justify-between">
                  <h2 className="font-black text-lg text-emerald-400">
                    🟢 {room.settings.greenTeamName}
                  </h2>
                  <span className="text-xs font-bold text-emerald-300">
                    {isAr ? "يمين ↔ يسار" : "Left ↔ Right"}
                  </span>
                </div>
                <div className="space-y-2 min-h-[120px]">
                  {greenPlayers.length === 0 ? (
                    <p className="text-xs py-6 text-center opacity-60">
                      {isAr ? "بانتظار لاعبي الأخضر..." : "Waiting for Green squad..."}
                    </p>
                  ) : (
                    greenPlayers.map((p) => (
                      <div key={p.id} className="ml-card-elevated p-2.5 flex items-center gap-2.5">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={resolveMediaUrl(p.avatarUrl)}
                          alt={p.displayName}
                          className="w-9 h-9 rounded-xl object-cover"
                        />
                        <span className="font-black text-sm">{p.displayName}</span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>

            <button
              type="button"
              disabled={room.players.length === 0}
              onClick={() => socketRef.current?.emit("hx:start_game", { roomCode })}
              className="ml-btn-primary w-full py-4 text-lg inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-40"
            >
              <Play className="w-5 h-5" />
              {isAr ? "🐝 ابدأ تحدي خلية الحروف!" : "🐝 Start Hex Letters Match!"}
            </button>
          </div>
        </div>
      )}

      {/* ==================== PHASE 2 & 5: BOARD & GAME OVER ==================== */}
      {(room.phase === "BOARD" || room.phase === "GAME_OVER") && (
        <div className="flex-1 max-w-7xl w-full mx-auto grid grid-cols-1 lg:grid-cols-12 gap-6 items-center ml-pop-in">
          {/* RED ROSTER SIDE */}
          <div className="lg:col-span-3 ml-card p-4 border-2 space-y-3" style={{ borderColor: "#EF4444" }}>
            <div className="flex items-center justify-between">
              <span className="font-black text-base text-red-400">
                🔴 {room.settings.redTeamName}
              </span>
              <span className="text-2xl font-black text-red-400">{room.redCells}</span>
            </div>
            <div className="text-[11px] font-bold opacity-75">
              {isAr ? "الهدف: خط متصل من فوق لتحت ↕" : "Goal: Connect Top ↕ Bottom"}
            </div>
            <div className="space-y-1.5">
              {redPlayers.map((p) => (
                <div key={p.id} className="ml-card-elevated px-2.5 py-1.5 flex items-center gap-2 text-xs">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={resolveMediaUrl(p.avatarUrl)} alt={p.displayName} className="w-7 h-7 rounded-lg object-cover" />
                  <span className="font-bold truncate">{p.displayName}</span>
                </div>
              ))}
            </div>
          </div>

          {/* CENTER 5x5 HONEYCOMB */}
          <div className="lg:col-span-6 flex flex-col items-center gap-4">
            {room.phase === "GAME_OVER" && room.winnerTeam && (
              <div
                className="ml-card px-6 py-4 border-2 text-center space-y-2 ml-pop-in w-full"
                style={{
                  borderColor: "#FACC15",
                  background:
                    "linear-gradient(120deg, rgba(250,204,21,0.2), var(--ml-surface))",
                }}
              >
                <div className="flex items-center justify-center gap-2 text-2xl sm:text-3xl font-black">
                  <Trophy className="w-8 h-8 text-yellow-400" />
                  {isAr
                    ? `الفائز: ${
                        room.winnerTeam === "RED"
                          ? room.settings.redTeamName
                          : room.settings.greenTeamName
                      }! 🎉`
                    : `Winner: ${
                        room.winnerTeam === "RED"
                          ? room.settings.redTeamName
                          : room.settings.greenTeamName
                      }! 🎉`}
                </div>
                <button
                  type="button"
                  onClick={() =>
                    socketRef.current?.emit("hx:play_again", { roomCode })
                  }
                  className="ml-btn-primary px-6 py-2.5 text-sm inline-flex items-center gap-2 cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                  {isAr ? "مباراة جديدة بلوحة حروف جديدة!" : "Play Again (Fresh Board!)"}
                </button>
              </div>
            )}

            <HexGridBoard
              cells={room.cells}
              winningPath={room.winningPath}
              interactive={room.phase === "BOARD"}
              onSelectCell={(idx) =>
                socketRef.current?.emit("hx:select_cell", {
                  roomCode,
                  cellIndex: idx,
                })
              }
              redTeamName={room.settings.redTeamName}
              greenTeamName={room.settings.greenTeamName}
            />
          </div>

          {/* GREEN ROSTER SIDE */}
          <div className="lg:col-span-3 ml-card p-4 border-2 space-y-3" style={{ borderColor: "#10B981" }}>
            <div className="flex items-center justify-between">
              <span className="font-black text-base text-emerald-400">
                🟢 {room.settings.greenTeamName}
              </span>
              <span className="text-2xl font-black text-emerald-400">{room.greenCells}</span>
            </div>
            <div className="text-[11px] font-bold opacity-75">
              {isAr ? "الهدف: خط متصل من اليمين لليسار ↔" : "Goal: Connect Left ↔ Right"}
            </div>
            <div className="space-y-1.5">
              {greenPlayers.map((p) => (
                <div key={p.id} className="ml-card-elevated px-2.5 py-1.5 flex items-center gap-2 text-xs">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={resolveMediaUrl(p.avatarUrl)} alt={p.displayName} className="w-7 h-7 rounded-lg object-cover" />
                  <span className="font-bold truncate">{p.displayName}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ==================== PHASE 3 & 4: QUESTION OPEN / ANSWER REVEAL ==================== */}
      {(room.phase === "QUESTION_OPEN" || room.phase === "ANSWER_REVEAL") && aq && (
        <div className="flex-1 max-w-5xl w-full mx-auto flex flex-col justify-center gap-6 ml-pop-in">
          <div
            className="ml-card p-8 sm:p-12 border-2 text-center space-y-7"
            style={{
              borderColor:
                room.phase === "ANSWER_REVEAL"
                  ? "var(--ml-success)"
                  : "var(--ml-primary)",
            }}
          >
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <span className="w-16 h-16 rounded-2xl flex items-center justify-center text-4xl font-black text-white shadow-xl" style={{ background: "linear-gradient(135deg, #EF4444, #10B981)" }}>
                  {aq.letter}
                </span>
                <span className="text-sm font-black" style={{ color: "var(--ml-text-muted)" }}>
                  {isAr
                    ? `الإجابة تبدأ بحرف «${aq.letter}»`
                    : `Answer starts with "${aq.letter}"`}
                </span>
              </div>

              {room.phase === "QUESTION_OPEN" && (
                <div
                  className="font-mono text-4xl sm:text-5xl font-black px-5 py-2 rounded-2xl border-2"
                  style={{
                    backgroundColor: "var(--ml-bg-elevated)",
                    borderColor:
                      secondsLeft <= 5 ? "var(--ml-danger)" : "var(--ml-accent)",
                    color:
                      secondsLeft <= 5 ? "var(--ml-danger)" : "var(--ml-accent)",
                  }}
                >
                  00:{String(secondsLeft).padStart(2, "0")}
                </div>
              )}
            </div>

            <h2 className="text-3xl sm:text-5xl font-black leading-snug">
              {aq.questionText}
            </h2>

            {aq.hint && (
              <div
                className="max-w-xl mx-auto p-3.5 rounded-2xl border-2 text-base font-black inline-flex items-center gap-2"
                style={{ borderColor: "var(--ml-accent)", color: "var(--ml-accent)" }}
              >
                <Lightbulb className="w-5 h-5" />
                {aq.hint}
              </div>
            )}

            {/* ACTIVE BUZZER BANNER */}
            {aq.buzz && (
              <div
                className="max-w-xl mx-auto p-4 rounded-2xl border-2 flex items-center justify-center gap-4 ml-pop-in"
                style={{
                  borderColor: aq.buzz.team === "RED" ? "#EF4444" : "#10B981",
                  backgroundColor:
                    aq.buzz.team === "RED"
                      ? "rgba(239,68,68,0.18)"
                      : "rgba(16,185,129,0.18)",
                }}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={resolveMediaUrl(aq.buzz.avatarUrl)}
                  alt={aq.buzz.displayName}
                  className="w-12 h-12 rounded-xl object-cover"
                />
                <div className="text-start">
                  <div className="text-xs font-black flex items-center gap-1">
                    <Bell className="w-4 h-4" />
                    {isAr ? "ضغط الجرس!" : "BUZZED IN!"}
                  </div>
                  <div className="text-2xl font-black">{aq.buzz.displayName}</div>
                </div>
              </div>
            )}

            {aq.lastAttemptFeedback && (
              <div className="text-base font-black" style={{ color: "var(--ml-accent)" }}>
                {aq.lastAttemptFeedback}
              </div>
            )}

            {/* ANSWER REVEAL BOX */}
            {room.phase === "ANSWER_REVEAL" && (
              <div className="pt-4 border-t space-y-5" style={{ borderColor: "var(--ml-border)" }}>
                <div className="text-xs font-black uppercase" style={{ color: "var(--ml-success)" }}>
                  {isAr ? "الإجابة الصحيحة" : "Correct Answer"}
                </div>
                <div className="text-4xl sm:text-5xl font-black" style={{ color: "var(--ml-success)" }}>
                  {aq.answerText}
                </div>
                <div className="flex flex-wrap justify-center gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() =>
                      socketRef.current?.emit("hx:award_cell", {
                        roomCode,
                        winnerTeam: "RED",
                      })
                    }
                    className="px-6 py-3 rounded-2xl font-black text-white bg-red-500 cursor-pointer"
                  >
                    🔴 {room.settings.redTeamName}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      socketRef.current?.emit("hx:award_cell", {
                        roomCode,
                        winnerTeam: "GREEN",
                      })
                    }
                    className="px-6 py-3 rounded-2xl font-black text-white bg-emerald-500 cursor-pointer"
                  >
                    🟢 {room.settings.greenTeamName}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      socketRef.current?.emit("hx:award_cell", {
                        roomCode,
                        winnerTeam: null,
                      })
                    }
                    className="ml-btn-secondary px-5 py-3 text-sm cursor-pointer"
                  >
                    {isAr ? "إبقاء الخلية فارغة" : "Keep Unclaimed"}
                  </button>
                </div>
              </div>
            )}

            {/* Quick TV Host Controls during QUESTION_OPEN */}
            {room.phase === "QUESTION_OPEN" && (
              <div className="flex flex-wrap justify-center gap-2 pt-2">
                {aq.hintAvailable && !aq.hint && (
                  <button
                    type="button"
                    onClick={() =>
                      socketRef.current?.emit("hx:show_hint", { roomCode })
                    }
                    className="ml-btn-secondary px-4 py-2 text-xs inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Lightbulb className="w-4 h-4" />
                    {isAr ? "عرض تلميح" : "Show Hint"}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() =>
                    socketRef.current?.emit("hx:swap_question", { roomCode })
                  }
                  className="ml-btn-secondary px-4 py-2 text-xs inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className="w-4 h-4" />
                  {isAr ? "تبديل السؤال" : "Swap Question"}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    socketRef.current?.emit("hx:reveal_answer", { roomCode })
                  }
                  className="ml-btn-primary px-5 py-2 text-xs inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Eye className="w-4 h-4" />
                  {isAr ? "كشف الإجابة" : "Reveal Answer"}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* REOPEN JOIN QR OVERLAY */}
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
            {isAr ? "العودة للوحة" : "Back to Board"}
          </button>
          <div className="ml-card p-6 border-4 flex flex-col items-center gap-4" style={{ borderColor: "var(--ml-success)" }}>
            <div className="p-5 rounded-3xl bg-white">
              <QRCodeSVG
                value={joinUrl}
                size={310}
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
          </div>
        </div>
      )}
    </div>
  );
}
