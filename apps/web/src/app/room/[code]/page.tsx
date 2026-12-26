"use client";

import { use, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { io, type Socket } from "socket.io-client";
import {
  Bell,
  CheckCircle2,
  Flame,
  Lightbulb,
  Send,
  ShieldCheck,
  Trophy,
  Users,
  Wifi,
  Zap,
} from "lucide-react";
import { LIFELINES, type LifelineId } from "@mindloop/shared";
import {
  getCurrentTurnTeam,
  getRankings,
  type GameBoardState,
} from "@mindloop/game-engine";
import { useApp } from "@/providers/AppProvider";
import { ApiError, apiFetch, getWsUrl, resolveMediaUrl } from "@/lib/api";
import { MediaDisplay } from "@/components/game/MediaDisplay";

interface RoomParticipant {
  participantId: string;
  displayName: string;
  avatarUrl?: string | null;
  teamId: string | null;
  isHost: boolean;
  isConnected: boolean;
}

interface RoomLivePayload {
  gameId: string;
  roomCode: string;
  name: string;
  gradingMode: "HOST_MODERATED" | "AUTO_JUDGED";
  boardState: GameBoardState;
  participants: RoomParticipant[];
  buzz: {
    teamId: string;
    participantId: string;
    displayName: string;
    buzzedAt: number;
  } | null;
  submissions: Array<{
    teamId: string;
    displayName: string;
    submittedAt: number;
    isCorrect?: boolean;
    submittedText?: string;
    submittedChoiceIndex?: number;
  }>;
  timer: {
    secondsLeft: number;
    running: boolean;
    updatedAt: number;
  };
}

interface StoredCreds {
  guestToken: string;
  participantId: string;
  displayName: string;
  teamId: string | null;
}

export default function OnlinePlayerRoomPage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = use(params);
  const roomCode = code.trim().toUpperCase();
  const { locale, user, authLoading } = useApp();
  const isAr = locale === "ar";

  const socketRef = useRef<Socket | null>(null);
  const autoJoinAttemptedRef = useRef(false);
  const [creds, setCreds] = useState<StoredCreds | null>(null);
  const [credsChecked, setCredsChecked] = useState(false);
  const [guestNameInput, setGuestNameInput] = useState("");
  const [joining, setJoining] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);

  const [roomState, setRoomState] = useState<RoomLivePayload | null>(null);
  const [connected, setConnected] = useState(false);
  const [typedAnswer, setTypedAnswer] = useState("");
  const [submitFeedback, setSubmitFeedback] = useState<string | null>(null);
  const [attemptsLeft, setAttemptsLeft] = useState<number | null>(null);
  const [displaySeconds, setDisplaySeconds] = useState(0);
  const [pendingTargetLifeline, setPendingTargetLifeline] =
    useState<LifelineId | null>(null);

  // Restore saved credentials for this room if present
  useEffect(() => {
    try {
      const raw = localStorage.getItem(`mindloop_room_${roomCode}`);
      if (raw) {
        setCreds(JSON.parse(raw) as StoredCreds);
      }
    } catch {}
    setCredsChecked(true);
  }, [roomCode]);

  // DIRECT ACCOUNT AUTO-JOIN: If logged in and opened an invite link, join straight into the room with your account!
  useEffect(() => {
    if (!credsChecked || authLoading || creds || !user || autoJoinAttemptedRef.current) {
      return;
    }
    autoJoinAttemptedRef.current = true;
    setJoining(true);
    setJoinError(null);
    apiFetch<{ join: StoredCreds }>("/api/online/join", {
      method: "POST",
      body: JSON.stringify({ roomCode }),
    })
      .then((res) => {
        localStorage.setItem(`mindloop_room_${roomCode}`, JSON.stringify(res.join));
        setCreds(res.join);
      })
      .catch((err) => {
        setJoinError(err instanceof ApiError ? err.message : "Could not auto-join room");
      })
      .finally(() => setJoining(false));
  }, [credsChecked, authLoading, creds, user, roomCode]);

  // Connect Socket.IO once credentials are ready
  useEffect(() => {
    if (!creds) return;
    const sock = io(getWsUrl(), { withCredentials: true });
    socketRef.current = sock;

    sock.on("connect", () => {
      setConnected(true);
      sock.emit(
        "room:join",
        { roomCode, guestToken: creds.guestToken },
        (res: { ok: boolean; error?: string }) => {
          if (!res.ok) setJoinError(res.error || "Could not join room");
        }
      );
    });

    sock.on("disconnect", () => setConnected(false));

    sock.on("room:state", (payload: RoomLivePayload) => {
      setRoomState(payload);
      if (payload.boardState.phase !== "QUESTION_OPEN") {
        setSubmitFeedback(null);
        setTypedAnswer("");
        setAttemptsLeft(null);
      }
    });

    return () => {
      sock.disconnect();
      socketRef.current = null;
    };
  }, [creds, roomCode]);

  // Keep local displayed timer smoothly ticking in sync with server timestamp
  useEffect(() => {
    if (!roomState) return;
    const calc = () => {
      if (!roomState.timer.running) return roomState.timer.secondsLeft;
      const elapsed = Math.floor((Date.now() - roomState.timer.updatedAt) / 1000);
      return Math.max(0, roomState.timer.secondsLeft - elapsed);
    };
    setDisplaySeconds(calc());
    if (!roomState.timer.running) return;
    const h = window.setInterval(() => setDisplaySeconds(calc()), 500);
    return () => window.clearInterval(h);
  }, [roomState]);

  const handleQuickJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    setJoinError(null);
    setJoining(true);
    try {
      const res = await apiFetch<{ join: StoredCreds }>("/api/online/join", {
        method: "POST",
        body: JSON.stringify({
          roomCode,
          displayName: guestNameInput.trim(),
        }),
      });
      localStorage.setItem(`mindloop_room_${roomCode}`, JSON.stringify(res.join));
      setCreds(res.join);
    } catch (err) {
      setJoinError(err instanceof ApiError ? err.message : "Join failed");
    } finally {
      setJoining(false);
    }
  };

  // Inline Guest Join gate if opened directly via invite link without an account
  if (!creds) {
    if (authLoading || !credsChecked || (user && joining && !joinError)) {
      return (
        <div className="max-w-md mx-auto px-4 py-20 text-center space-y-3">
          <p className="font-bold" style={{ color: "var(--ml-text-muted)" }}>
            {user
              ? isAr
                ? `جاري دخول الغرفة مباشرة بحسابك (${user.firstName})...`
                : `Joining room directly as ${user.firstName}...`
              : "..."}
          </p>
        </div>
      );
    }

    return (
      <div className="max-w-md mx-auto px-4 py-14">
        <div className="ml-card p-7 space-y-5">
          <div className="text-center space-y-1.5">
            <span
              className="inline-block px-3 py-1 rounded-full text-xs font-black tracking-widest"
              style={{
                backgroundColor: "var(--ml-bg-elevated)",
                color: "var(--ml-accent)",
              }}
            >
              {roomCode}
            </span>
            <h1 className="text-2xl font-black">
              {isAr ? "أدخل اسمك للانضمام للغرفة" : "Enter Your Name to Join"}
            </h1>
            <p className="text-xs" style={{ color: "var(--ml-text-muted)" }}>
              {isAr ? "لا يلزم تسجيل حساب — تدخل مباشرة كضيف" : "No account needed — join directly as Guest"}
            </p>
          </div>
          <form onSubmit={handleQuickJoin} className="space-y-4">
            <input
              required
              className="ml-input"
              placeholder={isAr ? "اسمك الظاهر..." : "Your display name..."}
              value={guestNameInput}
              onChange={(e) => setGuestNameInput(e.target.value)}
            />
            {joinError && (
              <p className="text-xs font-bold" style={{ color: "var(--ml-danger)" }}>
                {joinError}
              </p>
            )}
            <button
              type="submit"
              disabled={joining}
              className="ml-btn-primary w-full py-3 text-sm cursor-pointer"
            >
              {joining ? "..." : isAr ? "دخول الغرفة الآن" : "Join Room Now"}
            </button>
          </form>
        </div>
      </div>
    );
  }

  if (!roomState) {
    return (
      <div className="max-w-lg mx-auto px-4 py-20 text-center space-y-3">
        <p className="font-bold" style={{ color: "var(--ml-text-muted)" }}>
          {joinError || (isAr ? "جاري الاتصال بالغرفة..." : "Connecting to room...")}
        </p>
      </div>
    );
  }

  const board = roomState.boardState;
  const me = roomState.participants.find((p) => p.participantId === creds.participantId);
  const myTeamId = me?.teamId || creds.teamId;
  const myTeam = board.teams.find((t) => t.id === myTeamId) || null;
  const currentTeam = getCurrentTurnTeam(board);
  const aq = board.activeQuestion;
  const rankings = getRankings(board);
  const choiceLetters = isAr ? ["أ", "ب", "ج", "د"] : ["A", "B", "C", "D"];

  const switchTeam = (teamId: string) => {
    socketRef.current?.emit("room:select_team", { roomCode, teamId });
  };

  const handleBuzz = () => {
    socketRef.current?.emit(
      "player:buzz",
      { roomCode },
      (res: { ok: boolean; error?: string }) => {
        if (!res.ok && res.error) setSubmitFeedback(res.error);
      }
    );
  };

  const handleAutoSubmit = (payload: {
    submittedText?: string;
    submittedChoiceIndex?: number;
  }) => {
    socketRef.current?.emit(
      "player:submit_answer",
      { roomCode, ...payload },
      (res: { ok: boolean; submitted?: boolean; attemptsLeft?: number; error?: string }) => {
        if (!res.ok) {
          setSubmitFeedback(res.error || "Failed");
        } else {
          setAttemptsLeft(res.attemptsLeft ?? 0);
          setTypedAnswer("");
          setSubmitFeedback(
            (res.attemptsLeft ?? 0) > 0
              ? isAr
                ? `تم استلام المحاولة الأولى! لديك ${res.attemptsLeft} محاولة إضافية (جوابين).`
                : `Attempt #1 received! You have ${res.attemptsLeft} attempt left (Double Answer).`
              : isAr
                ? "تم استلام إجابة فريقك النهائية! بانتظار إعلان النتيجة..."
                : "Final team answer submitted! Waiting for reveal..."
          );
        }
      }
    );
  };

  const triggerTeamLifeline = (lifelineId: LifelineId, targetTeamId?: string) => {
    if (!myTeam) return;
    const def = LIFELINES[lifelineId];
    if (def.requiresTargetTeam && !targetTeamId) {
      setPendingTargetLifeline(lifelineId);
      return;
    }
    setPendingTargetLifeline(null);
    socketRef.current?.emit(
      "game:use_lifeline",
      {
        roomCode,
        teamId: myTeam.id,
        lifelineId,
        targetTeamId,
      },
      (res: { ok: boolean; error?: string }) => {
        if (!res.ok && res.error) setSubmitFeedback(res.error);
      }
    );
  };

  return (
    <div className="max-w-5xl mx-auto px-4 py-6 space-y-5">
      {/* Online Status Header */}
      <div className="ml-card px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Wifi
            className="w-4 h-4"
            style={{ color: connected ? "var(--ml-success)" : "var(--ml-danger)" }}
          />
          <span className="font-black text-sm">{roomState.name}</span>
          <span
            className="text-xs font-mono font-bold px-2.5 py-0.5 rounded-lg"
            style={{ backgroundColor: "var(--ml-bg-elevated)", color: "var(--ml-accent)" }}
          >
            {roomCode}
          </span>
        </div>

        <div className="flex items-center gap-2 text-xs">
          <Users className="w-4 h-4" style={{ color: "var(--ml-text-muted)" }} />
          <span>{roomState.participants.filter((p) => p.isConnected).length}</span>
          <span className="font-bold px-2.5 py-1 rounded-full" style={{ backgroundColor: "var(--ml-bg-elevated)" }}>
            {creds.displayName}
          </span>
        </div>
      </div>

      {/* Team Picker + Scoreboard */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {board.teams.map((tm) => {
          const isMine = tm.id === myTeamId;
          const members = roomState.participants.filter(
            (p) => p.teamId === tm.id && !p.isHost
          );
          return (
            <button
              key={tm.id}
              type="button"
              onClick={() => switchTeam(tm.id)}
              className="ml-card p-3.5 text-start space-y-2 border-2 transition cursor-pointer"
              style={{
                borderColor: isMine ? tm.color : "var(--ml-border)",
                boxShadow: isMine ? `0 0 0 2px ${tm.color}44` : "none",
              }}
            >
              <div className="flex items-center justify-between">
                <span className="font-extrabold text-sm flex items-center gap-1.5">
                  <span
                    className="w-3 h-3 rounded-full"
                    style={{ backgroundColor: tm.color }}
                  />
                  {tm.name}
                </span>
                <span className="text-lg font-black" style={{ color: "var(--ml-accent)" }}>
                  {tm.score}
                </span>
              </div>
              <div className="flex flex-wrap gap-1 text-[10px]" style={{ color: "var(--ml-text-muted)" }}>
                {members.length === 0
                  ? isAr
                    ? "اضغط للانضمام"
                    : "Tap to join"
                  : members.map((m) => (
                      <span
                        key={m.participantId}
                        className="px-2 py-0.5 rounded-full inline-flex items-center gap-1"
                        style={{ backgroundColor: "var(--ml-bg-elevated)" }}
                      >
                        {m.avatarUrl && (
                          /* eslint-disable-next-line @next/next/no-img-element */
                          <img
                            src={resolveMediaUrl(m.avatarUrl)}
                            alt={m.displayName}
                            className="w-4 h-4 rounded-full object-cover"
                          />
                        )}
                        {m.displayName}
                      </span>
                    ))}
              </div>
            </button>
          );
        })}
      </div>

      {/* BOARD PHASE (Synced Spectator / Waiting for Host to pick tile + Shield) */}
      {board.phase === "BOARD" && (
        <div className="ml-card p-6 space-y-5 text-center">
          <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full text-sm font-black text-white" style={{ backgroundColor: currentTeam.color }}>
            {isAr ? `الدور: ${currentTeam.name}` : `Turn: ${currentTeam.name}`}
          </div>
          <p className="text-sm" style={{ color: "var(--ml-text-muted)" }}>
            {isAr
              ? "بانتظار صاحب الغرفة لاختيار السؤال التالي من اللوحة..."
              : "Waiting for host to open the next tile..."}
          </p>

          <div className="flex flex-wrap justify-center gap-2">
            {myTeam &&
              myTeam.id === currentTeam.id &&
              myTeam.lifelines.some((l) => l.id === "DOUBLE_POINTS" && !l.used) &&
              !myTeam.doublePointsActive &&
              !myTeam.pitTargetTeamId && (
                <button
                  type="button"
                  onClick={() => triggerTeamLifeline("DOUBLE_POINTS")}
                  className="ml-btn-secondary px-5 py-2.5 text-xs inline-flex items-center gap-2 cursor-pointer"
                  style={{ borderColor: "var(--ml-primary)", color: "var(--ml-primary)" }}
                >
                  <Zap className="w-4 h-4" />
                  {isAr
                    ? "تفعيل دبل النقاط (2×) قبل اختيار السؤال"
                    : "Arm Double Points (2×) Pre-Question"}
                </button>
              )}

            {myTeam?.doublePointsActive && (
              <span
                className="px-4 py-2 rounded-xl text-xs font-black inline-flex items-center gap-1.5"
                style={{
                  backgroundColor: "color-mix(in srgb, var(--ml-primary) 18%, transparent)",
                  color: "var(--ml-primary)",
                }}
              >
                <Zap className="w-4 h-4" />
                {isAr ? "⚡ دبل النقاط 2× مفعّل للسؤال القادم!" : "⚡ Double Points 2× Armed!"}
              </span>
            )}

            {myTeam &&
              myTeam.id === currentTeam.id &&
              myTeam.lifelines.some((l) => l.id === "THE_PIT" && !l.used) &&
              !myTeam.pitTargetTeamId &&
              !myTeam.doublePointsActive && (
                <button
                  type="button"
                  onClick={() => triggerTeamLifeline("THE_PIT")}
                  className="ml-btn-secondary px-5 py-2.5 text-xs inline-flex items-center gap-2 cursor-pointer"
                  style={{ borderColor: "var(--ml-danger)", color: "var(--ml-danger)" }}
                >
                  <Flame className="w-4 h-4" />
                  {isAr
                    ? "تفعيل الحفرة قبل اختيار السؤال"
                    : "Arm The Pit Pre-Question"}
                </button>
              )}

            {myTeam?.pitTargetTeamId && (
              <span
                className="px-4 py-2 rounded-xl text-xs font-black inline-flex items-center gap-1.5"
                style={{
                  backgroundColor: "color-mix(in srgb, var(--ml-danger) 18%, transparent)",
                  color: "var(--ml-danger)",
                }}
              >
                <Flame className="w-4 h-4" />
                {isAr
                  ? `🔥 الحفرة مفعّلة ضد «${board.teams.find((t) => t.id === myTeam.pitTargetTeamId)?.name || ""}»!`
                  : `🔥 The Pit Armed!`}
              </span>
            )}

            {myTeam &&
              myTeam.lifelines.some((l) => l.id === "SHIELD" && !l.used) &&
              !myTeam.shieldActive && (
                <button
                  type="button"
                  onClick={() => triggerTeamLifeline("SHIELD")}
                  className="ml-btn-secondary px-5 py-2.5 text-xs inline-flex items-center gap-2 cursor-pointer"
                  style={{ borderColor: "var(--ml-success)", color: "var(--ml-success)" }}
                >
                  <ShieldCheck className="w-4 h-4" />
                  {isAr ? "تفعيل درع الحماية قبل السؤال" : "Activate Pre-Question Shield"}
                </button>
              )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-start">
            {board.categories.map((cat) => {
              const remaining = cat.tiles.filter((t) => !t.answered).length;
              return (
                <div
                  key={cat.subCategoryId}
                  className="ml-card-elevated overflow-hidden"
                >
                  {cat.imageUrl && (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={resolveMediaUrl(cat.imageUrl)}
                      alt={isAr ? cat.nameAr : cat.nameEn}
                      className="w-full aspect-[16/9] object-cover"
                    />
                  )}
                  <div className="p-3">
                    <div className="font-bold text-sm">
                      {isAr ? cat.nameAr : cat.nameEn}
                    </div>
                    <div className="text-xs mt-1" style={{ color: "var(--ml-accent)" }}>
                      {remaining}/{cat.tiles.length} {isAr ? "متبقي" : "left"}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* QUESTION OPEN PHASE */}
      {board.phase === "QUESTION_OPEN" && aq && (
        <div className="ml-card p-6 space-y-6 border-2" style={{ borderColor: "var(--ml-primary)" }}>
          <div className="flex items-center justify-between">
            <span className="px-3 py-1 rounded-full text-xs font-extrabold" style={{ backgroundColor: "var(--ml-bg-elevated)", color: "var(--ml-primary)" }}>
              {isAr ? aq.categoryNameAr : aq.categoryNameEn} • {aq.points}
            </span>
            {board.settings.timerEnabled && (
              <span className="font-mono text-2xl font-black" style={{ color: displaySeconds <= 10 ? "var(--ml-danger)" : "var(--ml-accent)" }}>
                00:{String(displaySeconds).padStart(2, "0")}
              </span>
            )}
          </div>

          <h2 className="text-2xl sm:text-3xl font-black text-center leading-snug">
            {aq.question.questionText}
          </h2>

          <MediaDisplay
            mediaType={aq.question.questionMediaType}
            mediaUrl={aq.question.questionMediaUrl}
            alt={aq.question.questionText}
          />

          {aq.hintRevealed && aq.question.hint && (
            <div className="p-3 rounded-xl border text-center text-sm font-bold flex items-center justify-center gap-2" style={{ borderColor: "var(--ml-accent)", color: "var(--ml-accent)" }}>
              <Lightbulb className="w-4 h-4" />
              {aq.question.hint}
            </div>
          )}

          {/* MODE A: HOST_MODERATED -> BIG BUZZER */}
          {roomState.gradingMode === "HOST_MODERATED" && (
            <div className="text-center space-y-3 pt-2">
              {roomState.buzz ? (
                <div className="p-4 rounded-2xl border-2 font-black text-lg" style={{ borderColor: "var(--ml-accent)", color: "var(--ml-accent)" }}>
                  🔔 {roomState.buzz.displayName}{" "}
                  ({board.teams.find((t) => t.id === roomState.buzz?.teamId)?.name})
                </div>
              ) : (
                <button
                  type="button"
                  onClick={handleBuzz}
                  className="ml-btn-primary px-10 py-5 text-xl inline-flex items-center gap-3 cursor-pointer"
                >
                  <Bell className="w-6 h-6" />
                  {isAr ? "جرس الإجابة!" : "BUZZ IN!"}
                </button>
              )}
            </div>
          )}

          {/* MODE B: AUTO_JUDGED -> CHOICES (only when revealed!) OR TYPED SMART ANSWER */}
          {roomState.gradingMode === "AUTO_JUDGED" && (
            <div className="space-y-4 max-w-xl mx-auto">
              {aq.choicesRevealed && aq.question.choices.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {aq.question.choices.map((ch, idx) => (
                    <button
                      key={`${ch}-${idx}`}
                      type="button"
                      disabled={attemptsLeft === 0}
                      onClick={() => handleAutoSubmit({ submittedChoiceIndex: idx })}
                      className="ml-card-elevated p-3.5 text-start font-bold text-sm flex items-center gap-2.5 hover:border-[var(--ml-primary)] cursor-pointer disabled:opacity-45"
                    >
                      <span className="w-7 h-7 rounded-lg flex items-center justify-center font-black shrink-0" style={{ backgroundColor: "var(--ml-primary)", color: "var(--ml-primary-fg)" }}>
                        {choiceLetters[idx]}
                      </span>
                      <span>{ch}</span>
                    </button>
                  ))}
                </div>
              )}

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!typedAnswer.trim() || attemptsLeft === 0) return;
                  handleAutoSubmit({ submittedText: typedAnswer });
                }}
                className="flex gap-2"
              >
                <input
                  disabled={attemptsLeft === 0}
                  className="ml-input flex-1 disabled:opacity-50"
                  placeholder={isAr ? "اكتب إجابتك هنا..." : "Type your answer..."}
                  value={typedAnswer}
                  onChange={(e) => setTypedAnswer(e.target.value)}
                />
                <button
                  type="submit"
                  disabled={attemptsLeft === 0}
                  className="ml-btn-primary px-5 py-2.5 text-sm inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-45"
                >
                  <Send className="w-4 h-4" />
                  {isAr ? "إرسال" : "Send"}
                </button>
              </form>
            </div>
          )}

          {submitFeedback && (
            <p className="text-center text-sm font-bold flex items-center justify-center gap-1.5" style={{ color: "var(--ml-success)" }}>
              <CheckCircle2 className="w-4 h-4" />
              {submitFeedback}
            </p>
          )}

          {/* Player's own team during-question lifelines */}
          {myTeam &&
            myTeam.lifelines.some(
              (l) =>
                !l.used &&
                l.id !== "SHIELD" &&
                l.id !== "DOUBLE_POINTS" &&
                l.id !== "THE_PIT"
            ) && (
              <div className="flex flex-wrap justify-center gap-2 pt-3 border-t" style={{ borderColor: "var(--ml-border)" }}>
                {myTeam.lifelines
                  .filter(
                    (l) =>
                      !l.used &&
                      l.id !== "SHIELD" &&
                      l.id !== "DOUBLE_POINTS" &&
                      l.id !== "THE_PIT"
                  )
                  .map((l) => (
                    <button
                      key={l.id}
                      type="button"
                      onClick={() => triggerTeamLifeline(l.id)}
                      className="ml-btn-secondary px-3 py-1.5 text-xs cursor-pointer"
                    >
                      {isAr ? LIFELINES[l.id].nameAr : LIFELINES[l.id].nameEn}
                    </button>
                  ))}
              </div>
            )}
        </div>
      )}

      {/* ANSWER REVEAL / AWARD */}
      {(board.phase === "ANSWER_REVEAL" || board.phase === "AWARD_SELECT") && aq && (
        <div className="ml-card p-8 text-center space-y-4 border-2" style={{ borderColor: "var(--ml-success)" }}>
          <div className="text-xs font-extrabold" style={{ color: "var(--ml-success)" }}>
            {isAr ? "الإجابة الصحيحة" : "Correct Answer"}
          </div>
          <h2 className="text-3xl font-black">{aq.question.answerText}</h2>
          {aq.question.answerExplanation && (
            <p className="text-sm" style={{ color: "var(--ml-text-muted)" }}>
              {aq.question.answerExplanation}
            </p>
          )}
          {aq.question.sourceUrl && (
            <div className="flex justify-center">
              <a
                href={aq.question.sourceUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-bold border underline"
                style={{
                  backgroundColor: "var(--ml-bg-elevated)",
                  borderColor: "var(--ml-border)",
                  color: "var(--ml-accent)",
                }}
              >
                {isAr ? "التحقق من المصدر الموثّق ↗" : "Verify Source ↗"}
              </a>
            </div>
          )}
          <MediaDisplay
            mediaType={aq.question.answerMediaType}
            mediaUrl={aq.question.answerMediaUrl}
            alt={aq.question.answerText}
          />
        </div>
      )}

      {/* GAME OVER */}
      {board.phase === "GAME_OVER" && (
        <div className="ml-card p-8 text-center space-y-6">
          <Trophy className="w-12 h-12 mx-auto" style={{ color: "var(--ml-accent)" }} />
          <h2 className="text-3xl font-black">
            {isAr ? `مبروك الفوز: ${rankings[0]?.name}` : `Winner: ${rankings[0]?.name}`}
          </h2>
          <Link href="/" className="ml-btn-primary inline-block px-6 py-2.5 text-sm">
            {isAr ? "الصفحة الرئيسية" : "Back Home"}
          </Link>
        </div>
      )}

      {/* Target Team Modal for Pre-Question THE_PIT / BLOCK_OPPONENT */}
      {pendingTargetLifeline && myTeam && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75"
          onClick={() => setPendingTargetLifeline(null)}
        >
          <div
            className="ml-card p-5 max-w-xs w-full space-y-3 text-center"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="font-black text-sm">
              {isAr
                ? `اختر الخصم لـ «${LIFELINES[pendingTargetLifeline].nameAr}»`
                : `Pick Target for ${LIFELINES[pendingTargetLifeline].nameEn}`}
            </h3>
            {board.teams
              .filter((tm) => tm.id !== myTeam.id)
              .map((tm) => (
                <button
                  key={tm.id}
                  type="button"
                  onClick={() => triggerTeamLifeline(pendingTargetLifeline, tm.id)}
                  className="w-full py-3 rounded-xl font-black text-white cursor-pointer"
                  style={{ backgroundColor: tm.color }}
                >
                  {tm.name}
                </button>
              ))}
            <button
              type="button"
              onClick={() => setPendingTargetLifeline(null)}
              className="ml-btn-secondary w-full py-2 text-xs cursor-pointer"
            >
              {isAr ? "إلغاء" : "Cancel"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
