"use client";

import { use, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { io, type Socket } from "socket.io-client";
import { QRCodeSVG } from "qrcode.react";
import {
  Check,
  CheckCircle2,
  Crown,
  ExternalLink,
  Flag,
  Flame,
  Gavel,
  Hand,
  Home,
  Maximize2,
  Minimize2,
  Play,
  Plus,
  QrCode,
  RotateCcw,
  Sparkles,
  Trophy,
  Undo2,
  Users,
  X,
} from "lucide-react";
import type {
  AuctionRoundResult,
  CreateAuctionRoomInput,
} from "@mindloop/shared";
import { useApp } from "@/providers/AppProvider";
import { MindLoopLogo } from "@/components/MindLoopLogo";
import { apiFetch, getWsUrl, resolveMediaUrl } from "@/lib/api";

interface AuTeamDTO {
  id: string;
  name: string;
  color: string;
  emoji: string;
  score: number;
  lastRoundDelta: number;
  successfulBids: number;
  highestSuccessfulBid: number;
}

interface AuPlayerDTO {
  id: string;
  displayName: string;
  avatarUrl: string;
  teamId: string;
  isController: boolean;
  isConnected: boolean;
}

interface AuNamedEntryDTO {
  id: string;
  text: string;
  status: "ACCEPTED" | "PENDING";
  submittedByName: string;
}

interface AuRoomState {
  roomCode: string;
  settings: CreateAuctionRoomInput;
  phase: "LOBBY" | "BIDDING" | "NAMING" | "ROUND_REVEAL" | "GAME_OVER";
  currentRound: number;
  topic: {
    category: string;
    prompt: string;
    examples: string[];
  } | null;
  teams: AuTeamDTO[];
  standings: AuTeamDTO[];
  players: AuPlayerDTO[];
  currentTurnTeamId: string | null;
  highestBid: number;
  highestBidderTeamId: string | null;
  passedTeamIds: string[];
  bidHistory: Array<{
    teamId: string;
    teamName: string;
    action: "BID" | "PASS";
    amount?: number;
  }>;
  acceptedCount: number;
  namedEntries: AuNamedEntryDTO[];
  roundResult: AuctionRoundResult | null;
  timerEndsAt: number | null;
}

export default function AuctionTvPage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = use(params);
  const roomCode = code.trim().toUpperCase();
  const { locale } = useApp();
  const isAr = locale === "ar";

  const socketRef = useRef<Socket | null>(null);
  const [room, setRoom] = useState<AuRoomState | null>(null);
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
        "au:join_tv",
        { roomCode },
        (ack: { ok: boolean; error?: string }) => {
          if (!ack?.ok) setError(ack?.error || "Auction room not found");
        }
      );
    });

    socket.on("disconnect", () => setConnected(false));
    socket.on("au:state", (state: AuRoomState) => {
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
    const tick = () =>
      setSecondsLeft(
        Math.max(0, Math.ceil((room.timerEndsAt! - Date.now()) / 1000))
      );
    tick();
    const id = setInterval(tick, 200);
    return () => clearInterval(id);
  }, [room?.timerEndsAt]);

  if (error) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6 bg-[#061318] text-white">
        <div className="ml-card p-8 max-w-md text-center space-y-4">
          <div className="text-4xl">⚖️</div>
          <h1 className="text-xl font-black">{error}</h1>
          <Link
            href="/arcade/auction"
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
      <div className="min-h-screen flex items-center justify-center bg-[#061318] text-white">
        <div className="text-center space-y-3">
          <div className="text-5xl animate-bounce">⚖️</div>
          <p className="font-bold text-slate-300">
            {isAr ? "جاري فتح قاعة المزايدة..." : "Opening Auction Arena..."}
          </p>
        </div>
      </div>
    );
  }

  const joinUrl = `${(qrBaseUrl || "").replace(/\/$/, "")}/arcade/auction/play/${room.roomCode}`;
  const isArabicGame = room.settings.language === "AR";
  const turnTeam = room.teams.find((t) => t.id === room.currentTurnTeamId);
  const highestBidderTeam = room.teams.find(
    (t) => t.id === room.highestBidderTeamId
  );
  const nextMinBid =
    room.highestBid === 0 ? room.settings.minBid : room.highestBid + 1;
  const progressPct =
    room.highestBid > 0
      ? Math.min(100, Math.round((room.acceptedCount / room.highestBid) * 100))
      : 0;

  const boldestTeam = [...room.teams].sort(
    (a, b) => b.highestSuccessfulBid - a.highestSuccessfulBid
  )[0];

  return (
    <div
      className="min-h-screen flex flex-col text-white select-none relative overflow-x-hidden"
      style={{
        background:
          "radial-gradient(circle at 50% 0%, #0D353C 0%, #071821 55%, #040D12 100%)",
      }}
    >
      {/* Top Studio Header */}
      <header className="px-5 py-3 border-b border-teal-900/60 bg-[#051015]/85 backdrop-blur-md flex flex-wrap items-center justify-between gap-3 z-20">
        <div className="flex items-center gap-3">
          <MindLoopLogo size="sm" />
          <div className="h-6 w-px bg-teal-900/70" />
          <span className="font-black text-base sm:text-lg text-teal-300 flex items-center gap-1.5">
            ⚖️ {room.settings.name}
          </span>
          {room.currentRound > 0 && (
            <span className="px-3 py-0.5 rounded-full text-xs font-black bg-teal-500/20 border border-teal-400/50 text-teal-200">
              {isAr
                ? `جولة ${room.currentRound} / ${room.settings.totalRounds}`
                : `Round ${room.currentRound} / ${room.settings.totalRounds}`}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          {room.phase === "NAMING" && (
            <div
              className={`px-4 py-1.5 rounded-full font-black text-base border-2 tabular-nums ${
                secondsLeft <= 7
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
            className="px-3 py-1.5 rounded-xl bg-teal-950/90 hover:bg-teal-900 border border-teal-500/40 text-xs font-black inline-flex items-center gap-1.5 cursor-pointer"
          >
            <QrCode className="w-4 h-4 text-teal-300" />
            <span>{room.roomCode}</span>
          </button>

          <button
            type="button"
            onClick={toggleFullscreen}
            className="p-2 rounded-xl bg-teal-950/90 hover:bg-teal-900 border border-teal-500/40 cursor-pointer"
          >
            {isFullscreen ? (
              <Minimize2 className="w-4 h-4" />
            ) : (
              <Maximize2 className="w-4 h-4" />
            )}
          </button>

          <Link
            href="/arcade"
            className="p-2 rounded-xl bg-teal-950/90 hover:bg-teal-900 border border-teal-500/40"
          >
            <Home className="w-4 h-4" />
          </Link>

          <span
            className={`w-2.5 h-2.5 rounded-full ${
              connected ? "bg-emerald-400" : "bg-red-500"
            }`}
          />
        </div>
      </header>

      {/* ==================== LOBBY ==================== */}
      {room.phase === "LOBBY" && (
        <main className="flex-1 max-w-7xl w-full mx-auto p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          <div className="lg:col-span-5 flex flex-col items-center text-center space-y-5 p-7 rounded-3xl border-2 border-teal-400/50 bg-[#081E27]/90 shadow-[0_0_60px_-15px_rgba(20,184,166,0.4)]">
            <span className="px-4 py-1 rounded-full text-xs font-black bg-teal-500/20 text-teal-200 border border-teal-400/40 inline-flex items-center gap-1.5">
              <Sparkles className="w-4 h-4" />
              {isAr
                ? "امسح الكود بجوالك واختر فريقك!"
                : "Scan QR on your phone & join your team!"}
            </span>

            <div className="p-5 bg-white rounded-3xl shadow-2xl">
              <QRCodeSVG
                value={joinUrl}
                size={270}
                level="M"
                bgColor="#FFFFFF"
                fgColor="#061318"
              />
            </div>

            <div className="space-y-1">
              <div className="text-xs font-bold text-slate-400">
                {isAr ? "كود الغرفة" : "ROOM CODE"}
              </div>
              <div
                dir="ltr"
                className="text-4xl font-black tracking-[0.22em] text-teal-300"
              >
                {room.roomCode}
              </div>
            </div>

            <div className="w-full space-y-2">
              <a
                href={joinUrl}
                target="_blank"
                rel="noreferrer"
                className="text-sky-300 underline inline-flex items-center gap-1 text-xs font-bold break-all"
              >
                <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                {joinUrl}
              </a>
              <div>
                <button
                  type="button"
                  onClick={() => setShowUrlEdit((v) => !v)}
                  className="text-[11px] font-bold text-slate-400 hover:text-teal-300 underline cursor-pointer"
                >
                  {isAr ? "تعديل عنوان الشبكة للـ QR" : "Edit QR LAN URL"}
                </button>
              </div>
              {showUrlEdit && (
                <input
                  dir="ltr"
                  value={qrBaseUrl}
                  onChange={(e) => setQrBaseUrl(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-teal-700 text-xs text-center font-mono text-white"
                />
              )}
            </div>
          </div>

          <div className="lg:col-span-7 space-y-5">
            <div className="p-6 rounded-3xl border border-teal-900/70 bg-[#081E27]/85 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-xl font-black flex items-center gap-2">
                  <Users className="w-5 h-5 text-teal-400" />
                  {isAr
                    ? `الفرق المشاركة (${room.teams.length} فرق)`
                    : `Competing Teams (${room.teams.length})`}
                </h2>
                <span className="text-xs font-bold text-amber-300">
                  {room.players.length} {isAr ? "لاعب متصل" : "joined"}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {room.teams.map((t) => {
                  const members = room.players.filter((p) => p.teamId === t.id);
                  return (
                    <div
                      key={t.id}
                      className="p-4 rounded-2xl border-2 bg-[#0B2834] space-y-3"
                      style={{ borderColor: t.color }}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-black text-base flex items-center gap-2">
                          <span className="text-2xl">{t.emoji}</span>
                          {t.name}
                        </span>
                        <span
                          className="px-2.5 py-0.5 rounded-full text-xs font-black text-white"
                          style={{ backgroundColor: t.color }}
                        >
                          {members.length}
                        </span>
                      </div>
                      {members.length === 0 ? (
                        <div className="text-xs text-slate-400">
                          {isAr
                            ? "يمكن اللعب من الشاشة أو انضمام لاعبين بالـ QR..."
                            : "Ready for players to scan QR (or play on TV)..."}
                        </div>
                      ) : (
                        <div className="flex flex-wrap gap-1.5">
                          {members.map((m) => (
                            <span
                              key={m.id}
                              className="px-2.5 py-1 rounded-xl bg-black/30 text-xs font-bold inline-flex items-center gap-1.5"
                            >
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={resolveMediaUrl(m.avatarUrl)}
                                alt={m.displayName}
                                className="w-5 h-5 rounded-full object-cover"
                              />
                              {m.displayName}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            <button
              type="button"
              onClick={() =>
                socketRef.current?.emit("au:start_round", {
                  roomCode: room.roomCode,
                })
              }
              className="w-full py-5 rounded-3xl font-black text-xl inline-flex items-center justify-center gap-3 transition cursor-pointer shadow-[0_20px_50px_-15px_rgba(20,184,166,0.65)]"
              style={{
                background: "linear-gradient(135deg, #14B8A6, #0EA5E9)",
                color: "#042026",
              }}
            >
              <Play className="w-7 h-7 fill-current" />
              {isAr ? "ابدأ المزاد الأول الآن!" : "Start Auction Round 1!"}
            </button>
          </div>
        </main>
      )}

      {/* ==================== BIDDING PHASE ==================== */}
      {room.phase === "BIDDING" && room.topic && (
        <main className="flex-1 max-w-6xl w-full mx-auto p-6 flex flex-col justify-between gap-5">
          {/* Topic Banner */}
          <div
            dir={isArabicGame ? "rtl" : "ltr"}
            className="p-7 rounded-3xl border-2 border-teal-400/60 bg-gradient-to-b from-[#0E313D] to-[#081C24] text-center space-y-3 shadow-[0_0_60px_-15px_rgba(20,184,166,0.45)]"
          >
            <span className="inline-block px-4 py-1 rounded-full text-xs font-black bg-teal-500/20 text-teal-200 border border-teal-400/40">
              ⚖️ {room.topic.category}
            </span>
            <h1 className="text-3xl sm:text-5xl font-black leading-tight text-white">
              {room.topic.prompt}
            </h1>
          </div>

          {/* Central Gavel + Bid Controls */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
            <div className="lg:col-span-7 p-6 rounded-3xl border-2 border-amber-400/50 bg-[#09202A]/90 flex flex-col items-center justify-center text-center space-y-4">
              <div className="text-xs font-black text-amber-300 uppercase tracking-widest flex items-center gap-1.5">
                <Gavel className="w-4 h-4" />
                {isAr ? "أعلى مزايدة حالياً" : "CURRENT HIGHEST BID"}
              </div>
              <div className="text-6xl sm:text-7xl font-black text-amber-300">
                {room.highestBid > 0 ? room.highestBid : "—"}
              </div>
              {highestBidderTeam ? (
                <div className="flex items-center gap-2 text-lg font-black">
                  <span>{highestBidderTeam.emoji}</span>
                  <span style={{ color: highestBidderTeam.color }}>
                    {highestBidderTeam.name}
                  </span>
                  <span className="text-sm text-emerald-300">
                    ({room.highestBid * 100} {isAr ? "نقطة" : "PTS"})
                  </span>
                </div>
              ) : (
                <p className="text-sm text-slate-300">
                  {isAr
                    ? `بانتظار أول مزايدة (الحد الأدنى ${room.settings.minBid} عناصر)!`
                    : `Waiting for opening bid (minimum ${room.settings.minBid})!`}
                </p>
              )}

              {/* TV Quick Controls for Active Turn Team */}
              {turnTeam && (
                <div className="w-full pt-3 border-t border-teal-900 space-y-3">
                  <div className="text-sm font-black">
                    {isAr ? "الدور الآن على:" : "Turn to bid:"}{" "}
                    <span
                      className="px-3 py-1 rounded-xl text-white inline-flex items-center gap-1"
                      style={{ backgroundColor: turnTeam.color }}
                    >
                      {turnTeam.emoji} {turnTeam.name}
                    </span>
                  </div>

                  <div className="flex flex-wrap justify-center gap-2">
                    {[0, 1, 2].map((offset) => {
                      const val = nextMinBid + offset;
                      if (val > room.settings.maxBid) return null;
                      return (
                        <button
                          key={val}
                          type="button"
                          onClick={() =>
                            socketRef.current?.emit("au:place_bid", {
                              roomCode: room.roomCode,
                              amount: val,
                            })
                          }
                          className="px-5 py-3 rounded-2xl font-black text-lg bg-teal-500 hover:bg-teal-400 text-slate-950 cursor-pointer shadow-lg"
                        >
                          🔨 {isAr ? `زايد ${val}` : `Bid ${val}`}
                        </button>
                      );
                    })}

                    {room.highestBidderTeamId && (
                      <button
                        type="button"
                        onClick={() =>
                          socketRef.current?.emit("au:pass_bid", {
                            roomCode: room.roomCode,
                          })
                        }
                        className="px-5 py-3 rounded-2xl font-black text-base bg-rose-600 hover:bg-rose-500 text-white inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Hand className="w-5 h-5" />
                        {isAr ? "انسحب وخلّهم يعدّون!" : "Pass & Challenge!"}
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Live Bid Feed */}
            <div className="lg:col-span-5 p-5 rounded-3xl border border-teal-900/70 bg-[#081C24]/90 space-y-3">
              <div className="text-xs font-black text-teal-300">
                📜 {isAr ? "سجل المزايدة اللحظي" : "Live Auction Log"}
              </div>
              {room.bidHistory.length === 0 ? (
                <div className="py-12 text-center text-xs text-slate-400">
                  {isAr
                    ? "تستطيعون المزايدة من الجوالات أو مباشرة من الشاشة!"
                    : "Teams can bid from their phones or directly on TV!"}
                </div>
              ) : (
                <div className="space-y-2">
                  {room.bidHistory.map((h, i) => (
                    <div
                      key={i}
                      className="px-4 py-2.5 rounded-xl bg-[#0D2B36] flex items-center justify-between text-sm font-black"
                    >
                      <span>{h.teamName}</span>
                      {h.action === "BID" ? (
                        <span className="text-amber-300">
                          🔨 {h.amount} {isAr ? "عناصر" : "items"}
                        </span>
                      ) : (
                        <span className="text-rose-400">
                          ✋ {isAr ? "انسحب" : "Passed"}
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Teams Score Bar */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {room.teams.map((t) => {
              const isTurn = t.id === room.currentTurnTeamId;
              const passed = room.passedTeamIds.includes(t.id);
              return (
                <div
                  key={t.id}
                  className={`p-4 rounded-2xl border-2 flex items-center justify-between transition ${
                    isTurn
                      ? "scale-[1.03] shadow-xl bg-[#103442]"
                      : passed
                        ? "opacity-45 bg-[#07161D]"
                        : "bg-[#09202A]"
                  }`}
                  style={{ borderColor: isTurn ? "#FBBF24" : t.color }}
                >
                  <div>
                    <div className="font-black text-sm flex items-center gap-1.5">
                      <span>{t.emoji}</span>
                      <span>{t.name}</span>
                    </div>
                    <div className="text-[11px] font-bold text-slate-400">
                      {passed
                        ? isAr
                          ? "انسحب"
                          : "Passed"
                        : isTurn
                          ? isAr
                            ? "🔔 دوره"
                            : "🔔 Turn"
                          : isAr
                            ? "ينتظر"
                            : "Waiting"}
                    </div>
                  </div>
                  <div className="text-2xl font-black text-amber-300">
                    {t.score}
                  </div>
                </div>
              );
            })}
          </div>
        </main>
      )}

      {/* ==================== NAMING BLITZ ==================== */}
      {room.phase === "NAMING" && room.topic && highestBidderTeam && (
        <main className="flex-1 max-w-6xl w-full mx-auto p-6 flex flex-col justify-between gap-5">
          <div className="p-5 rounded-3xl border-2 border-amber-400/60 bg-[#09222C] flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="text-xs font-black text-amber-300 flex items-center gap-1.5">
                <Flame className="w-4 h-4" />
                {isAr ? "الفريق صاحب التحدي الآن:" : "TEAM ON THE HOT SEAT:"}
              </div>
              <div className="text-2xl sm:text-3xl font-black flex items-center gap-2">
                <span>{highestBidderTeam.emoji}</span>
                <span style={{ color: highestBidderTeam.color }}>
                  {highestBidderTeam.name}
                </span>
              </div>
            </div>

            <div
              dir={isArabicGame ? "rtl" : "ltr"}
              className="text-xl sm:text-3xl font-black text-white flex-1 text-center"
            >
              {room.topic.prompt}
            </div>
          </div>

          {/* Giant Progress Counter */}
          <div className="p-8 rounded-3xl border-2 border-teal-400/60 bg-gradient-to-b from-[#0C2F3B] to-[#061820] text-center space-y-5 shadow-[0_0_60px_-15px_rgba(20,184,166,0.5)]">
            <div className="flex items-baseline justify-center gap-3">
              <span className="text-7xl sm:text-8xl font-black text-emerald-400 tabular-nums">
                {room.acceptedCount}
              </span>
              <span className="text-4xl font-black text-slate-400">
                / {room.highestBid}
              </span>
            </div>

            <div className="w-full max-w-2xl mx-auto h-6 rounded-full bg-slate-900/90 overflow-hidden border border-teal-500/40">
              <div
                className="h-full bg-gradient-to-r from-teal-400 via-emerald-400 to-amber-300 transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>

            {/* Live Verbal Scoring Buttons on TV */}
            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={() =>
                  socketRef.current?.emit("au:tick_correct", {
                    roomCode: room.roomCode,
                  })
                }
                className="px-9 py-5 rounded-3xl font-black text-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 inline-flex items-center gap-2 cursor-pointer shadow-2xl active:scale-95 transition"
              >
                <Plus className="w-7 h-7 stroke-[3]" />
                {isAr ? "إجابة صحيحة (+1)" : "Correct Item (+1)"}
              </button>

              <button
                type="button"
                onClick={() =>
                  socketRef.current?.emit("au:tick_undo", {
                    roomCode: room.roomCode,
                  })
                }
                className="px-5 py-4 rounded-2xl font-black text-sm bg-slate-800 hover:bg-slate-700 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Undo2 className="w-4 h-4" />
                {isAr ? "تراجع (-1)" : "Undo (-1)"}
              </button>

              <button
                type="button"
                onClick={() =>
                  socketRef.current?.emit("au:give_up", {
                    roomCode: room.roomCode,
                  })
                }
                className="px-5 py-4 rounded-2xl font-black text-sm bg-rose-700 hover:bg-rose-600 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Flag className="w-4 h-4" />
                {isAr ? "انتهت الإجابات" : "End Attempt"}
              </button>
            </div>
          </div>

          {/* Phone-Submitted Items List (if players typed from phones) */}
          {room.namedEntries.length > 0 && (
            <div className="p-4 rounded-2xl border border-teal-900 bg-[#081C24]/90 flex flex-wrap gap-2">
              {room.namedEntries.map((entry) => (
                <div
                  key={entry.id}
                  className={`px-3.5 py-2 rounded-xl border text-sm font-black inline-flex items-center gap-2 ${
                    entry.status === "ACCEPTED"
                      ? "border-emerald-400 bg-emerald-950/50 text-emerald-200"
                      : "border-amber-400 bg-amber-950/50 text-amber-200"
                  }`}
                >
                  <span>{entry.text}</span>
                  {entry.status === "PENDING" ? (
                    <span className="inline-flex gap-1">
                      <button
                        type="button"
                        onClick={() =>
                          socketRef.current?.emit("au:review_item", {
                            roomCode: room.roomCode,
                            entryId: entry.id,
                            approved: true,
                          })
                        }
                        className="p-1 rounded bg-emerald-500 text-slate-950 cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          socketRef.current?.emit("au:review_item", {
                            roomCode: room.roomCode,
                            entryId: entry.id,
                            approved: false,
                          })
                        }
                        className="p-1 rounded bg-rose-600 text-white cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </span>
                  ) : (
                    <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                  )}
                </div>
              ))}
            </div>
          )}
        </main>
      )}

      {/* ==================== ROUND REVEAL ==================== */}
      {room.phase === "ROUND_REVEAL" && room.roundResult && room.topic && (
        <main className="flex-1 max-w-6xl w-full mx-auto p-6 flex flex-col justify-center space-y-6">
          <div
            className={`p-7 rounded-3xl border-2 text-center space-y-2 ${
              room.roundResult.succeeded
                ? "border-emerald-400 bg-emerald-950/40 shadow-[0_0_60px_-10px_rgba(16,185,129,0.5)]"
                : "border-rose-500 bg-rose-950/40 shadow-[0_0_60px_-10px_rgba(239,68,68,0.5)]"
            }`}
          >
            <div className="text-5xl">
              {room.roundResult.succeeded ? "🎉" : "💥"}
            </div>
            <h1 className="text-3xl sm:text-5xl font-black">
              {room.roundResult.succeeded
                ? isAr
                  ? `أوفى بالوعد (${room.roundResult.acceptedCount}/${room.roundResult.targetBid}) وكسب +${room.roundResult.targetBid * 100}!`
                  : `DELIVERED (${room.roundResult.acceptedCount}/${room.roundResult.targetBid}) FOR +${room.roundResult.targetBid * 100} PTS!`
                : isAr
                  ? `خسر المزاد (${room.roundResult.acceptedCount}/${room.roundResult.targetBid}) — النقاط راحت للخصم!`
                  : `BUSTED (${room.roundResult.acceptedCount}/${room.roundResult.targetBid}) — RIVALS TAKE THE POT!`}
            </h1>
          </div>

          {/* Sample Answers Inspiration */}
          <div className="p-5 rounded-3xl border border-teal-900/70 bg-[#081D25]/90 space-y-3">
            <div className="text-xs font-black text-teal-300">
              💡 {isAr ? "أمثلة صحيحة من الموضوع:" : "Sample Valid Answers:"}
            </div>
            <div
              dir={isArabicGame ? "rtl" : "ltr"}
              className="flex flex-wrap gap-2"
            >
              {room.topic.examples.map((ex) => (
                <span
                  key={ex}
                  className="px-3.5 py-1.5 rounded-xl bg-[#0E2F3C] border border-teal-500/30 text-sm font-bold text-slate-100"
                >
                  {ex}
                </span>
              ))}
            </div>
          </div>

          {/* Standings */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {room.standings.map((t, i) => (
              <div
                key={t.id}
                className="p-4 rounded-2xl border-2 bg-[#09212B] flex items-center justify-between"
                style={{ borderColor: t.color }}
              >
                <div className="flex items-center gap-2.5">
                  <span className="text-xl">
                    {i === 0 ? "🥇" : i === 1 ? "🥈" : "🥉"}
                  </span>
                  <div>
                    <div className="font-black text-base">
                      {t.emoji} {t.name}
                    </div>
                    {t.lastRoundDelta > 0 && (
                      <div className="text-xs font-black text-emerald-400">
                        +{t.lastRoundDelta}
                      </div>
                    )}
                  </div>
                </div>
                <div className="text-3xl font-black text-amber-300">
                  {t.score}
                </div>
              </div>
            ))}
          </div>

          <div className="text-center">
            <button
              type="button"
              onClick={() =>
                socketRef.current?.emit("au:start_round", {
                  roomCode: room.roomCode,
                })
              }
              className="px-10 py-4 rounded-2xl font-black text-xl inline-flex items-center gap-2 cursor-pointer shadow-xl"
              style={{
                background: "linear-gradient(135deg, #14B8A6, #0EA5E9)",
                color: "#042026",
              }}
            >
              <Play className="w-6 h-6 fill-current" />
              {room.currentRound >= room.settings.totalRounds
                ? isAr
                  ? "تتويج الفريق البطل 🏆"
                  : "Crown the Champion 🏆"
                : isAr
                  ? "المزاد التالي ←"
                  : "Next Auction →"}
            </button>
          </div>
        </main>
      )}

      {/* ==================== GAME OVER ==================== */}
      {room.phase === "GAME_OVER" && (
        <main className="flex-1 max-w-5xl w-full mx-auto p-6 flex flex-col items-center justify-center text-center space-y-6">
          <span className="px-4 py-1.5 rounded-full bg-amber-400 text-slate-950 font-black text-xs inline-flex items-center gap-1.5">
            <Crown className="w-4 h-4" />
            {isAr ? "بطل تحدي المزايدة!" : "TOP 10 AUCTION CHAMPIONS!"}
          </span>
          <h1 className="text-4xl sm:text-6xl font-black text-amber-300">
            {room.standings[0]?.emoji} {room.standings[0]?.name}
          </h1>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 w-full">
            {room.standings.map((t, i) => (
              <div
                key={t.id}
                className={`p-6 rounded-3xl border-2 flex flex-col items-center gap-2 ${
                  i === 0
                    ? "border-amber-400 bg-gradient-to-b from-amber-500/25 to-[#09202A] scale-105"
                    : "border-teal-900 bg-[#081C24]"
                }`}
              >
                <div className="text-3xl">
                  {i === 0 ? "🥇" : i === 1 ? "🥈" : "🥉"}
                </div>
                <div className="text-3xl">{t.emoji}</div>
                <div className="font-black text-xl">{t.name}</div>
                <div className="text-3xl font-black text-amber-300">
                  {t.score}
                </div>
                <div className="text-xs text-slate-300">
                  ✅ {t.successfulBids} {isAr ? "مزاد ناجح" : "won bids"}
                </div>
              </div>
            ))}
          </div>

          {boldestTeam && boldestTeam.highestSuccessfulBid > 0 && (
            <div className="px-6 py-3 rounded-2xl border border-teal-400/50 bg-teal-950/40 text-sm font-black text-teal-200">
              🔥 {isAr ? "أجرأ مزايدة ناجحة:" : "Boldest Successful Bid:"}{" "}
              {boldestTeam.name} ({boldestTeam.highestSuccessfulBid}{" "}
              {isAr ? "عناصر!" : "items!"})
            </div>
          )}

          <div className="flex flex-wrap justify-center gap-4 pt-2">
            <button
              type="button"
              onClick={() =>
                socketRef.current?.emit("au:play_again", {
                  roomCode: room.roomCode,
                })
              }
              className="px-8 py-4 rounded-2xl font-black text-lg inline-flex items-center gap-2 cursor-pointer"
              style={{
                background: "linear-gradient(135deg, #14B8A6, #0EA5E9)",
                color: "#042026",
              }}
            >
              <RotateCcw className="w-5 h-5" />
              {isAr ? "سهرة جديدة!" : "Play Again!"}
            </button>
            <Link
              href="/arcade"
              className="px-6 py-4 rounded-2xl font-black text-sm border border-teal-800 bg-[#09202A] inline-flex items-center gap-2"
            >
              <Trophy className="w-4 h-4 text-amber-400" />
              {isAr ? "صالة الألعاب" : "Party Hub"}
            </Link>
          </div>
        </main>
      )}

      {/* Anytime QR Overlay */}
      {qrOverlayOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setQrOverlayOpen(false)}
        >
          <div
            className="p-7 rounded-3xl border-2 border-teal-400 bg-[#081E27] max-w-md w-full text-center space-y-4 relative"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setQrOverlayOpen(false)}
              className="absolute top-4 end-4 p-2 rounded-xl bg-slate-800 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
            <div className="font-black text-lg text-teal-300">
              {isAr ? "امسح الـ QR للانضمام لفريقك" : "Scan QR to Join Your Team"}
            </div>
            <div className="p-4 bg-white rounded-2xl inline-block">
              <QRCodeSVG value={joinUrl} size={260} level="M" />
            </div>
            <div
              dir="ltr"
              className="text-3xl font-black tracking-[0.22em] text-teal-300"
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
