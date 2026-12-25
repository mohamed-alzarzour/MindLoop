"use client";

import { use, useEffect, useRef, useState } from "react";
import { io, type Socket } from "socket.io-client";
import {
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  Play,
  RefreshCw,
  RotateCcw,
  Send,
  SkipForward,
  Skull,
  Target,
  Trophy,
  Wifi,
} from "lucide-react";
import type {
  CodenamesClueEntry,
  CodenamesPlayerRole,
  CodenamesPublicCardRole,
  CodenamesTeam,
  CreateCodenamesRoomInput,
} from "@mindloop/shared";
import { useApp } from "@/providers/AppProvider";
import { ApiError, apiFetch, getWsUrl, resolveMediaUrl } from "@/lib/api";
import { PRESET_AVATARS } from "@/lib/presets";

interface StoredCnCreds {
  playerId: string;
  token: string;
  displayName: string;
  avatarUrl: string;
  team: CodenamesTeam;
  role: CodenamesPlayerRole;
  isController: boolean;
}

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
  role: CodenamesPublicCardRole;
}

interface CnRoomState {
  roomCode: string;
  settings: CreateCodenamesRoomInput;
  phase: "LOBBY" | "CLUE" | "GUESSING" | "GAME_OVER";
  currentTurnTeam: CodenamesTeam;
  redRemaining: number;
  blueRemaining: number;
  canSeeSecretMap: boolean;
  cards: CnCardDTO[];
  activeClue: CodenamesClueEntry | null;
  guessesRemaining: number;
  guessesMadeThisTurn?: number;
  clueHistory: CodenamesClueEntry[];
  cardVotes: Record<number, string[]>;
  lastEventMessage: string | null;
  winnerTeam: CodenamesTeam | null;
  players: CnPlayerDTO[];
  timerEndsAt?: number | null;
  serverNow?: number;
}

function secretCardClass(role: CodenamesPublicCardRole, revealed: boolean) {
  const dim = revealed ? "opacity-35 line-through" : "";
  switch (role) {
    case "RED":
      return `bg-red-600 text-white border-red-300 ${dim}`;
    case "BLUE":
      return `bg-blue-600 text-white border-blue-300 ${dim}`;
    case "ASSASSIN":
      return `bg-zinc-950 text-yellow-400 border-yellow-400 ${dim}`;
    case "NEUTRAL":
      return `bg-stone-600 text-stone-100 border-stone-400 ${dim}`;
    default:
      return "bg-[#F8F4EC] text-stone-900 border-[#D4C4A8]";
  }
}

