"use client";

import { use, useEffect, useRef, useState } from "react";
import { io, type Socket } from "socket.io-client";
import {
  Bell,
  Check,
  Eye,
  Play,
  RotateCcw,
  Send,
  Trophy,
  Wifi,
  XCircle,
} from "lucide-react";
import type {
  CreateHexLettersRoomInput,
  HexCell,
  HexTeamId,
} from "@mindloop/shared";
import { useApp } from "@/providers/AppProvider";
import { HexGridBoard } from "@/components/arcade/HexGridBoard";
import { ApiError, apiFetch, getWsUrl, resolveMediaUrl } from "@/lib/api";
import { PRESET_AVATARS } from "@/lib/presets";

interface StoredHexCreds {
  playerId: string;
  token: string;
  displayName: string;
  avatarUrl: string;
  team: HexTeamId;
  isController: boolean;
}

interface HexPlayerDTO {
  id: string;
  displayName: string;
  avatarUrl: string;
  team: HexTeamId;
  isController: boolean;
  isConnected: boolean;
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
    answerText: string;
    buzz: {
      playerId: string;
      displayName: string;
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

export default function HexLettersPhonePage({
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
  const storageKey = `mindloop_hx_${roomCode}`;

  const [creds, setCreds] = useState<StoredHexCreds | null>(null);
  const [credsChecked, setCredsChecked] = useState(false);

  const [guestName, setGuestName] = useState("");
  const [selectedAvatar, setSelectedAvatar] = useState(PRESET_AVATARS[0].url);
  const [preferredTeam, setPreferredTeam] = useState<HexTeamId>("RED");
  const [joining, setJoining] = useState(false);
  const [joinErr, setJoinErr] = useState<string | null>(null);

  const [room, setRoom] = useState<HexRoomState | null>(null);
  const [connected, setConnected] = useState(false);
  const [typedAnswer, setTypedAnswer] = useState("");
  const [feedback, setFeedback] = useState<string | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(0);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) setCreds(JSON.parse(raw) as StoredHexCreds);
    } catch {}
    setCredsChecked(true);
  }, [storageKey]);

  const performJoin = async (payload: {
    displayName?: string;
    avatarUrl?: string;
    team?: HexTeamId;
  }) => {
    setJoining(true);
    setJoinErr(null);
    try {
      const res = await apiFetch<{ join: StoredHexCreds }>(
        `/api/arcade/hex-letters/rooms/${roomCode}/join`,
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
        "hx:join_player",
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
    sock.on("hx:state", (state: HexRoomState) => {
      setRoom(state);
      if (state.phase !== "QUESTION_OPEN") {
        setTypedAnswer("");
        setFeedback(null);
      }
    });

    return () => {
      sock.disconnect();
      socketRef.current = null;
    };
  }, [creds, roomCode, storageKey]);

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
          style={{ borderColor: "var(--ml-success)" }}
        >
          <div className="text-center space-y-1">
            <span className="inline-block px-3 py-1 rounded-full text-xs font-black font-mono" style={{ backgroundColor: "var(--ml-bg-elevated)", color: "var(--ml-accent)" }}>
              🐝 {roomCode}
            </span>
            <h1 className="text-2xl font-black">
              {isAr ? "ادخل خلية الحروف!" : "Join Hex Letters!"}
            </h1>
          </div>

          <input
            required
            minLength={2}
            className="ml-input text-base font-black text-center !py-3.5"
            placeholder={isAr ? "اسمك..." : "Your nickname..."}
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
                backgroundColor:
                  preferredTeam === "RED" ? "#EF4444" : "transparent",
                color: preferredTeam === "RED" ? "#fff" : "#F87171",
              }}
            >
              🔴 {isAr ? "الأحمر" : "Red"}
            </button>
            <button
              type="button"
              onClick={() => setPreferredTeam("GREEN")}
              className="py-3 rounded-2xl font-black text-sm border-2 cursor-pointer"
              style={{
                borderColor: "#10B981",
                backgroundColor:
                  preferredTeam === "GREEN" ? "#10B981" : "transparent",
                color: preferredTeam === "GREEN" ? "#fff" : "#34D399",
              }}
            >
              🟢 {isAr ? "الأخضر" : "Green"}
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
            {joining ? "..." : isAr ? "🚀 دخول الآن!" : "🚀 Join Match!"}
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
  const myTeamColor = myTeam === "RED" ? "#EF4444" : "#10B981";
  const myTeamName =
    myTeam === "RED" ? room.settings.redTeamName : room.settings.greenTeamName;
  const isMyPickTurn = room.currentTurnTeam === myTeam;
  const isController = Boolean(me?.isController || creds.isController);
  const aq = room.activeQuestion;
  const myTeamFailed = Boolean(aq?.failedTeams.includes(myTeam));
  const myTeamHoldsBuzz = aq?.buzz?.team === myTeam;

  const submitAnswer = (e: React.FormEvent) => {
    e.preventDefault();
    if (!typedAnswer.trim()) return;
    socketRef.current?.emit(
      "hx:submit_answer",
      { roomCode, text: typedAnswer },
      (res: { ok: boolean; correct?: boolean; error?: string }) => {
        if (!res.ok) {
          setFeedback(res.error || "Failed");
        } else if (!res.correct) {
          setFeedback(isAr ? "✕ إجابة غير صحيحة!" : "✕ Not quite!");
          setTypedAnswer("");
        }
      }
    );
  };

  return (
    <div className="max-w-md mx-auto px-4 py-4 space-y-4">
      {/* Team & Player Header */}
      <div
        className="ml-card p-3.5 flex items-center justify-between gap-2 border-2"
        style={{ borderColor: myTeamColor }}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={resolveMediaUrl(me?.avatarUrl || creds.avatarUrl)}
            alt={creds.displayName}
            className="w-11 h-11 rounded-xl object-cover border-2 shrink-0"
            style={{ borderColor: myTeamColor }}
          />
          <div className="min-w-0">
            <div className="font-black text-base truncate">
              {me?.displayName || creds.displayName}
            </div>
            <div className="text-[11px] font-bold flex items-center gap-1" style={{ color: myTeamColor }}>
              <Wifi className="w-3 h-3" style={{ color: connected ? "var(--ml-success)" : "var(--ml-danger)" }} />
              {myTeamName} • {roomCode}
            </div>
          </div>
        </div>
        <div className="flex gap-2 text-xs font-black shrink-0">
          <span className="px-2.5 py-1 rounded-lg bg-red-500/20 text-red-400">🔴 {room.redCells}</span>
          <span className="px-2.5 py-1 rounded-lg bg-emerald-500/20 text-emerald-400">🟢 {room.greenCells}</span>
        </div>
      </div>

      {feedback && (
        <div className="p-3 rounded-xl text-xs font-black text-center border" style={{ borderColor: "var(--ml-accent)", color: "var(--ml-accent)" }}>
          {feedback}
        </div>
      )}

      {/* LOBBY ON PHONE (Switch team anytime + Start Match!) */}
      {room.phase === "LOBBY" && (
        <div className="ml-card p-5 space-y-4 text-center">
          <h2 className="font-black text-lg">
            {isAr ? "اختر فريقك قبل البدء" : "Pick Your Squad"}
          </h2>
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() =>
                socketRef.current?.emit("hx:switch_team", {
                  roomCode,
                  team: "RED",
                })
              }
              className="py-3.5 rounded-2xl font-black text-sm border-2 cursor-pointer"
              style={{
                borderColor: "#EF4444",
                backgroundColor: myTeam === "RED" ? "#EF4444" : "transparent",
                color: myTeam === "RED" ? "#fff" : "#F87171",
              }}
            >
              🔴 {room.settings.redTeamName}
            </button>
            <button
              type="button"
              onClick={() =>
                socketRef.current?.emit("hx:switch_team", {
                  roomCode,
                  team: "GREEN",
                })
              }
              className="py-3.5 rounded-2xl font-black text-sm border-2 cursor-pointer"
              style={{
                borderColor: "#10B981",
                backgroundColor: myTeam === "GREEN" ? "#10B981" : "transparent",
                color: myTeam === "GREEN" ? "#fff" : "#34D399",
              }}
            >
              🟢 {room.settings.greenTeamName}
            </button>
          </div>

          {isController && (
            <button
              type="button"
              onClick={() =>
                socketRef.current?.emit("hx:start_game", { roomCode })
              }
              className="ml-btn-primary w-full py-4 text-base inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <Play className="w-5 h-5" />
              {isAr ? "🐝 ابدأ المباراة على الشاشة!" : "🐝 Start Match on TV!"}
            </button>
          )}
        </div>
      )}

      {/* BOARD PHASE ON PHONE (Interactive 5x5 Honeycomb!) */}
      {room.phase === "BOARD" && (
        <div className="ml-card p-4 space-y-3 text-center">
          <div
            className="py-2 px-4 rounded-xl text-xs font-black text-white"
            style={{
              backgroundColor:
                room.currentTurnTeam === "RED" ? "#EF4444" : "#10B981",
            }}
          >
            {isMyPickTurn
              ? isAr
                ? "🎯 دور فريقك! اضغط على أي حرف غير ملوّن"
                : "🎯 Your Squad's Pick! Tap any open hex"
              : isAr
                ? `بانتظار اختيار الحرف من ${
                    room.currentTurnTeam === "RED"
                      ? room.settings.redTeamName
                      : room.settings.greenTeamName
                  }...`
                : "Waiting for opponent to pick a hex..."}
          </div>

          <HexGridBoard
            cells={room.cells}
            interactive={isMyPickTurn || isController}
            onSelectCell={(idx) =>
              socketRef.current?.emit("hx:select_cell", {
                roomCode,
                cellIndex: idx,
              })
            }
            compact
          />
        </div>
      )}

      {/* QUESTION OPEN ON PHONE */}
      {room.phase === "QUESTION_OPEN" && aq && (
        <div className="space-y-4">
          <div className="ml-card p-4 space-y-2 border-2" style={{ borderColor: "var(--ml-primary)" }}>
            <div className="flex items-center justify-between text-xs font-black">
              <span className="px-3 py-1 rounded-lg text-white" style={{ backgroundColor: "var(--ml-primary)" }}>
                {isAr ? `حرف «${aq.letter}»` : `Letter "${aq.letter}"`}
              </span>
              <span className="font-mono text-xl" style={{ color: secondsLeft <= 5 ? "var(--ml-danger)" : "var(--ml-accent)" }}>
                {secondsLeft}s
              </span>
            </div>
            <p className="font-black text-base leading-snug">{aq.questionText}</p>
            {aq.hint && (
              <p className="text-xs font-bold" style={{ color: "var(--ml-accent)" }}>
                💡 {aq.hint}
              </p>
            )}
          </div>

          {room.settings.playStyle === "BUZZER" ? (
            <div className="space-y-3">
              {!aq.buzz ? (
                <button
                  type="button"
                  disabled={myTeamFailed}
                  onClick={() =>
                    socketRef.current?.emit(
                      "hx:buzz",
                      { roomCode },
                      (res: { ok: boolean; error?: string }) => {
                        if (!res.ok && res.error) setFeedback(res.error);
                      }
                    )
                  }
                  className="w-full py-9 rounded-3xl text-2xl font-black text-white flex items-center justify-center gap-3 shadow-2xl cursor-pointer disabled:opacity-35"
                  style={{ backgroundColor: myTeamColor }}
                >
                  <Bell className="w-9 h-9" />
                  {myTeamFailed
                    ? isAr
                      ? "الفرصة للخصم الآن!"
                      : "Opponent Steal Chance!"
                    : isAr
                      ? "اضغط الجرس!"
                      : "BUZZ IN!"}
                </button>
              ) : myTeamHoldsBuzz ? (
                <div className="ml-card p-4 space-y-3 border-2" style={{ borderColor: myTeamColor }}>
                  <div className="text-center font-black text-sm" style={{ color: myTeamColor }}>
                    {isAr
                      ? "🔔 الجرس مع فريقكم! اكتب الإجابة أو جاوب شفوياً"
                      : "🔔 Your Squad Buzzed! Type or say the answer"}
                  </div>
                  <form onSubmit={submitAnswer} className="flex gap-2">
                    <input
                      autoFocus
                      className="ml-input flex-1 text-base font-bold"
                      placeholder={isAr ? `إجابة تبدأ بـ «${aq.letter}»...` : `Starts with "${aq.letter}"...`}
                      value={typedAnswer}
                      onChange={(e) => setTypedAnswer(e.target.value)}
                    />
                    <button type="submit" className="ml-btn-primary px-4 py-2.5 cursor-pointer">
                      <Send className="w-4 h-4" />
                    </button>
                  </form>
                </div>
              ) : (
                <div className="ml-card p-5 text-center space-y-2">
                  <div className="font-black text-base">
                    🔔 {aq.buzz.displayName}{" "}
                    {isAr ? "ضغط الجرس أولاً!" : "buzzed first!"}
                  </div>
                </div>
              )}

              {isController && (
                <div className="grid grid-cols-2 gap-2">
                  {aq.buzz && (
                    <button
                      type="button"
                      onClick={() =>
                        socketRef.current?.emit("hx:mark_buzz_wrong", { roomCode })
                      }
                      className="py-2.5 rounded-xl text-xs font-black text-white bg-red-500 inline-flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <XCircle className="w-4 h-4" />
                      {isAr ? "إجابة خاطئة (خطف)" : "Wrong (Steal!)"}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      socketRef.current?.emit("hx:reveal_answer", { roomCode })
                    }
                    className="ml-btn-secondary py-2.5 text-xs font-black inline-flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <Eye className="w-4 h-4" />
                    {isAr ? "كشف الإجابة" : "Reveal Answer"}
                  </button>
                </div>
              )}
            </div>
          ) : (
            <form onSubmit={submitAnswer} className="ml-card p-4 space-y-3">
              <div className="text-xs font-bold text-center" style={{ color: "var(--ml-text-muted)" }}>
                {isAr
                  ? "⚡ أسرع إجابة صحيحة تحتل الخلية فوراً!"
                  : "⚡ First correct answer claims the hex!"}
              </div>
              <div className="flex gap-2">
                <input
                  autoFocus
                  className="ml-input flex-1 text-base font-bold"
                  placeholder={isAr ? `اكتب الإجابة (${aq.letter})...` : `Type answer (${aq.letter})...`}
                  value={typedAnswer}
                  onChange={(e) => setTypedAnswer(e.target.value)}
                />
                <button type="submit" className="ml-btn-primary px-5 py-2.5 cursor-pointer">
                  <Send className="w-4 h-4" />
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      {/* ANSWER REVEAL ON PHONE */}
      {room.phase === "ANSWER_REVEAL" && aq && (
        <div className="ml-card p-5 text-center space-y-4">
          <div className="text-xs font-black" style={{ color: "var(--ml-success)" }}>
            {isAr ? "الإجابة الصحيحة" : "Correct Answer"}
          </div>
          <div className="text-2xl font-black">{aq.answerText}</div>
          {isController && (
            <div className="space-y-2 pt-2">
              <button
                type="button"
                onClick={() =>
                  socketRef.current?.emit("hx:award_cell", {
                    roomCode,
                    winnerTeam: "RED",
                  })
                }
                className="w-full py-3 rounded-xl font-black text-white bg-red-500 cursor-pointer"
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
                className="w-full py-3 rounded-xl font-black text-white bg-emerald-500 cursor-pointer"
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
                className="ml-btn-secondary w-full py-2.5 text-xs cursor-pointer"
              >
                {isAr ? "بدون فائز" : "No Winner"}
              </button>
            </div>
          )}
        </div>
      )}

      {/* GAME OVER ON PHONE */}
      {room.phase === "GAME_OVER" && room.winnerTeam && (
        <div className="ml-card p-6 text-center space-y-4">
          <Trophy className="w-14 h-14 mx-auto text-yellow-400" />
          <h2 className="text-2xl font-black">
            {isAr
              ? `الفائز: ${
                  room.winnerTeam === "RED"
                    ? room.settings.redTeamName
                    : room.settings.greenTeamName
                }!`
              : `Winner: ${
                  room.winnerTeam === "RED"
                    ? room.settings.redTeamName
                    : room.settings.greenTeamName
                }!`}
          </h2>
          {isController && (
            <button
              type="button"
              onClick={() =>
                socketRef.current?.emit("hx:play_again", { roomCode })
              }
              className="ml-btn-primary w-full py-3.5 text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              {isAr ? "مباراة جديدة!" : "Play Again!"}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
