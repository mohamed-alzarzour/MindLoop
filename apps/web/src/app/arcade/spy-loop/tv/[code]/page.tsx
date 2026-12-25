"use client";

import { use, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { io, type Socket } from "socket.io-client";
import { QRCodeSVG } from "qrcode.react";
import {
  ArrowLeftRight,
  CheckCircle2,
  Crown,
  ExternalLink,
  Home,
  Maximize2,
  Minimize2,
  Play,
  QrCode,
  RefreshCw,
  RotateCcw,
  Search,
  Sparkles,
  Target,
  Trophy,
  Users,
  Vote,
  Wifi,
  X,
} from "lucide-react";
import type {
  CreateSpyLoopRoomInput,
  SpyRoundScoreSummary,
  SpyVoteTally,
} from "@mindloop/shared";
import { useApp } from "@/providers/AppProvider";
import { MindLoopLogo } from "@/components/MindLoopLogo";
import { apiFetch, getWsUrl, resolveMediaUrl } from "@/lib/api";

interface SpyPlayerDTO {
  id: string;
  displayName: string;
  avatarUrl: string;
  color: string;
  isController: boolean;
  isConnected: boolean;
  totalScore: number;
  lastRoundDelta: number;
  timesCaughtSpy: number;
  timesWonAsSpy: number;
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
  voteTally: SpyVoteTally | null;
  revealSummary: SpyRoundScoreSummary | null;
  players: SpyPlayerDTO[];
  timerEndsAt: number | null;
  serverNow: number;
}

export default function SpyLoopTvPage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = use(params);
  const roomCode = code.trim().toUpperCase();
  const { locale } = useApp();
  const isAr = locale === "ar";

  const socketRef = useRef<Socket | null>(null);
  const [room, setRoom] = useState<SpyRoomState | null>(null);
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
        "sp:join_tv",
        { roomCode },
        (ack: { ok: boolean; error?: string }) => {
          if (!ack?.ok) setError(ack?.error || "Spy Loop room not found");
        }
      );
    });

    socket.on("disconnect", () => setConnected(false));
    socket.on("sp:state", (state: SpyRoomState) => {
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
    const id = setInterval(tick, 250);
    return () => clearInterval(id);
  }, [room?.timerEndsAt]);

  if (error) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6 bg-[#0B0914] text-white">
        <div className="ml-card p-8 max-w-md text-center space-y-4">
          <div className="text-4xl">🕵️</div>
          <h1 className="text-xl font-black">{error}</h1>
          <Link
            href="/arcade/spy-loop"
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
      <div className="min-h-screen flex items-center justify-center bg-[#0B0914] text-white">
        <div className="text-center space-y-3">
          <div className="text-5xl animate-bounce">🕵️</div>
          <p className="font-bold text-slate-300">
            {isAr ? "جاري تجهيز ملفات الجاسوس..." : "Preparing Spy Loop HQ..."}
          </p>
        </div>
      </div>
    );
  }

  const joinUrl = `${(qrBaseUrl || "").replace(/\/$/, "")}/arcade/spy-loop/play/${room.roomCode}`;
  const isArabicGame = room.settings.language === "AR";
  const playerById = new Map(room.players.map((p) => [p.id, p]));
  const spies = room.players.filter((p) => p.isSpy);

  const topSpy = [...room.players].sort(
    (a, b) => b.timesWonAsSpy - a.timesWonAsSpy
  )[0];
  const topDetective = [...room.players].sort(
    (a, b) => b.timesCaughtSpy - a.timesCaughtSpy
  )[0];

  return (
    <div
      className="min-h-screen flex flex-col text-white select-none relative overflow-x-hidden"
      style={{
        background:
          "radial-gradient(circle at 50% 0%, #311022 0%, #0F0B1A 55%, #07050D 100%)",
      }}
    >
      {/* Top Studio Header */}
      <header className="px-5 py-3 border-b border-rose-900/50 bg-[#08060F]/85 backdrop-blur-md flex flex-wrap items-center justify-between gap-3 z-20">
        <div className="flex items-center gap-3">
          <MindLoopLogo size="sm" />
          <div className="h-6 w-px bg-rose-900/70" />
          <span className="font-black text-base sm:text-lg text-rose-300 flex items-center gap-1.5">
            🕵️ {room.settings.name}
          </span>
          {room.currentRound > 0 && (
            <span className="px-3 py-0.5 rounded-full text-xs font-black bg-rose-500/20 border border-rose-400/50 text-rose-200">
              {isAr
                ? `جولة ${room.currentRound} / ${room.settings.totalRounds}`
                : `Round ${room.currentRound} / ${room.settings.totalRounds}`}
            </span>
          )}
          {room.category && room.phase !== "LOBBY" && (
            <span className="px-3 py-0.5 rounded-full text-xs font-black bg-amber-500/20 border border-amber-400/50 text-amber-200">
              {room.category.emoji} {room.category.name}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          {room.timerEndsAt && (
            <div
              className={`px-4 py-1.5 rounded-full font-black text-base border-2 tabular-nums ${
                secondsLeft <= 10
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
            className="px-3 py-1.5 rounded-xl bg-rose-950/90 hover:bg-rose-900 border border-rose-500/40 text-xs font-black inline-flex items-center gap-1.5 cursor-pointer"
          >
            <QrCode className="w-4 h-4 text-rose-300" />
            <span>{room.roomCode}</span>
          </button>

          <button
            type="button"
            onClick={toggleFullscreen}
            className="p-2 rounded-xl bg-rose-950/90 hover:bg-rose-900 border border-rose-500/40 cursor-pointer"
          >
            {isFullscreen ? (
              <Minimize2 className="w-4 h-4" />
            ) : (
              <Maximize2 className="w-4 h-4" />
            )}
          </button>

          <Link
            href="/arcade"
            className="p-2 rounded-xl bg-rose-950/90 hover:bg-rose-900 border border-rose-500/40"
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
          <div className="lg:col-span-5 flex flex-col items-center text-center space-y-5 p-7 rounded-3xl border-2 border-rose-500/50 bg-[#130D20]/90 shadow-[0_0_60px_-15px_rgba(239,68,68,0.4)]">
            <span className="px-4 py-1 rounded-full text-xs font-black bg-rose-500/20 text-rose-200 border border-rose-400/40 inline-flex items-center gap-1.5">
              <Sparkles className="w-4 h-4" />
              {isAr
                ? "امسح الكود بجوالك لاستلام كلمتك السرية!"
                : "Scan QR on your phone to receive your secret role!"}
            </span>

            <div className="p-5 bg-white rounded-3xl shadow-2xl">
              <QRCodeSVG
                value={joinUrl}
                size={270}
                level="M"
                bgColor="#FFFFFF"
                fgColor="#0B0914"
              />
            </div>

            <div className="space-y-1">
              <div className="text-xs font-bold text-slate-400">
                {isAr ? "كود الغرفة" : "ROOM CODE"}
              </div>
              <div
                dir="ltr"
                className="text-4xl font-black tracking-[0.22em] text-rose-300"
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
                  className="text-[11px] font-bold text-slate-400 hover:text-rose-300 underline cursor-pointer"
                >
                  {isAr ? "تعديل عنوان الشبكة للـ QR" : "Edit QR LAN URL"}
                </button>
              </div>
              {showUrlEdit && (
                <input
                  dir="ltr"
                  value={qrBaseUrl}
                  onChange={(e) => setQrBaseUrl(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-rose-700 text-xs text-center font-mono text-white"
                />
              )}
            </div>
          </div>

          <div className="lg:col-span-7 space-y-5">
            <div className="p-6 rounded-3xl border border-rose-900/60 bg-[#130D20]/85 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-xl font-black flex items-center gap-2">
                  <Users className="w-5 h-5 text-rose-400" />
                  {isAr
                    ? `اللاعبون في السهرة (${room.players.length}/12)`
                    : `Players in Lobby (${room.players.length}/12)`}
                </h2>
                <span className="text-xs font-bold text-amber-300">
                  {room.players.length < 3
                    ? isAr
                      ? `يلزم ${3 - room.players.length} لاعب إضافي على الأقل`
                      : `Need at least ${3 - room.players.length} more`
                    : isAr
                      ? "✅ جاهزون للانطلاق!"
                      : "✅ Ready to launch!"}
                </span>
              </div>

              {room.players.length === 0 ? (
                <div className="py-10 text-center rounded-2xl border border-dashed border-rose-800 text-slate-400 space-y-2">
                  <div className="text-4xl">🕵️</div>
                  <p className="text-sm font-bold">
                    {isAr
                      ? "بانتظار دخول 3 لاعبين على الأقل بمسح الـ QR..."
                      : "Waiting for at least 3 players to scan the QR..."}
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {room.players.map((p) => (
                    <div
                      key={p.id}
                      className="p-3 rounded-2xl border bg-[#1C122D] flex items-center gap-3"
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
            </div>

            <button
              type="button"
              disabled={room.players.length < 3}
              onClick={() =>
                socketRef.current?.emit("sp:start_round", {
                  roomCode: room.roomCode,
                })
              }
              className="w-full py-5 rounded-3xl font-black text-xl inline-flex items-center justify-center gap-3 transition cursor-pointer disabled:opacity-40 shadow-[0_20px_50px_-15px_rgba(239,68,68,0.65)]"
              style={{
                background: "linear-gradient(135deg, #EF4444, #B91C1C)",
                color: "#fff",
              }}
            >
              <Play className="w-7 h-7 fill-current" />
              {isAr
                ? "وزّع الكلمات السرية وابدأ الجولة!"
                : "Deal Secret Roles & Start!"}
            </button>
          </div>
        </main>
      )}

      {/* ==================== SECRET ROLES ==================== */}
      {room.phase === "SECRET_ROLES" && room.category && (
        <main className="flex-1 max-w-5xl w-full mx-auto p-6 flex flex-col items-center justify-center text-center space-y-6">
          <div className="px-5 py-2 rounded-full bg-amber-500/20 border border-amber-400/50 text-amber-200 font-black text-sm">
            {room.category.emoji} {isAr ? "تصنيف هذه الجولة:" : "Round Category:"}{" "}
            {room.category.name}
          </div>

          <h1 className="text-3xl sm:text-5xl font-black leading-tight">
            {isAr
              ? "🤫 افتح جوالك الآن وتأكد من دورك بسرّية!"
              : "🤫 Check Your Phone Privately for Your Role!"}
          </h1>
          <p className="text-base text-slate-300 max-w-2xl">
            {isAr
              ? "الجميع حصلوا على نفس الكلمة السرية إلا «برا السالفة» — لا تخلّي أي أحد يلمح شاشتك، واضغط «جاهز» بعد ما تحفظ دورك!"
              : "Everyone got the same secret word EXCEPT the Spy — hide your screen and tap Ready once you've seen your role!"}
          </p>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 w-full">
            {room.players.map((p) => (
              <div
                key={p.id}
                className={`p-4 rounded-2xl border-2 flex flex-col items-center gap-2 transition ${
                  p.isReady
                    ? "border-emerald-400 bg-emerald-950/40"
                    : "border-rose-900/60 bg-[#150E24]"
                }`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={resolveMediaUrl(p.avatarUrl)}
                  alt={p.displayName}
                  className="w-14 h-14 rounded-full object-cover border-2"
                  style={{ borderColor: p.isReady ? "#34D399" : p.color }}
                />
                <div className="font-black text-sm truncate max-w-full">
                  {p.displayName}
                </div>
                <span
                  className={`text-xs font-black ${
                    p.isReady ? "text-emerald-300" : "text-slate-400"
                  }`}
                >
                  {p.isReady
                    ? isAr
                      ? "✅ جاهز"
                      : "✅ Ready"
                    : isAr
                      ? "👀 يقرأ دوره..."
                      : "👀 Checking..."}
                </span>
              </div>
            ))}
          </div>

          <button
            type="button"
            onClick={() =>
              socketRef.current?.emit("sp:force_advance", {
                roomCode: room.roomCode,
              })
            }
            className="px-8 py-4 rounded-2xl font-black text-lg bg-rose-600 hover:bg-rose-500 inline-flex items-center gap-2 cursor-pointer shadow-xl"
          >
            <Play className="w-5 h-5 fill-current" />
            {isAr ? "ابدأ النقاش والأسئلة الآن!" : "Start Interrogation Now!"}
          </button>
        </main>
      )}

      {/* ==================== DISCUSSION ==================== */}
      {room.phase === "DISCUSSION" && room.category && (
        <main className="flex-1 max-w-5xl w-full mx-auto p-6 flex flex-col items-center justify-center text-center space-y-6">
          <div className="px-5 py-2 rounded-full bg-amber-500/20 border border-amber-400/50 text-amber-200 font-black text-base">
            {room.category.emoji} {room.category.name}
          </div>

          <h1 className="text-3xl sm:text-5xl font-black">
            {isAr
              ? "🔎 مرحلة الأسئلة — اكشفوا من برا السالفة!"
              : "🔎 Interrogation Time — Expose the Spy!"}
          </h1>

          {/* Structured Q&A Pair Spotlight */}
          {room.currentDiscussionPair && (
            <div className="w-full max-w-3xl p-7 rounded-3xl border-2 border-rose-500/60 bg-gradient-to-br from-[#231029] to-[#120B20] space-y-5 shadow-[0_0_60px_-15px_rgba(239,68,68,0.45)]">
              <div className="text-xs font-black text-rose-300 uppercase tracking-widest">
                {isAr ? "اقتراح دور السؤال الحالي" : "SUGGESTED QUESTION PAIR"}
              </div>
              <div className="flex items-center justify-center gap-5 sm:gap-10">
                <div className="flex flex-col items-center gap-2">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={resolveMediaUrl(
                      playerById.get(room.currentDiscussionPair.askerId)
                        ?.avatarUrl || ""
                    )}
                    alt={room.currentDiscussionPair.askerName}
                    className="w-20 h-20 rounded-full object-cover border-4 border-amber-400"
                  />
                  <div className="text-xl sm:text-2xl font-black text-amber-300">
                    {room.currentDiscussionPair.askerName}
                  </div>
                  <span className="text-xs font-bold text-slate-400">
                    {isAr ? "يسأل" : "ASKS"}
                  </span>
                </div>

                <div className="w-14 h-14 rounded-2xl bg-rose-500/20 border border-rose-400/50 flex items-center justify-center">
                  <ArrowLeftRight className="w-7 h-7 text-rose-300" />
                </div>

                <div className="flex flex-col items-center gap-2">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={resolveMediaUrl(
                      playerById.get(room.currentDiscussionPair.targetId)
                        ?.avatarUrl || ""
                    )}
                    alt={room.currentDiscussionPair.targetName}
                    className="w-20 h-20 rounded-full object-cover border-4 border-sky-400"
                  />
                  <div className="text-xl sm:text-2xl font-black text-sky-300">
                    {room.currentDiscussionPair.targetName}
                  </div>
                  <span className="text-xs font-bold text-slate-400">
                    {isAr ? "يجاوب" : "ANSWERS"}
                  </span>
                </div>
              </div>

              <p className="text-xs text-slate-300">
                {isAr
                  ? "💡 اسأل أسئلة ذكية تكشف إذا الشخص عارف الكلمة — بدون ما تفضح الكلمة للجاسوس!"
                  : "💡 Ask clever questions that prove they know the word — without giving it away!"}
              </p>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-center gap-4">
            <button
              type="button"
              onClick={() =>
                socketRef.current?.emit("sp:next_pair", {
                  roomCode: room.roomCode,
                })
              }
              className="px-6 py-4 rounded-2xl font-black text-base bg-[#1F1533] hover:bg-[#2B1D47] border border-rose-500/40 inline-flex items-center gap-2 cursor-pointer"
            >
              <RefreshCw className="w-5 h-5 text-amber-300" />
              {isAr ? "الزوج التالي للسؤال" : "Next Question Pair"}
            </button>

            <button
              type="button"
              onClick={() =>
                socketRef.current?.emit("sp:force_advance", {
                  roomCode: room.roomCode,
                })
              }
              className="px-8 py-4 rounded-2xl font-black text-lg inline-flex items-center gap-2 cursor-pointer shadow-xl"
              style={{
                background: "linear-gradient(135deg, #EF4444, #B91C1C)",
                color: "#fff",
              }}
            >
              <Vote className="w-5 h-5" />
              {isAr ? "افتح التصويت على الجاسوس!" : "Open Spy Voting!"}
            </button>
          </div>
        </main>
      )}

      {/* ==================== VOTING ==================== */}
      {room.phase === "VOTING" && (
        <main className="flex-1 max-w-5xl w-full mx-auto p-6 flex flex-col items-center justify-center text-center space-y-6">
          <div className="px-5 py-1.5 rounded-full bg-rose-500/20 border border-rose-400 text-rose-200 font-black text-sm">
            🗳️ {isAr ? "وقت الاتهام والتصويت!" : "ACCUSATION & VOTING TIME!"}
          </div>
          <h1 className="text-3xl sm:text-5xl font-black">
            {isAr
              ? "من هو «برا السالفة»؟ صوّت من جوالك الآن!"
              : "Who is the Spy? Cast your vote on your phone!"}
          </h1>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 w-full">
            {room.players.map((p) => (
              <div
                key={p.id}
                className={`p-4 rounded-2xl border-2 flex flex-col items-center gap-2 ${
                  p.hasVoted
                    ? "border-emerald-400 bg-emerald-950/35"
                    : "border-rose-900/60 bg-[#150E24]"
                }`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={resolveMediaUrl(p.avatarUrl)}
                  alt={p.displayName}
                  className="w-16 h-16 rounded-full object-cover border-2"
                  style={{ borderColor: p.hasVoted ? "#34D399" : p.color }}
                />
                <div className="font-black text-base truncate max-w-full">
                  {p.displayName}
                </div>
                <span
                  className={`text-xs font-black ${
                    p.hasVoted ? "text-emerald-300" : "text-amber-300"
                  }`}
                >
                  {p.hasVoted
                    ? isAr
                      ? "✅ صوّت"
                      : "✅ Voted"
                    : isAr
                      ? "⏳ يفكّر..."
                      : "⏳ Voting..."}
                </span>
              </div>
            ))}
          </div>

          <button
            type="button"
            onClick={() =>
              socketRef.current?.emit("sp:force_advance", {
                roomCode: room.roomCode,
              })
            }
            className="px-7 py-3.5 rounded-2xl font-black text-base bg-rose-600 hover:bg-rose-500 cursor-pointer"
          >
            {isAr ? "اكشف هوية الجاسوس الآن!" : "Reveal the Spy Now!"}
          </button>
        </main>
      )}

      {/* ==================== SPY FINAL GUESS ==================== */}
      {room.phase === "SPY_GUESS" && (
        <main className="flex-1 max-w-6xl w-full mx-auto p-6 flex flex-col items-center justify-center text-center space-y-6">
          {/* Spy Identity Reveal Banner */}
          <div className="p-6 rounded-3xl border-2 border-rose-500 bg-gradient-to-r from-rose-950/80 via-[#220E24] to-rose-950/80 w-full space-y-3 shadow-[0_0_60px_-10px_rgba(239,68,68,0.55)]">
            <div className="text-sm font-black text-amber-300">
              {room.voteTally?.spyCaughtByMajority
                ? isAr
                  ? "🚨 كشفتم الجاسوس بالأغلبية!"
                  : "🚨 YOU CAUGHT THE SPY!"
                : isAr
                  ? "😈 الجاسوس هرب من التصويت (+100 نقطة)!"
                  : "😈 THE SPY ESCAPED THE VOTE (+100 PTS)!"}
            </div>
            <div className="flex flex-wrap items-center justify-center gap-4">
              {spies.map((s) => (
                <div
                  key={s.id}
                  className="inline-flex items-center gap-3 px-5 py-2.5 rounded-2xl bg-rose-600/30 border border-rose-400"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={resolveMediaUrl(s.avatarUrl)}
                    alt={s.displayName}
                    className="w-12 h-12 rounded-full object-cover border-2 border-rose-300"
                  />
                  <div className="text-start">
                    <div className="text-[11px] font-black text-rose-200">
                      🕵️ {isAr ? "برا السالفة كان:" : "THE SPY WAS:"}
                    </div>
                    <div className="text-2xl font-black text-white">
                      {s.displayName}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <h2 className="text-2xl sm:text-4xl font-black flex items-center justify-center gap-2 text-amber-300">
              <Target className="w-8 h-8" />
              {isAr
                ? "الفرصة الأخيرة للجاسوس! أي كلمة هي السالفة؟ (+150)"
                : "Spy's Final Shot! Which word was it? (+150)"}
            </h2>
            <p className="text-sm text-slate-300">
              {isAr
                ? "الجاسوس يختار الآن من جواله من بين هذه الكلمات الـ 8..."
                : "The Spy is choosing on their phone from these 8 words..."}
            </p>
          </div>

          <div
            dir={isArabicGame ? "rtl" : "ltr"}
            className="grid grid-cols-2 sm:grid-cols-4 gap-3.5 w-full"
          >
            {room.guessChoices.map((word) => (
              <div
                key={word}
                className="p-5 rounded-2xl border-2 border-amber-400/40 bg-[#161028] font-black text-xl sm:text-2xl text-white shadow-lg"
              >
                {word}
              </div>
            ))}
          </div>

          <button
            type="button"
            onClick={() =>
              socketRef.current?.emit("sp:force_advance", {
                roomCode: room.roomCode,
              })
            }
            className="px-5 py-2.5 rounded-xl text-xs font-black bg-slate-800 hover:bg-slate-700 cursor-pointer"
          >
            {isAr ? "تخطي التخمين وكشف النتيجة" : "Skip Guess & Reveal"}
          </button>
        </main>
      )}

      {/* ==================== ROUND REVEAL ==================== */}
      {room.phase === "ROUND_REVEAL" && room.revealSummary && (
        <main className="flex-1 max-w-6xl w-full mx-auto p-6 space-y-6 flex flex-col justify-center">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Secret Word Reveal */}
            <div className="p-6 rounded-3xl border-2 border-emerald-400 bg-emerald-950/35 text-center space-y-2">
              <div className="text-xs font-black text-emerald-300">
                ✅ {isAr ? "الكلمة السرية كانت" : "THE SECRET WORD WAS"}
              </div>
              <div className="text-4xl sm:text-5xl font-black text-white">
                {room.revealSummary.secretWord}
              </div>
            </div>

            {/* Spy Guess Outcome */}
            <div
              className={`p-6 rounded-3xl border-2 text-center space-y-2 ${
                room.revealSummary.spyGuessedCorrectly
                  ? "border-amber-400 bg-amber-950/35"
                  : "border-rose-500/60 bg-rose-950/35"
              }`}
            >
              <div className="text-xs font-black text-rose-200">
                🎯 {isAr ? "تخمين الجاسوس" : "SPY'S FINAL GUESS"}
              </div>
              <div className="text-3xl sm:text-4xl font-black">
                {room.revealSummary.spyGuessedWord ||
                  (isAr ? "لم يخمن في الوقت!" : "No guess in time!")}
              </div>
              <div className="text-sm font-black">
                {room.revealSummary.spyGuessedCorrectly
                  ? isAr
                    ? "🔥 أصاب السالفة! (+150 نقطة للجاسوس)"
                    : "🔥 NAILED IT! (+150 pts to Spy)"
                  : isAr
                    ? "❌ تخمين خاطئ!"
                    : "❌ Wrong guess!"}
              </div>
            </div>
          </div>

          {/* Vote Breakdown + Standings */}
          <div className="p-6 rounded-3xl border border-rose-900/60 bg-[#130D20]/90 space-y-4">
            <h3 className="font-black text-lg flex items-center gap-2 text-amber-300">
              <Trophy className="w-5 h-5" />
              {isAr ? "نقاط الجولة والترتيب الحالي" : "Round Scores & Standings"}
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {room.players.map((p, idx) => {
                const voters =
                  room.revealSummary?.voteTally.votesByTarget[p.id] || [];
                return (
                  <div
                    key={p.id}
                    className={`p-3.5 rounded-2xl border flex items-center justify-between gap-3 ${
                      p.isSpy
                        ? "border-rose-400 bg-rose-950/40"
                        : "border-slate-800 bg-[#1A122B]"
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="font-black text-slate-400 text-sm w-5">
                        #{idx + 1}
                      </span>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={resolveMediaUrl(p.avatarUrl)}
                        alt={p.displayName}
                        className="w-10 h-10 rounded-full object-cover border-2 shrink-0"
                        style={{ borderColor: p.isSpy ? "#FB7185" : p.color }}
                      />
                      <div className="min-w-0">
                        <div className="font-black text-sm truncate flex items-center gap-1.5">
                          <span>{p.displayName}</span>
                          {p.isSpy && (
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-rose-500 text-white">
                              🕵️ {isAr ? "جاسوس" : "SPY"}
                            </span>
                          )}
                        </div>
                        {voters.length > 0 && (
                          <div className="text-[10px] text-slate-400 truncate">
                            🗳️{" "}
                            {voters
                              .map((vid) => playerById.get(vid)?.displayName)
                              .filter(Boolean)
                              .join("، ")}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="text-end shrink-0">
                      <div className="font-black text-lg text-amber-300">
                        {p.totalScore}
                      </div>
                      {p.lastRoundDelta > 0 && (
                        <div className="text-[11px] font-black text-emerald-400">
                          +{p.lastRoundDelta}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="text-center">
            <button
              type="button"
              onClick={() =>
                socketRef.current?.emit("sp:start_round", {
                  roomCode: room.roomCode,
                })
              }
              className="px-10 py-4 rounded-2xl font-black text-xl inline-flex items-center gap-2 cursor-pointer shadow-xl"
              style={{
                background: "linear-gradient(135deg, #EF4444, #B91C1C)",
                color: "#fff",
              }}
            >
              <Play className="w-6 h-6 fill-current" />
              {room.currentRound >= room.settings.totalRounds
                ? isAr
                  ? "عرض منصة التتويج 🏆"
                  : "Show Final Podium 🏆"
                : isAr
                  ? "الجولة التالية ←"
                  : "Next Round →"}
            </button>
          </div>
        </main>
      )}

      {/* ==================== GAME OVER ==================== */}
      {room.phase === "GAME_OVER" && (
        <main className="flex-1 max-w-5xl w-full mx-auto p-6 flex flex-col items-center justify-center text-center space-y-6">
          <span className="px-4 py-1.5 rounded-full bg-amber-400 text-slate-950 font-black text-xs inline-flex items-center gap-1.5">
            <Crown className="w-4 h-4" />
            {isAr ? "انتهت سهرة برا السالفة!" : "SPY LOOP FINALE!"}
          </span>
          <h1 className="text-3xl sm:text-5xl font-black text-amber-300">
            🏆 {room.players[0]?.displayName}
          </h1>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 w-full items-end">
            {room.players.slice(0, 3).map((p, i) => (
              <div
                key={p.id}
                className={`p-6 rounded-3xl border-2 flex flex-col items-center gap-3 ${
                  i === 0
                    ? "border-amber-400 bg-gradient-to-b from-amber-500/25 to-[#150E24] sm:scale-105"
                    : "border-rose-900/70 bg-[#130D20]"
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
                <div className="text-3xl font-black text-amber-300">
                  {p.totalScore}{" "}
                  <span className="text-xs font-bold text-slate-300">
                    {isAr ? "نقطة" : "PTS"}
                  </span>
                </div>
              </div>
            ))}
          </div>

          {/* Special Awards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 w-full max-w-2xl">
            {topSpy && (
              <div className="p-4 rounded-2xl border border-rose-500/50 bg-rose-950/35 flex items-center gap-3">
                <span className="text-3xl">🕵️</span>
                <div className="text-start">
                  <div className="text-xs font-black text-rose-300">
                    {isAr ? "أخطر جاسوس" : "MASTER SPY"}
                  </div>
                  <div className="font-black text-base">
                    {topSpy.displayName} ({topSpy.timesWonAsSpy}{" "}
                    {isAr ? "انتصار" : "wins"})
                  </div>
                </div>
              </div>
            )}
            {topDetective && (
              <div className="p-4 rounded-2xl border border-emerald-500/50 bg-emerald-950/35 flex items-center gap-3">
                <Search className="w-8 h-8 text-emerald-400" />
                <div className="text-start">
                  <div className="text-xs font-black text-emerald-300">
                    {isAr ? "المحقق الذكي" : "TOP DETECTIVE"}
                  </div>
                  <div className="font-black text-base">
                    {topDetective.displayName} ({topDetective.timesCaughtSpy}{" "}
                    {isAr ? "كشف" : "catches"})
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="flex flex-wrap justify-center gap-4 pt-2">
            <button
              type="button"
              onClick={() =>
                socketRef.current?.emit("sp:play_again", {
                  roomCode: room.roomCode,
                })
              }
              className="px-8 py-4 rounded-2xl font-black text-lg bg-rose-600 hover:bg-rose-500 inline-flex items-center gap-2 cursor-pointer"
            >
              <RotateCcw className="w-5 h-5" />
              {isAr ? "سهرة جديدة!" : "Play Again!"}
            </button>
            <Link
              href="/arcade"
              className="px-6 py-4 rounded-2xl font-black text-sm border border-rose-800 bg-[#170F26] inline-flex items-center gap-2"
            >
              <CheckCircle2 className="w-4 h-4 text-amber-400" />
              {isAr ? "صالة الألعاب" : "Party Hub"}
            </Link>
          </div>
        </main>
      )}

      {/* Reopen QR Modal */}
      {qrOverlayOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setQrOverlayOpen(false)}
        >
          <div
            className="p-7 rounded-3xl border-2 border-rose-500 bg-[#130D20] max-w-md w-full text-center space-y-4 relative"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setQrOverlayOpen(false)}
              className="absolute top-4 end-4 p-2 rounded-xl bg-slate-800 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
            <div className="font-black text-lg text-rose-300">
              {isAr ? "امسح الـ QR لإعادة الاتصال" : "Scan QR to Join / Reconnect"}
            </div>
            <div className="p-4 bg-white rounded-2xl inline-block">
              <QRCodeSVG value={joinUrl} size={260} level="M" />
            </div>
            <div
              dir="ltr"
              className="text-3xl font-black tracking-[0.22em] text-rose-300"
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
