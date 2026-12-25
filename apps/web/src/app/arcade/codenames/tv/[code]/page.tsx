"use client";

import { use, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { io, type Socket } from "socket.io-client";
import { QRCodeSVG } from "qrcode.react";
import {
  Crown,
  ExternalLink,
  Eye,
  Home,
  Maximize2,
  Minimize2,
  Play,
  QrCode,
  RefreshCw,
  RotateCcw,
  Skull,
  Target,
  Trophy,
  Wifi,
  X,
} from "lucide-react";
import type {
  CodenamesClueEntry,
  CodenamesPlayerRole,
  CodenamesPublicCardRole,
  CodenamesTeam,
  CreateCodenamesRoomInput,
} from "@mindloop/shared";
import { useApp } from "@/providers/AppProvider";
import { MindLoopLogo } from "@/components/MindLoopLogo";
import { apiFetch, getWsUrl, resolveMediaUrl } from "@/lib/api";

interface CnPlayerDTO {
  id: string;
  displayName: string;
  avatarUrl: string;
  team: CodenamesTeam;
  role: CodenamesPlayerRole;
  isController: boolean;
  isConnected: boolean;
}

interface CnCardDTO {
  index: number;
  word: string;
  revealed: boolean;
  revealedByTeam: CodenamesTeam | null;
  role: CodenamesPublicCardRole;
}

interface CnRoomState {
  roomCode: string;
  settings: CreateCodenamesRoomInput;
  phase: "LOBBY" | "CLUE" | "GUESSING" | "GAME_OVER";
  startingTeam: CodenamesTeam;
  currentTurnTeam: CodenamesTeam;
  roundNumber: number;
  redRemaining: number;
  blueRemaining: number;
  canSeeSecretMap: boolean;
  cards: CnCardDTO[];
  activeClue: CodenamesClueEntry | null;
  guessesRemaining: number;
  clueHistory: CodenamesClueEntry[];
  cardVotes: Record<number, string[]>;
  lastEventMessage: string | null;
  winnerTeam: CodenamesTeam | null;
  winReason: "ALL_AGENTS_FOUND" | "ASSASSIN_HIT" | null;
  players: CnPlayerDTO[];
  timerEndsAt: number | null;
  serverNow: number;
}

function getCardStyle(card: CnCardDTO, gameOver: boolean) {
  if (card.revealed || (gameOver && card.role !== "HIDDEN")) {
    const opacity = card.revealed ? 1 : 0.52;
    switch (card.role) {
      case "RED":
        return {
          background: "linear-gradient(145deg, #EF4444, #991B1B)",
          borderColor: "#FCA5A5",
          color: "#FFFFFF",
          opacity,
        };
      case "BLUE":
        return {
          background: "linear-gradient(145deg, #3B82F6, #1E3A8A)",
          borderColor: "#93C5FD",
          color: "#FFFFFF",
          opacity,
        };
      case "ASSASSIN":
        return {
          background: "linear-gradient(145deg, #18181B, #09090B)",
          borderColor: "#FACC15",
          color: "#FACC15",
          opacity,
        };
      case "NEUTRAL":
        return {
          background: "linear-gradient(145deg, #78716C, #44403C)",
          borderColor: "#D6D3D1",
          color: "#F5F5F4",
          opacity,
        };
    }
  }
  return {
    background: "linear-gradient(155deg, #FBF8F1, #EAE0CE)",
    borderColor: "#D4C4A8",
    color: "#1C1917",
    opacity: 1,
  };
}

export default function CodenamesTvPage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = use(params);
  const roomCode = code.trim().toUpperCase();
  const { locale } = useApp();
  const isAr = locale === "ar";

  const socketRef = useRef<Socket | null>(null);
  const [room, setRoom] = useState<CnRoomState | null>(null);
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
        "cn:join_tv",
        { roomCode },
        (res: { ok: boolean; error?: string }) => {
          if (!res.ok) setError(res.error || "Room not found");
        }
      );
    });
    sock.on("disconnect", () => setConnected(false));
    sock.on("cn:state", (state: CnRoomState) => setRoom(state));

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
            href="/arcade/codenames"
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
          {isAr ? "جاري تشغيل كود نيمز..." : "Booting Codenames TV..."}
        </p>
      </div>
    );
  }

  const joinUrl = `${qrBaseUrl}/arcade/codenames/play/${roomCode}`;
  const redPlayers = room.players.filter((p) => p.team === "RED");
  const bluePlayers = room.players.filter((p) => p.team === "BLUE");
  const playerMap = new Map(room.players.map((p) => [p.id, p]));

  return (
    <div className="ml-arena-bg min-h-screen flex flex-col justify-between p-3 sm:p-5 gap-3">
      {/* TOP BAR */}
      <div className="ml-card px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <MindLoopLogo size="sm" />
          <div>
            <div className="font-black text-base leading-tight">
              🕵️‍♂️ {room.settings.name}
            </div>
            <div className="text-[11px] font-bold flex items-center gap-2" style={{ color: "var(--ml-text-muted)" }}>
              <Wifi
                className="w-3.5 h-3.5"
                style={{
                  color: connected ? "var(--ml-success)" : "var(--ml-danger)",
                }}
              />
              <span className="font-mono" style={{ color: "var(--ml-accent)" }}>
                {roomCode}
              </span>
              {room.timerEndsAt && room.phase !== "GAME_OVER" && (
                <>
                  <span>•</span>
                  <span
                    className="font-mono font-black"
                    style={{
                      color: secondsLeft <= 15 ? "var(--ml-danger)" : "var(--ml-accent)",
                    }}
                  >
                    ⏱ {secondsLeft}s
                  </span>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Remaining Agents Pill */}
        {room.phase !== "LOBBY" && (
          <div className="flex items-center gap-3">
            <div className="px-4 py-1.5 rounded-2xl bg-red-500/20 border-2 border-red-500 flex items-center gap-2">
              <span className="text-xs font-black text-red-300">
                {room.settings.redTeamName}
              </span>
              <span className="text-2xl font-black text-red-400">
                {room.redRemaining}
              </span>
            </div>
            <div className="px-4 py-1.5 rounded-2xl bg-blue-500/20 border-2 border-blue-500 flex items-center gap-2">
              <span className="text-2xl font-black text-blue-400">
                {room.blueRemaining}
              </span>
              <span className="text-xs font-black text-blue-300">
                {room.settings.blueTeamName}
              </span>
            </div>
          </div>
        )}

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setQrOverlayOpen(true)}
            className="ml-btn-secondary px-3 py-2 text-xs font-black inline-flex items-center gap-1.5 cursor-pointer"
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

      {/* ==================== LOBBY ==================== */}
      {room.phase === "LOBBY" && (
        <div className="flex-1 max-w-7xl w-full mx-auto grid grid-cols-1 lg:grid-cols-12 gap-7 items-center">
          <div className="lg:col-span-5 flex flex-col items-center text-center gap-4 ml-pop-in">
            <div className="ml-card p-6 border-4 flex flex-col items-center gap-4 shadow-2xl" style={{ borderColor: "#3B82F6" }}>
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
              <p className="text-xs max-w-xs" style={{ color: "var(--ml-text-muted)" }}>
                {isAr
                  ? "امسحوا الـ QR بجوالاتكم واختاروا الفريق والدور (قائد يرى الخريطة السرية أو عميل ميداني)"
                  : "Scan on your phones and pick your Team & Role (Spymaster sees secret map, Operatives guess)"}
              </p>
              <a
                href={`/arcade/codenames/play/${roomCode}`}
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
              {/* RED TEAM */}
              <div className="ml-card p-5 border-2 space-y-3" style={{ borderColor: "#EF4444" }}>
                <h2 className="font-black text-lg text-red-400">
                  🔴 {room.settings.redTeamName}
                </h2>
                <div className="space-y-2 min-h-[140px]">
                  {redPlayers.length === 0 ? (
                    <p className="text-xs py-8 text-center opacity-60">
                      {isAr ? "بانتظار لاعبي الأحمر..." : "Waiting for Red squad..."}
                    </p>
                  ) : (
                    redPlayers.map((p) => (
                      <div key={p.id} className="ml-card-elevated p-2.5 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={resolveMediaUrl(p.avatarUrl)} alt={p.displayName} className="w-9 h-9 rounded-xl object-cover" />
                          <span className="font-black text-sm truncate">{p.displayName}</span>
                        </div>
                        <span
                          className="text-[10px] font-black px-2 py-1 rounded-lg shrink-0 inline-flex items-center gap-1"
                          style={{
                            backgroundColor:
                              p.role === "SPYMASTER" ? "#EF4444" : "var(--ml-surface)",
                            color: p.role === "SPYMASTER" ? "#fff" : "var(--ml-text-muted)",
                          }}
                        >
                          {p.role === "SPYMASTER" ? (
                            <>
                              <Eye className="w-3 h-3" /> {isAr ? "القائد" : "Spymaster"}
                            </>
                          ) : (
                            <>
                              <Target className="w-3 h-3" /> {isAr ? "عميل" : "Operative"}
                            </>
                          )}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* BLUE TEAM */}
              <div className="ml-card p-5 border-2 space-y-3" style={{ borderColor: "#3B82F6" }}>
                <h2 className="font-black text-lg text-blue-400">
                  🔵 {room.settings.blueTeamName}
                </h2>
                <div className="space-y-2 min-h-[140px]">
                  {bluePlayers.length === 0 ? (
                    <p className="text-xs py-8 text-center opacity-60">
                      {isAr ? "بانتظار لاعبي الأزرق..." : "Waiting for Blue squad..."}
                    </p>
                  ) : (
                    bluePlayers.map((p) => (
                      <div key={p.id} className="ml-card-elevated p-2.5 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={resolveMediaUrl(p.avatarUrl)} alt={p.displayName} className="w-9 h-9 rounded-xl object-cover" />
                          <span className="font-black text-sm truncate">{p.displayName}</span>
                        </div>
                        <span
                          className="text-[10px] font-black px-2 py-1 rounded-lg shrink-0 inline-flex items-center gap-1"
                          style={{
                            backgroundColor:
                              p.role === "SPYMASTER" ? "#3B82F6" : "var(--ml-surface)",
                            color: p.role === "SPYMASTER" ? "#fff" : "var(--ml-text-muted)",
                          }}
                        >
                          {p.role === "SPYMASTER" ? (
                            <>
                              <Eye className="w-3 h-3" /> {isAr ? "القائد" : "Spymaster"}
                            </>
                          ) : (
                            <>
                              <Target className="w-3 h-3" /> {isAr ? "عميل" : "Operative"}
                            </>
                          )}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>

            <button
              type="button"
              disabled={room.players.length === 0}
              onClick={() => socketRef.current?.emit("cn:start_game", { roomCode })}
              className="ml-btn-primary w-full py-4 text-lg inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-40"
            >
              <Play className="w-5 h-5" />
              {isAr ? "🕵️‍♂️ ابدأ المهمة السرية الآن!" : "🕵️‍♂️ Start Codenames Mission!"}
            </button>
          </div>
        </div>
      )}

      {/* ==================== ACTIVE 5x5 SPY BOARD + GAME OVER ==================== */}
      {room.phase !== "LOBBY" && (
        <div className="flex-1 max-w-7xl w-full mx-auto flex flex-col gap-3">
          {/* CLUE / TURN / WINNER SPOTLIGHT */}
          {room.phase === "GAME_OVER" && room.winnerTeam ? (
            <div
              className="ml-card p-5 border-2 flex flex-wrap items-center justify-between gap-4 ml-pop-in"
              style={{
                borderColor: "#FACC15",
                background:
                  "linear-gradient(120deg, rgba(250,204,21,0.22), var(--ml-surface))",
              }}
            >
              <div className="flex items-center gap-3">
                {room.winReason === "ASSASSIN_HIT" ? (
                  <Skull className="w-10 h-10 text-yellow-400" />
                ) : (
                  <Trophy className="w-10 h-10 text-yellow-400" />
                )}
                <div>
                  <div className="text-2xl sm:text-3xl font-black">
                    {isAr
                      ? `🏆 الفائز: ${
                          room.winnerTeam === "RED"
                            ? room.settings.redTeamName
                            : room.settings.blueTeamName
                        }!`
                      : `🏆 Winner: ${
                          room.winnerTeam === "RED"
                            ? room.settings.redTeamName
                            : room.settings.blueTeamName
                        }!`}
                  </div>
                  {room.lastEventMessage && (
                    <div className="text-xs font-bold opacity-85">
                      {room.lastEventMessage}
                    </div>
                  )}
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() =>
                    socketRef.current?.emit("cn:play_again", {
                      roomCode,
                      swapSpymasters: false,
                    })
                  }
                  className="ml-btn-primary px-5 py-2.5 text-xs inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                  {isAr ? "لوحة جديدة" : "New Board"}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    socketRef.current?.emit("cn:play_again", {
                      roomCode,
                      swapSpymasters: true,
                    })
                  }
                  className="ml-btn-secondary px-5 py-2.5 text-xs inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className="w-4 h-4" />
                  {isAr ? "تبديل القادة + لوحة جديدة" : "Rotate Spymasters + New Board"}
                </button>
              </div>
            </div>
          ) : (
            <div
              className="ml-card px-5 py-3.5 border-2 flex flex-wrap items-center justify-between gap-3"
              style={{
                borderColor:
                  room.currentTurnTeam === "RED" ? "#EF4444" : "#3B82F6",
                background:
                  room.currentTurnTeam === "RED"
                    ? "linear-gradient(110deg, rgba(239,68,68,0.18), var(--ml-surface))"
                    : "linear-gradient(110deg, rgba(59,130,246,0.18), var(--ml-surface))",
              }}
            >
              <div className="flex items-center gap-3">
                <span
                  className="px-3.5 py-1 rounded-full text-xs font-black text-white"
                  style={{
                    backgroundColor:
                      room.currentTurnTeam === "RED" ? "#EF4444" : "#3B82F6",
                  }}
                >
                  {room.currentTurnTeam === "RED"
                    ? room.settings.redTeamName
                    : room.settings.blueTeamName}
                </span>

                {room.phase === "CLUE" ? (
                  <span className="font-black text-base sm:text-xl">
                    {isAr
                      ? "🕵️‍♂️ بانتظار القائد يرسل التلميح من جواله..."
                      : "🕵️‍♂️ Waiting for Spymaster's clue..."}
                  </span>
                ) : (
                  room.activeClue && (
                    <div className="flex items-center gap-3">
                      <span className="text-2xl sm:text-3xl font-black text-yellow-300">
                        «{room.activeClue.word}»
                      </span>
                      <span className="w-10 h-10 rounded-xl flex items-center justify-center text-xl font-black bg-white text-slate-900 shadow">
                        {room.activeClue.count === 0 ? "∞" : room.activeClue.count}
                      </span>
                      <span className="text-xs font-bold opacity-80 hidden sm:inline">
                        {isAr
                          ? `(محاولات متبقية: ${room.guessesRemaining >= 50 ? "∞" : room.guessesRemaining})`
                          : `(${room.guessesRemaining >= 50 ? "∞" : room.guessesRemaining} guesses left)`}
                      </span>
                    </div>
                  )
                )}
              </div>

              {room.lastEventMessage && (
                <span className="text-xs font-bold" style={{ color: "var(--ml-accent)" }}>
                  {room.lastEventMessage}
                </span>
              )}
            </div>
          )}

          {/* 5x5 PUBLIC DOSSIER CARDS GRID (STRICTLY HIDDEN COLORS ON TV!) */}
          <div className="flex-1 grid grid-cols-5 gap-2.5 sm:gap-3.5">
            {room.cards.map((card) => {
              const style = getCardStyle(card, room.phase === "GAME_OVER");
              const voterIds = room.cardVotes[card.index] || [];

              return (
                <div
                  key={card.index}
                  className="relative rounded-2xl border-2 flex flex-col items-center justify-center p-2 sm:p-3 text-center shadow-lg transition-all min-h-[82px] sm:min-h-[108px]"
                  style={style}
                >
                  {card.revealed && card.role === "ASSASSIN" && (
                    <Skull className="w-6 h-6 mb-1 text-yellow-400" />
                  )}

                  <span className="text-base sm:text-xl lg:text-2xl font-black tracking-tight leading-snug break-words">
                    {card.word}
                  </span>

                  {/* Live Operative Vote Badges */}
                  {!card.revealed && voterIds.length > 0 && (
                    <div className="absolute bottom-1.5 start-1.5 end-1.5 flex flex-wrap justify-center gap-1">
                      {voterIds.map((vid) => {
                        const vp = playerMap.get(vid);
                        if (!vp) return null;
                        return (
                          <span
                            key={vid}
                            className="px-1.5 py-0.5 rounded-full text-[9px] font-black text-white shadow flex items-center gap-1"
                            style={{
                              backgroundColor:
                                vp.team === "RED" ? "#EF4444" : "#3B82F6",
                            }}
                          >
                            {vp.displayName}
                          </span>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* CLUE HISTORY BAR */}
          {room.clueHistory.length > 0 && (
            <div className="ml-card px-4 py-2 flex items-center gap-2 overflow-x-auto text-xs">
              <span className="font-black shrink-0" style={{ color: "var(--ml-text-muted)" }}>
                <Crown className="w-3.5 h-3.5 inline me-1" />
                {isAr ? "سجل التلميحات:" : "Clues:"}
              </span>
              {room.clueHistory.map((cl, i) => (
                <span
                  key={`${cl.round}-${cl.word}-${i}`}
                  className="px-2.5 py-1 rounded-xl font-black text-white shrink-0"
                  style={{
                    backgroundColor: cl.team === "RED" ? "#DC2626" : "#2563EB",
                  }}
                >
                  {cl.word} ({cl.count === 0 ? "∞" : cl.count})
                </span>
              ))}
            </div>
          )}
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
            {isAr ? "العودة للمهمة" : "Back to Mission"}
          </button>
          <div className="ml-card p-6 border-4 flex flex-col items-center gap-4" style={{ borderColor: "#3B82F6" }}>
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