export default function CodenamesPhonePage({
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
  const storageKey = `mindloop_cn_${roomCode}`;

  const [creds, setCreds] = useState<StoredCnCreds | null>(null);
  const [credsChecked, setCredsChecked] = useState(false);

  const [guestName, setGuestName] = useState("");
  const [selectedAvatar, setSelectedAvatar] = useState(PRESET_AVATARS[0].url);
  const [preferredTeam, setPreferredTeam] = useState<CodenamesTeam>("RED");
  const [joining, setJoining] = useState(false);
  const [joinErr, setJoinErr] = useState<string | null>(null);

  const [room, setRoom] = useState<CnRoomState | null>(null);
  const [connected, setConnected] = useState(false);

  // Spymaster clue composer
  const [clueWord, setClueWord] = useState("");
  const [clueCount, setClueCount] = useState(2);
  const [clueErr, setClueErr] = useState<string | null>(null);

  // Operative card selection before confirming reveal
  const [selectedCardIdx, setSelectedCardIdx] = useState<number | null>(null);
  const [opErr, setOpErr] = useState<string | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(0);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) setCreds(JSON.parse(raw) as StoredCnCreds);
    } catch {}
    setCredsChecked(true);
  }, [storageKey]);

  const performJoin = async (payload: {
    displayName?: string;
    avatarUrl?: string;
    team?: CodenamesTeam;
  }) => {
    setJoining(true);
    setJoinErr(null);
    try {
      const res = await apiFetch<{ join: StoredCnCreds }>(
        `/api/arcade/codenames/rooms/${roomCode}/join`,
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
    if (!credsChecked || authLoading || creds || !user || autoJoinedRef.current) {
      return;
    }
    autoJoinedRef.current = true;
    void performJoin({});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [credsChecked, authLoading, creds, user, roomCode]);

  useEffect(() => {
    if (!creds) return;
    const sock = io(getWsUrl(), { withCredentials: true });
    socketRef.current = sock;

    sock.on("connect", () => {
      setConnected(true);
      sock.emit(
        "cn:join_player",
        { roomCode, token: creds.token },
        (res: { ok: boolean; error?: string }) => {
          if (!res.ok) {
            localStorage.removeItem(storageKey);
            setCreds(null);
            autoJoinedRef.current = false;
            setJoinErr(res.error || "Session expired — please re-join");
          }
        }
      );
    });
    sock.on("disconnect", () => setConnected(false));
    sock.on("cn:state", (state: CnRoomState) => {
      setRoom(state);
      if (state.phase !== "GUESSING") {
        setSelectedCardIdx(null);
      }
    });

    return () => {
      sock.disconnect();
      socketRef.current = null;
    };
  }, [creds, roomCode, storageKey]);

  // Synced turn countdown timer
  useEffect(() => {
    if (!room?.timerEndsAt || !room.serverNow) {
      setSecondsLeft(0);
      return;
    }
    const offset = Date.now() - room.serverNow;
    const endsLocal = room.timerEndsAt + offset;
    const tick = () => {
      setSecondsLeft(Math.max(0, Math.ceil((endsLocal - Date.now()) / 1000)));
    };
    tick();
    const h = window.setInterval(tick, 300);
    return () => window.clearInterval(h);
  }, [room]);

  if (!creds) {
    if (authLoading || !credsChecked || (user && joining && !joinErr)) {
      return (
        <div className="min-h-screen flex items-center justify-center p-6 text-center font-bold" style={{ color: "var(--ml-text-muted)" }}>
          {user
            ? isAr
              ? `جاري الدخول مباشرة بحسابك (${user.firstName})...`
              : `Joining directly as ${user.firstName}...`
            : "..."}
        </div>
      );
    }

    return (
      <div className="ml-arena-bg min-h-screen flex items-center justify-center p-4">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void performJoin({
              displayName: guestName.trim(),
              avatarUrl: selectedAvatar,
              team: preferredTeam,
            });
          }}
          className="ml-card p-6 max-w-md w-full space-y-5 border-2 ml-pop-in"
          style={{ borderColor: "#3B82F6" }}
        >
          <div className="text-center space-y-1">
            <span className="inline-block px-3 py-1 rounded-full text-xs font-black font-mono" style={{ backgroundColor: "var(--ml-bg-elevated)", color: "var(--ml-accent)" }}>
              🕵️‍♂️ {roomCode}
            </span>
            <h1 className="text-2xl font-black">
              {isAr ? "ادخل مهمة كود نيمز!" : "Join Codenames Live!"}
            </h1>
          </div>

          <input
            required
            minLength={2}
            className="ml-input text-base font-black text-center !py-3.5"
            placeholder={isAr ? "اسمك السري..." : "Your agent name..."}
            value={guestName}
            onChange={(e) => setGuestName(e.target.value)}
          />

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => setPreferredTeam("RED")}
              className="py-3 rounded-2xl font-black text-sm border-2 cursor-pointer"
              style={{
                borderColor: "#EF4444",
                backgroundColor: preferredTeam === "RED" ? "#EF4444" : "transparent",
                color: preferredTeam === "RED" ? "#fff" : "#F87171",
              }}
            >
              🔴 {isAr ? "الأحمر" : "Red"}
            </button>
            <button
              type="button"
              onClick={() => setPreferredTeam("BLUE")}
              className="py-3 rounded-2xl font-black text-sm border-2 cursor-pointer"
              style={{
                borderColor: "#3B82F6",
                backgroundColor: preferredTeam === "BLUE" ? "#3B82F6" : "transparent",
                color: preferredTeam === "BLUE" ? "#fff" : "#60A5FA",
              }}
            >
              🔵 {isAr ? "الأزرق" : "Blue"}
            </button>
          </div>

          <div className="grid grid-cols-4 gap-2">
            {PRESET_AVATARS.map((av) => {
              const active = selectedAvatar === av.url;
              return (
                <button
                  key={av.id}
                  type="button"
                  onClick={() => setSelectedAvatar(av.url)}
                  className="relative p-1 rounded-2xl border-2 cursor-pointer"
                  style={{
                    borderColor: active ? "var(--ml-primary)" : "var(--ml-border)",
                  }}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={av.url}
                    alt={av.labelAr}
                    className="w-full aspect-square rounded-xl object-cover"
                  />
                  {active && (
                    <span className="absolute -top-1 -end-1 w-5 h-5 rounded-full flex items-center justify-center bg-[var(--ml-primary)] text-white">
                      <Check className="w-3 h-3" />
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {joinErr && (
            <p className="text-xs font-bold text-center" style={{ color: "var(--ml-danger)" }}>
              {joinErr}
            </p>
          )}

          <button type="submit" disabled={joining} className="ml-btn-primary w-full py-4 text-base cursor-pointer">
            {joining ? "..." : isAr ? "🚀 دخول المهمة!" : "🚀 Join Mission!"}
          </button>
        </form>
      </div>
    );
  }

  if (!room) {
    return (
      <div className="min-h-screen flex items-center justify-center font-bold" style={{ color: "var(--ml-text-muted)" }}>
        {isAr ? "جاري الاتصال..." : "Connecting..."}
      </div>
    );
  }

  const me = room.players.find((p) => p.id === creds.playerId);
  const myTeam = me?.team || creds.team;
  const myRole = me?.role || creds.role;
  const myColor = myTeam === "RED" ? "#EF4444" : "#3B82F6";
  const myTeamName =
    myTeam === "RED" ? room.settings.redTeamName : room.settings.blueTeamName;
  const isMyTeamTurn = room.currentTurnTeam === myTeam;
  const isSpymaster = myRole === "SPYMASTER";
  const isController = Boolean(me?.isController || creds.isController);
  const connectedTeamOperatives = room.players.filter(
    (p) => p.team === myTeam && p.role === "OPERATIVE" && p.isConnected
  ).length;
  const teamSpymaster = room.players.find(
    (p) => p.team === myTeam && p.role === "SPYMASTER"
  );
  const spymasterOffline = Boolean(!teamSpymaster || !teamSpymaster.isConnected);
  const soleSpymasterCanGuess = isSpymaster && connectedTeamOperatives === 0;

  const handleSendClue = (e: React.FormEvent) => {
    e.preventDefault();
    setClueErr(null);
    socketRef.current?.emit(
      "cn:give_clue",
      { roomCode, word: clueWord.trim(), count: clueCount },
      (res: { ok: boolean; error?: string }) => {
        if (!res.ok) {
          setClueErr(res.error || "Invalid clue");
        } else {
          setClueWord("");
        }
      }
    );
  };

  const handleConfirmReveal = (idx: number) => {
    setOpErr(null);
    socketRef.current?.emit(
      "cn:reveal_card",
      { roomCode, cardIndex: idx },
      (res: { ok: boolean; error?: string }) => {
        if (!res.ok) setOpErr(res.error || "Failed");
        setSelectedCardIdx(null);
      }
    );
  };

  const selectedCard =
    selectedCardIdx !== null ? room.cards[selectedCardIdx] : null;

  return (
    <div className="max-w-lg mx-auto px-3 py-4 space-y-3.5">
      {/* Agent Header */}
      <div
        className="ml-card p-3.5 flex items-center justify-between gap-2 border-2"
        style={{ borderColor: myColor }}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={resolveMediaUrl(me?.avatarUrl || creds.avatarUrl)}
            alt={creds.displayName}
            className="w-11 h-11 rounded-xl object-cover border-2 shrink-0"
            style={{ borderColor: myColor }}
          />
          <div className="min-w-0">
            <div className="font-black text-base truncate">
              {me?.displayName || creds.displayName}
            </div>
            <div className="text-[11px] font-black flex items-center gap-1.5" style={{ color: myColor }}>
              <Wifi className="w-3 h-3" style={{ color: connected ? "var(--ml-success)" : "var(--ml-danger)" }} />
              {myTeamName} •{" "}
              {isSpymaster
                ? isAr
                  ? "🕵️‍♂️ القائد"
                  : "🕵️‍♂️ Spymaster"
                : isAr
                  ? "🎯 عميل"
                  : "🎯 Operative"}
            </div>
          </div>
        </div>
        <div className="flex gap-1.5 text-xs font-black shrink-0 items-center">
          {room.timerEndsAt && secondsLeft > 0 && (
            <span
              className="px-2 py-1 rounded-lg font-mono"
              style={{
                backgroundColor: "var(--ml-bg-elevated)",
                color: secondsLeft <= 15 ? "var(--ml-danger)" : "var(--ml-accent)",
              }}
            >
              ⏱ {secondsLeft}s
            </span>
          )}
          <span className="px-2 py-1 rounded-lg bg-red-500/20 text-red-400">🔴 {room.redRemaining}</span>
          <span className="px-2 py-1 rounded-lg bg-blue-500/20 text-blue-400">🔵 {room.blueRemaining}</span>
        </div>
      </div>

      {/* ==================== LOBBY: PICK TEAM + SPYMASTER/OPERATIVE ==================== */}
      {room.phase === "LOBBY" && (
        <div className="ml-card p-5 space-y-4 text-center">
          <h2 className="font-black text-lg">
            {isAr ? "اختر فريقك ودورك في المهمة" : "Choose Your Team & Role"}
          </h2>

          <div className="grid grid-cols-2 gap-2.5">
            {(
              [
                {
                  team: "RED" as const,
                  role: "SPYMASTER" as const,
                  label: isAr ? "🔴 قائد الأحمر" : "🔴 Red Spymaster",
                  sub: isAr ? "يرى الخريطة السرية" : "Sees Secret Map",
                },
                {
                  team: "BLUE" as const,
                  role: "SPYMASTER" as const,
                  label: isAr ? "🔵 قائد الأزرق" : "🔵 Blue Spymaster",
                  sub: isAr ? "يرى الخريطة السرية" : "Sees Secret Map",
                },
                {
                  team: "RED" as const,
                  role: "OPERATIVE" as const,
                  label: isAr ? "🔴 عميل أحمر" : "🔴 Red Operative",
                  sub: isAr ? "يخمن الكلمات" : "Guesses Words",
                },
                {
                  team: "BLUE" as const,
                  role: "OPERATIVE" as const,
                  label: isAr ? "🔵 عميل أزرق" : "🔵 Blue Operative",
                  sub: isAr ? "يخمن الكلمات" : "Guesses Words",
                },
              ] as const
            ).map((opt) => {
              const active = myTeam === opt.team && myRole === opt.role;
              const col = opt.team === "RED" ? "#EF4444" : "#3B82F6";
              return (
                <button
                  key={`${opt.team}-${opt.role}`}
                  type="button"
                  onClick={() =>
                    socketRef.current?.emit("cn:set_role", {
                      roomCode,
                      team: opt.team,
                      role: opt.role,
                    })
                  }
                  className="p-3.5 rounded-2xl border-2 text-center space-y-1 cursor-pointer transition"
                  style={{
                    borderColor: active ? col : "var(--ml-border)",
                    backgroundColor: active ? `${col}26` : "var(--ml-bg-elevated)",
                  }}
                >
                  <div className="font-black text-sm">{opt.label}</div>
                  <div className="text-[10px]" style={{ color: "var(--ml-text-muted)" }}>
                    {opt.sub}
                  </div>
                </button>
              );
            })}
          </div>

          {isController && (
            <button
              type="button"
              onClick={() =>
                socketRef.current?.emit("cn:start_game", { roomCode })
              }
              className="ml-btn-primary w-full py-4 text-base inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <Play className="w-5 h-5" />
              {isAr ? "🕵️‍♂️ ابدأ المهمة على الشاشة!" : "🕵️‍♂️ Start Mission on TV!"}
            </button>
          )}
        </div>
      )}

      {/* ==================== ACTIVE GAME: SPYMASTER SECRET VIEW ==================== */}
      {room.phase !== "LOBBY" && room.phase !== "GAME_OVER" && isSpymaster && (
        <div className="space-y-3.5">
          {/* Anti-Peek Warning */}
          <div className="px-3.5 py-2 rounded-xl border text-xs font-black flex items-center justify-center gap-2 bg-amber-500/15 border-amber-500/50 text-amber-300">
            <EyeOff className="w-4 h-4 shrink-0" />
            {isAr
              ? "خريطة القائد السرية — لا تُرِ شاشة جوالك لأحد!"
              : "SECRET SPYMASTER KEYCARD — Keep your screen hidden!"}
          </div>

          {/* Clue Composer (when it's THIS Spymaster's turn!) */}
          {room.phase === "CLUE" && isMyTeamTurn ? (
            <form
              onSubmit={handleSendClue}
              className="ml-card p-4 space-y-3 border-2"
              style={{ borderColor: myColor }}
            >
              <div className="text-xs font-black" style={{ color: myColor }}>
                {isAr
                  ? "🎯 دورك كقائد! أرسل كلمة تلميح واحدة + عدد البطاقات:"
                  : "🎯 Your turn, Spymaster! Send 1 clue word + count:"}
              </div>
              <div className="flex gap-2">
                <input
                  required
                  className="ml-input flex-1 text-base font-black"
                  placeholder={isAr ? "كلمة واحدة فقط..." : "One clue word..."}
                  value={clueWord}
                  onChange={(e) => setClueWord(e.target.value)}
                />
                <button
                  type="submit"
                  className="ml-btn-primary px-5 py-2.5 text-sm inline-flex items-center gap-1 cursor-pointer"
                >
                  <Send className="w-4 h-4" />
                  {isAr ? "إرسال" : "Send"}
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {[1, 2, 3, 4, 5, 6, 7, 8, 9, 0].map((num) => (
                  <button
                    key={num}
                    type="button"
                    onClick={() => setClueCount(num)}
                    className="w-9 h-9 rounded-xl font-black text-xs border cursor-pointer"
                    style={{
                      backgroundColor:
                        clueCount === num ? myColor : "var(--ml-bg-elevated)",
                      borderColor:
                        clueCount === num ? myColor : "var(--ml-border)",
                      color: clueCount === num ? "#fff" : "var(--ml-text)",
                    }}
                  >
                    {num === 0 ? "∞" : num}
                  </button>
                ))}
              </div>
              {clueErr && (
                <p className="text-xs font-bold" style={{ color: "var(--ml-danger)" }}>
                  {clueErr}
                </p>
              )}
            </form>
          ) : (
            <div className="ml-card p-3.5 text-center text-xs font-black">
              {room.phase === "GUESSING" && room.activeClue
                ? isAr
                  ? `التلميح الحالي: «${room.activeClue.word}» (${room.activeClue.count === 0 ? "∞" : room.activeClue.count}) — العملاء يخمنون الآن!`
                  : `Active clue: "${room.activeClue.word}" (${room.activeClue.count === 0 ? "∞" : room.activeClue.count}) — Operatives guessing!`
                : isAr
                  ? "بانتظار قائد الفريق الآخر يرسل تلميحه..."
                  : "Waiting for the other Spymaster's clue..."}
            </div>
          )}

          {/* SECRET 5x5 KEYCARD GRID (ONLY SPYMASTERS SEE THIS!) */}
          {soleSpymasterCanGuess && room.phase === "GUESSING" && isMyTeamTurn && (
            <div className="p-2.5 rounded-xl border text-xs font-bold text-center" style={{ borderColor: "var(--ml-accent)", color: "var(--ml-accent)" }}>
              {isAr
                ? "لا يوجد عملاء متصلون في فريقك — يمكنك الضغط على البطاقات مباشرة للكشف بالنيابة عنهم."
                : "No online operatives on your team — tap any card below to reveal on their behalf."}
            </div>
          )}

          <div className="grid grid-cols-5 gap-1.5">
            {room.cards.map((card) => {
              const canRevealAsSolo =
                soleSpymasterCanGuess &&
                room.phase === "GUESSING" &&
                isMyTeamTurn &&
                !card.revealed;
              return (
                <button
                  key={card.index}
                  type="button"
                  disabled={!canRevealAsSolo}
                  onClick={() => {
                    if (canRevealAsSolo) handleConfirmReveal(card.index);
                  }}
                  className={`rounded-xl border-2 p-1.5 min-h-[56px] flex flex-col items-center justify-center text-center text-[11px] font-black leading-tight ${secretCardClass(
                    card.role,
                    card.revealed
                  )} ${canRevealAsSolo ? "cursor-pointer hover:scale-[1.03]" : "cursor-default"}`}
                >
                  {card.role === "ASSASSIN" && <Skull className="w-3.5 h-3.5 mb-0.5" />}
                  <span className="break-words">{card.word}</span>
                </button>
              );
            })}
          </div>

          {soleSpymasterCanGuess && room.phase === "GUESSING" && isMyTeamTurn && (
            <button
              type="button"
              disabled={(room.guessesMadeThisTurn ?? 0) < 1}
              onClick={() => socketRef.current?.emit("cn:end_turn", { roomCode })}
              className="ml-btn-secondary w-full py-2.5 text-xs font-black inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-40"
            >
              <SkipForward className="w-4 h-4" />
              {isAr ? "إنهاء الدور الآن" : "End Turn Now"}
            </button>
          )}

          <div className="flex flex-wrap justify-center gap-2 text-[10px] font-bold">
            <span className="px-2 py-0.5 rounded bg-red-600 text-white">🔴 {room.settings.redTeamName}</span>
            <span className="px-2 py-0.5 rounded bg-blue-600 text-white">🔵 {room.settings.blueTeamName}</span>
            <span className="px-2 py-0.5 rounded bg-stone-600 text-white">⬜ {isAr ? "محايد" : "Neutral"}</span>
            <span className="px-2 py-0.5 rounded bg-zinc-950 text-yellow-400 border border-yellow-400">☠️ {isAr ? "القاتل" : "Assassin"}</span>
          </div>
        </div>
      )}

      {/* ==================== ACTIVE GAME: OPERATIVE VIEW ==================== */}
      {room.phase !== "LOBBY" && room.phase !== "GAME_OVER" && !isSpymaster && (
        <div className="space-y-3.5">
          {/* Emergency Spymaster Handoff if Spymaster disconnected mid-game */}
          {spymasterOffline && (
            <div className="ml-card p-3 border-2 flex items-center justify-between gap-2" style={{ borderColor: "var(--ml-accent)" }}>
              <span className="text-xs font-bold">
                {isAr
                  ? "⚠️ قائد فريقكم غير متصل حالياً!"
                  : "⚠️ Your team's Spymaster is offline!"}
              </span>
              <button
                type="button"
                onClick={() =>
                  socketRef.current?.emit(
                    "cn:claim_spymaster",
                    { roomCode },
                    (res: { ok: boolean; error?: string }) => {
                      if (!res.ok && res.error) setOpErr(res.error);
                    }
                  )
                }
                className="ml-btn-primary px-3 py-1.5 text-xs shrink-0 cursor-pointer"
              >
                {isAr ? "استلام دور القائد" : "Claim Spymaster"}
              </button>
            </div>
          )}

          {/* Active Clue Banner */}
          <div
            className="ml-card p-3.5 text-center border-2"
            style={{
              borderColor:
                room.currentTurnTeam === "RED" ? "#EF4444" : "#3B82F6",
            }}
          >
            {room.phase === "CLUE" ? (
              <div className="text-xs font-black">
                {isMyTeamTurn
                  ? isAr
                    ? "🕵️‍♂️ قائد فريقكم يفكّر في التلميح الآن..."
                    : "🕵️‍♂️ Your Spymaster is crafting a clue..."
                  : isAr
                    ? "دور الفريق الآخر — راقبوا التلفزيون!"
                    : "Opponent's turn — watch the TV!"}
              </div>
            ) : (
              room.activeClue && (
                <div className="space-y-1">
                  <div className="text-2xl font-black text-yellow-300">
                    «{room.activeClue.word}» —{" "}
                    {room.activeClue.count === 0 ? "∞" : room.activeClue.count}
                  </div>
                  <div className="text-[11px] font-bold" style={{ color: "var(--ml-text-muted)" }}>
                    {isMyTeamTurn
                      ? isAr
                        ? `اضغطوا على البطاقة للتصويت أو الكشف (متبقي: ${room.guessesRemaining >= 50 ? "∞" : room.guessesRemaining})`
                        : `Tap a card to vote or reveal (${room.guessesRemaining >= 50 ? "∞" : room.guessesRemaining} left)`
                      : isAr
                        ? "الفريق الآخر يخمن الآن..."
                        : "Opponents are guessing..."}
                  </div>
                </div>
              )
            )}
          </div>

          {opErr && (
            <p className="text-xs font-bold text-center" style={{ color: "var(--ml-danger)" }}>
              {opErr}
            </p>
          )}

          {/* Confirm Reveal Action Bar when Operative taps a card */}
          {room.phase === "GUESSING" && isMyTeamTurn && selectedCard && !selectedCard.revealed && (
            <div className="ml-card p-3 border-2 flex items-center justify-between gap-2 ml-pop-in" style={{ borderColor: "var(--ml-accent)" }}>
              <span className="font-black text-sm">
                «{selectedCard.word}»
              </span>
              <button
                type="button"
                onClick={() => handleConfirmReveal(selectedCard.index)}
                className="ml-btn-primary px-4 py-2 text-xs inline-flex items-center gap-1.5 cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                {isAr ? "تأكيد كشف البطاقة!" : "Confirm Reveal!"}
              </button>
            </div>
          )}

          {/* 5x5 PUBLIC OPERATIVE GRID (NO SECRET COLORS!) */}
          <div className="grid grid-cols-5 gap-1.5">
            {room.cards.map((card) => {
              const isSelected = selectedCardIdx === card.index;
              const votes = (room.cardVotes[card.index] || []).length;
              const canTap =
                room.phase === "GUESSING" && isMyTeamTurn && !card.revealed;

              return (
                <button
                  key={card.index}
                  type="button"
                  disabled={!canTap}
                  onClick={() => {
                    setSelectedCardIdx(card.index);
                    socketRef.current?.emit("cn:toggle_vote", {
                      roomCode,
                      cardIndex: card.index,
                    });
                  }}
                  className={`relative rounded-xl border-2 p-1.5 min-h-[58px] flex flex-col items-center justify-center text-center text-[11px] font-black leading-tight transition ${
                    card.revealed
                      ? secretCardClass(card.role, false)
                      : "bg-[#F8F4EC] text-stone-900 border-[#D4C4A8]"
                  } ${isSelected ? "ring-2 ring-yellow-400 scale-[1.03]" : ""} ${
                    canTap ? "cursor-pointer" : "cursor-default"
                  }`}
                >
                  {card.revealed && card.role === "ASSASSIN" && (
                    <Skull className="w-3.5 h-3.5 mb-0.5" />
                  )}
                  <span className="break-words">{card.word}</span>
                  {!card.revealed && votes > 0 && (
                    <span className="absolute -top-1.5 -end-1.5 w-4 h-4 rounded-full text-[9px] font-black text-white flex items-center justify-center" style={{ backgroundColor: myColor }}>
                      {votes}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* End Turn Button (requires at least 1 guess per official Codenames rules) */}
          {room.phase === "GUESSING" && isMyTeamTurn && (
            <button
              type="button"
              disabled={(room.guessesMadeThisTurn ?? 0) < 1}
              onClick={() =>
                socketRef.current?.emit("cn:end_turn", { roomCode })
              }
              className="ml-btn-secondary w-full py-3 text-xs font-black inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-40"
            >
              <SkipForward className="w-4 h-4" />
              {(room.guessesMadeThisTurn ?? 0) < 1
                ? isAr
                  ? "يجب تخمين بطاقة واحدة على الأقل قبل إنهاء الدور"
                  : "Make at least 1 guess before ending turn"
                : isAr
                  ? "إنهاء الدور الآن"
                  : "End Turn Now"}
            </button>
          )}
        </div>
      )}

      {/* ==================== GAME OVER ON PHONE ==================== */}
      {room.phase === "GAME_OVER" && room.winnerTeam && (
        <div className="ml-card p-6 text-center space-y-4">
          <Trophy className="w-14 h-14 mx-auto text-yellow-400" />
          <h2 className="text-2xl font-black">
            {isAr
              ? `الفائز: ${
                  room.winnerTeam === "RED"
                    ? room.settings.redTeamName
                    : room.settings.blueTeamName
                }!`
              : `Winner: ${
                  room.winnerTeam === "RED"
                    ? room.settings.redTeamName
                    : room.settings.blueTeamName
                }!`}
          </h2>
          {isController && (
            <div className="space-y-2">
              <button
                type="button"
                onClick={() =>
                  socketRef.current?.emit("cn:play_again", {
                    roomCode,
                    swapSpymasters: false,
                  })
                }
                className="ml-btn-primary w-full py-3 text-sm inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                {isAr ? "لوحة جديدة (نفس القادة)" : "New Board (Same Spymasters)"}
              </button>
              <button
                type="button"
                onClick={() =>
                  socketRef.current?.emit("cn:play_again", {
                    roomCode,
                    swapSpymasters: true,
                  })
                }
                className="ml-btn-secondary w-full py-3 text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className="w-4 h-4" />
                {isAr ? "تبديل القادة + لوحة جديدة" : "Rotate Spymasters + New Board"}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
