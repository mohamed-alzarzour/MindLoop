"use client";

import { use, useEffect, useRef, useState } from "react";
import { io, type Socket } from "socket.io-client";
import {
  Bell,
  CheckCircle2,
  Flame,
  Gamepad2,
  Rocket,
  Send,
  ShieldCheck,
  Sparkles,
  Trophy,
  Wifi,
  Zap,
} from "lucide-react";
import { LIFELINES, type LifelineId } from "@mindloop/shared";
import {
  canTeamPickCategory,
  getCurrentTurnTeam,
  getRankings,
  type GameBoardState,
} from "@mindloop/game-engine";
import { useApp } from "@/providers/AppProvider";
import { ApiError, apiFetch, getWsUrl } from "@/lib/api";

interface PairedCreds {
  participantId: string;
  guestToken: string;
  teamId: string;
  teamName: string;
  teamColor: string;
}

interface ControllerRoomState {
  gameId: string;
  roomCode: string;
  name: string;
  gradingMode: "HOST_MODERATED" | "AUTO_JUDGED";
  tvMatchStarted: boolean;
  connectedTeamIds: string[];
  boardState: GameBoardState;
  buzz: { teamId: string; displayName: string } | null;
  submissions: Array<{ teamId: string; isCorrect?: boolean }>;
}

export default function TeamPhoneControllerPage({
  params,
}: {
  params: Promise<{ code: string; teamId: string }>;
}) {
  const { code, teamId } = use(params);
  const roomCode = code.trim().toUpperCase();
  const { locale } = useApp();
  const isAr = locale === "ar";

  const socketRef = useRef<Socket | null>(null);
  const [creds, setCreds] = useState<PairedCreds | null>(null);
  const [room, setRoom] = useState<ControllerRoomState | null>(null);
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [typedAnswer, setTypedAnswer] = useState("");
  const [attemptsLeft, setAttemptsLeft] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [pendingTargetLifeline, setPendingTargetLifeline] =
    useState<LifelineId | null>(null);

  // Auto-pair phone exclusively to THIS team upon scanning the QR code!
  const pairFresh = () => {
    const key = `mindloop_ctrl_${roomCode}_${teamId}`;
    apiFetch<{ controller: PairedCreds }>("/api/online/pair-team", {
      method: "POST",
      body: JSON.stringify({ roomCode, teamId }),
    })
      .then((res) => {
        localStorage.setItem(key, JSON.stringify(res.controller));
        setError(null);
        setCreds(res.controller);
      })
      .catch((err) => {
        setError(err instanceof ApiError ? err.message : "Could not pair phone");
      });
  };

  useEffect(() => {
    const key = `mindloop_ctrl_${roomCode}_${teamId}`;
    const stored = localStorage.getItem(key);
    if (stored) {
      try {
        setCreds(JSON.parse(stored) as PairedCreds);
        return;
      } catch {}
    }
    pairFresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roomCode, teamId]);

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
          if (!res.ok) {
            // Auto-heal stale token on reconnect (e.g. if phone left browser and rescanned QR!)
            localStorage.removeItem(`mindloop_ctrl_${roomCode}_${teamId}`);
            pairFresh();
          }
        }
      );
    });
    sock.on("disconnect", () => setConnected(false));
    sock.on("room:state", (payload: ControllerRoomState) => {
      setRoom(payload);
      if (payload.boardState.phase !== "QUESTION_OPEN") {
        setTypedAnswer("");
        setFeedback(null);
        setAttemptsLeft(null);
      }
    });

    return () => {
      sock.disconnect();
      socketRef.current = null;
    };
  }, [creds, roomCode]);

  const sendCtrl = (action: Record<string, unknown>) => {
    socketRef.current?.emit(
      "controller:action",
      { roomCode, ...action },
      (res: { ok: boolean; error?: string }) => {
        if (!res.ok && res.error) setFeedback(res.error);
      }
    );
  };

  const useOwnLifeline = (lifelineId: LifelineId, targetTeamId?: string) => {
    if (!creds) return;
    const def = LIFELINES[lifelineId];
    if (def.requiresTargetTeam && !targetTeamId) {
      setPendingTargetLifeline(lifelineId);
      return;
    }
    setPendingTargetLifeline(null);
    socketRef.current?.emit(
      "game:use_lifeline",
      { roomCode, teamId: creds.teamId, lifelineId, targetTeamId },
      (res: { ok: boolean; error?: string }) => {
        setFeedback(
          res.ok
            ? isAr
              ? `✓ تم تفعيل ${def.nameAr}!`
              : `✓ ${def.nameEn} activated!`
            : res.error || "Failed"
        );
      }
    );
  };

  const submitAnswer = (payload: {
    submittedText?: string;
    submittedChoiceIndex?: number;
  }) => {
    socketRef.current?.emit(
      "player:submit_answer",
      { roomCode, ...payload },
      (res: { ok: boolean; submitted?: boolean; attemptsLeft?: number; error?: string }) => {
        if (!res.ok) {
          setFeedback(res.error || "Failed");
        } else {
          setAttemptsLeft(res.attemptsLeft ?? 0);
          setTypedAnswer("");
          setFeedback(
            (res.attemptsLeft ?? 0) > 0
              ? isAr
                ? `✓ تم استلام المحاولة الأولى! لديك ${res.attemptsLeft} محاولة إضافية (جوابين)!`
                : `✓ Attempt #1 received! ${res.attemptsLeft} extra attempt left (Double Answer)!`
              : isAr
                ? "✓ تم إرسال إجابة فريقك للشاشة!"
                : "✓ Final answer sent to TV!"
          );
        }
      }
    );
  };

  if (error) {
    return (
      <div className="max-w-md mx-auto p-6 text-center">
        <div className="ml-card p-6 font-bold" style={{ color: "var(--ml-danger)" }}>
          {error}
        </div>
      </div>
    );
  }

  if (!creds || !room) {
    return (
      <div className="max-w-md mx-auto p-12 text-center font-bold" style={{ color: "var(--ml-text-muted)" }}>
        {isAr ? "جاري ربط جوال الفريق بالشاشة..." : "Pairing team phone controller..."}
      </div>
    );
  }

  const board = room.boardState;
  const myTeam = board.teams.find((t) => t.id === creds.teamId);
  const currentTurnTeam = getCurrentTurnTeam(board);
  const isMyTurn = currentTurnTeam.id === creds.teamId;
  const aq = board.activeQuestion;
  const mySubmitted = room.submissions.some((s) => s.teamId === creds.teamId);
  const mySubmissionsExhausted =
    attemptsLeft === 0 ||
    (mySubmitted && attemptsLeft === null && aq?.doubleAnswerTeamId !== creds.teamId);
  const choiceLetters = isAr ? ["أ", "ب", "ج", "د"] : ["A", "B", "C", "D"];

  return (
    <div className="max-w-md mx-auto px-4 py-5 space-y-4">
      {/* Team Controller Header Bar */}
      <div
        className="ml-card p-4 flex items-center justify-between border-2"
        style={{
          borderColor: myTeam?.color || creds.teamColor,
          background: `linear-gradient(120deg, ${myTeam?.color || creds.teamColor}26, var(--ml-surface))`,
        }}
      >
        <div>
          <div className="text-[11px] font-bold flex items-center gap-1.5" style={{ color: "var(--ml-text-muted)" }}>
            <Wifi
              className="w-3.5 h-3.5"
              style={{ color: connected ? "var(--ml-success)" : "var(--ml-danger)" }}
            />
            {isAr ? "جوال تحكم الفريق" : "Team Controller"} • {roomCode}
          </div>
          <div className="text-xl font-black">{myTeam?.name || creds.teamName}</div>
        </div>
        <div className="text-end">
          <div className="text-[10px] font-bold" style={{ color: "var(--ml-text-muted)" }}>
            {isAr ? "نقاطكم" : "SCORE"}
          </div>
          <div className="text-2xl font-black" style={{ color: "var(--ml-accent)" }}>
            {myTeam?.score ?? 0}
          </div>
        </div>
      </div>

      {feedback && (
        <div className="p-3 rounded-xl text-xs font-extrabold text-center border" style={{ borderColor: "var(--ml-accent)", color: "var(--ml-accent)", backgroundColor: "var(--ml-surface)" }}>
          {feedback}
        </div>
      )}

      {/* PRE-MATCH LOBBY ON PHONE */}
      {!room.tvMatchStarted && (
        <div className="ml-card p-6 text-center space-y-5">
          <Gamepad2 className="w-12 h-12 mx-auto" style={{ color: myTeam?.color }} />
          <div className="space-y-1">
            <h1 className="text-xl font-black">
              {isAr ? "تم ربط جوالكم بنجاح!" : "Phone Paired Successfully!"}
            </h1>
            <p className="text-xs" style={{ color: "var(--ml-text-muted)" }}>
              {isAr
                ? `الفرق المتصلة: ${room.connectedTeamIds.length} / ${board.teams.length}`
                : `Teams paired: ${room.connectedTeamIds.length} / ${board.teams.length}`}
            </p>
          </div>
          <button
            type="button"
            onClick={() => sendCtrl({ type: "START_MATCH" })}
            className="ml-btn-primary w-full py-4 text-base inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <Rocket className="w-5 h-5" />
            {isAr ? "ابدأ المباراة على الشاشة!" : "Start Match on TV!"}
          </button>
        </div>
      )}

      {/* BOARD PHASE ON PHONE */}
      {room.tvMatchStarted && board.phase === "BOARD" && (
        <div className="space-y-4">
          {/* Pre-question DOUBLE POINTS (2x) — ONLY on your turn BEFORE choosing a tile (mutually exclusive with THE_PIT)! */}
          {isMyTurn &&
            myTeam &&
            myTeam.lifelines.some(
              (l) => l.id === "DOUBLE_POINTS" && !l.used
            ) &&
            !myTeam.doublePointsActive &&
            !myTeam.pitTargetTeamId && (
              <button
                type="button"
                onClick={() => useOwnLifeline("DOUBLE_POINTS")}
                className="w-full py-3.5 rounded-2xl text-xs font-black border-2 inline-flex items-center justify-center gap-2 cursor-pointer"
                style={{
                  borderColor: "var(--ml-primary)",
                  color: "var(--ml-primary)",
                  backgroundColor:
                    "color-mix(in srgb, var(--ml-primary) 14%, transparent)",
                }}
              >
                <Zap className="w-4 h-4" />
                {isAr
                  ? "⚡ فعّل دبل النقاط (2×) قبل اختيار السؤال (ضربة حظ!)"
                  : "⚡ Arm Double Points (2×) Before Picking a Tile!"}
              </button>
            )}

          {myTeam?.doublePointsActive && (
            <div
              className="w-full py-3 px-4 rounded-2xl text-xs font-black text-center border-2 flex items-center justify-center gap-2"
              style={{
                borderColor: "var(--ml-primary)",
                color: "var(--ml-primary)",
                backgroundColor:
                  "color-mix(in srgb, var(--ml-primary) 20%, transparent)",
              }}
            >
              <Zap className="w-4 h-4" />
              {isAr
                ? "⚡ دبل النقاط 2× مفعّل! اختاروا السؤال الآن!"
                : "⚡ Double Points 2× Armed! Pick Your Tile Now!"}
            </div>
          )}

          {/* Pre-question THE PIT — ONLY on your turn BEFORE choosing a tile (mutually exclusive with DOUBLE_POINTS)! */}
          {isMyTurn &&
            myTeam &&
            myTeam.lifelines.some((l) => l.id === "THE_PIT" && !l.used) &&
            !myTeam.pitTargetTeamId &&
            !myTeam.doublePointsActive && (
              <button
                type="button"
                onClick={() => useOwnLifeline("THE_PIT")}
                className="w-full py-3.5 rounded-2xl text-xs font-black border-2 inline-flex items-center justify-center gap-2 cursor-pointer"
                style={{
                  borderColor: "var(--ml-danger)",
                  color: "var(--ml-danger)",
                  backgroundColor:
                    "color-mix(in srgb, var(--ml-danger) 14%, transparent)",
                }}
              >
                <Flame className="w-4 h-4" />
                {isAr
                  ? "🔥 فعّل الحفرة قبل اختيار السؤال (اختر خصمك!)"
                  : "🔥 Arm The Pit Before Picking a Tile!"}
              </button>
            )}

          {myTeam?.pitTargetTeamId && (
            <div
              className="w-full py-3 px-4 rounded-2xl text-xs font-black text-center border-2 flex items-center justify-center gap-2"
              style={{
                borderColor: "var(--ml-danger)",
                color: "var(--ml-danger)",
                backgroundColor:
                  "color-mix(in srgb, var(--ml-danger) 20%, transparent)",
              }}
            >
              <Flame className="w-4 h-4" />
              {isAr
                ? `🔥 الحفرة مفعّلة ضد «${board.teams.find((t) => t.id === myTeam.pitTargetTeamId)?.name || ""}»! اختاروا السؤال الآن!`
                : `🔥 The Pit armed against ${board.teams.find((t) => t.id === myTeam.pitTargetTeamId)?.name || ""}! Pick your tile!`}
            </div>
          )}

          {/* Pre-question SHIELD button for THIS team ONLY */}
          {myTeam &&
            myTeam.lifelines.some((l) => l.id === "SHIELD" && !l.used) &&
            !myTeam.shieldActive && (
              <button
                type="button"
                onClick={() => useOwnLifeline("SHIELD")}
                className="w-full py-3 rounded-2xl text-xs font-black border-2 inline-flex items-center justify-center gap-2 cursor-pointer"
                style={{
                  borderColor: "var(--ml-success)",
                  color: "var(--ml-success)",
                  backgroundColor: "color-mix(in srgb, var(--ml-success) 12%, transparent)",
                }}
              >
                <ShieldCheck className="w-4 h-4" />
                {isAr ? "فعّل درع الحماية قبل فتح السؤال" : "Activate Pre-Question Shield"}
              </button>
            )}

          {isMyTurn ? (
            <div className="space-y-3">
              <div className="p-3 rounded-xl text-center text-sm font-black text-white" style={{ backgroundColor: myTeam?.color }}>
                {isAr ? "🎯 دوركم! اختاروا السؤال من جوالكم" : "🎯 Your Turn! Pick a Tile"}
              </div>

              {board.categories.map((cat) => {
                const allowed = canTeamPickCategory(
                  board,
                  creds.teamId,
                  cat.subCategoryId
                );
                if (!allowed) return null;
                return (
                  <div key={cat.subCategoryId} className="ml-card p-3.5 space-y-2.5">
                    <div className="font-black text-sm">
                      {isAr ? cat.nameAr : cat.nameEn}
                    </div>
                    <div className="grid grid-cols-5 gap-1.5">
                      {cat.tiles.map((tile) => (
                        <button
                          key={tile.tileId}
                          type="button"
                          disabled={tile.answered}
                          onClick={() =>
                            sendCtrl({ type: "SELECT_TILE", tileId: tile.tileId })
                          }
                          className="py-2.5 rounded-xl text-xs font-black border cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
                          style={{
                            backgroundColor: tile.answered
                              ? "transparent"
                              : "var(--ml-bg-elevated)",
                            borderColor: "var(--ml-border)",
                            color: "var(--ml-primary)",
                          }}
                        >
                          {tile.answered ? "✓" : tile.points}
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="ml-card p-8 text-center space-y-2">
              <Sparkles className="w-10 h-10 mx-auto" style={{ color: currentTurnTeam.color }} />
              <div className="font-black text-base">
                {isAr
                  ? `بانتظار «${currentTurnTeam.name}» لاختيار السؤال...`
                  : `Waiting for ${currentTurnTeam.name} to pick a tile...`}
              </div>
              <p className="text-xs" style={{ color: "var(--ml-text-muted)" }}>
                {isAr ? "شاهدوا اللوحة على الشاشة الكبيرة" : "Watch the Big TV Screen"}
              </p>
            </div>
          )}
        </div>
      )}

      {/* QUESTION OPEN ON PHONE */}
      {room.tvMatchStarted && board.phase === "QUESTION_OPEN" && aq && (
        <div className="space-y-4">
          <div className="ml-card p-5 space-y-3 border-2" style={{ borderColor: "var(--ml-primary)" }}>
            <div className="flex items-center justify-between text-xs font-black">
              <span style={{ color: "var(--ml-primary)" }}>
                {isAr ? aq.categoryNameAr : aq.categoryNameEn}
              </span>
              <div className="flex items-center gap-1.5">
                {aq.doublePointsTeamId === creds.teamId && (
                  <span
                    className="px-2 py-0.5 rounded-lg text-[10px] font-black text-white inline-flex items-center gap-0.5"
                    style={{ backgroundColor: "var(--ml-primary)" }}
                  >
                    <Zap className="w-3 h-3" /> 2×
                  </span>
                )}
                <span style={{ color: "var(--ml-accent)" }}>{aq.points}</span>
              </div>
            </div>
            <p className="font-black text-base leading-snug">
              {aq.question.questionText}
            </p>
          </div>

          {/* MY TEAM'S EXCLUSIVE DURING-QUESTION POWER-UPS (SHIELD, DOUBLE_POINTS & THE_PIT are pre-question only!) */}
          {myTeam &&
            myTeam.lifelines.some(
              (l) =>
                !l.used &&
                l.id !== "SHIELD" &&
                l.id !== "DOUBLE_POINTS" &&
                l.id !== "THE_PIT"
            ) && (
              <div className="ml-card p-4 space-y-2">
                <div className="text-xs font-black" style={{ color: "var(--ml-text-muted)" }}>
                  {isAr ? "وسائل مساعدة فريقكم:" : "Your Squad Power-Ups:"}
                </div>
                <div className="flex flex-wrap gap-2">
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
                        onClick={() => useOwnLifeline(l.id)}
                        className="px-3 py-2 rounded-xl text-xs font-black border cursor-pointer"
                        style={{
                          backgroundColor: `${myTeam.color}20`,
                          borderColor: myTeam.color,
                        }}
                      >
                        {isAr ? LIFELINES[l.id].nameAr : LIFELINES[l.id].nameEn}
                      </button>
                    ))}
                </div>
              </div>
            )}

          {/* ANSWER CONTROLS */}
          {room.gradingMode === "AUTO_JUDGED" ? (
            <div className="ml-card p-4 space-y-3">
              {mySubmissionsExhausted ? (
                <div className="text-center py-3 space-y-3">
                  <div className="font-black text-sm flex items-center justify-center gap-1.5" style={{ color: "var(--ml-success)" }}>
                    <CheckCircle2 className="w-5 h-5" />
                    {isAr ? "تم إرسال إجابتكم!" : "Answer Submitted!"}
                  </div>
                  <button
                    type="button"
                    onClick={() => sendCtrl({ type: "REVEAL_ANSWER" })}
                    className="ml-btn-secondary w-full py-2.5 text-xs cursor-pointer"
                  >
                    {isAr ? "كشف الإجابة على الشاشة الآن" : "Reveal Answer on TV Now"}
                  </button>
                </div>
              ) : (
                <>
                  {aq.choicesRevealed && aq.question.choices.length > 0 && (
                    <div className="grid grid-cols-1 gap-2">
                      {aq.question.choices.map((ch, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() =>
                            submitAnswer({ submittedChoiceIndex: idx })
                          }
                          className="ml-card-elevated p-3.5 text-start font-bold text-sm flex items-center gap-2.5 cursor-pointer hover:border-[var(--ml-primary)]"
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
                      if (!typedAnswer.trim()) return;
                      submitAnswer({ submittedText: typedAnswer });
                    }}
                    className="flex gap-2"
                  >
                    <input
                      className="ml-input flex-1 text-sm"
                      placeholder={isAr ? "اكتب الإجابة..." : "Type answer..."}
                      value={typedAnswer}
                      onChange={(e) => setTypedAnswer(e.target.value)}
                    />
                    <button type="submit" className="ml-btn-primary px-4 py-2.5 text-sm cursor-pointer">
                      <Send className="w-4 h-4" />
                    </button>
                  </form>
                </>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              <button
                type="button"
                disabled={Boolean(room.buzz)}
                onClick={() =>
                  socketRef.current?.emit("player:buzz", { roomCode })
                }
                className="ml-btn-primary w-full py-7 text-2xl inline-flex items-center justify-center gap-3 cursor-pointer"
              >
                <Bell className="w-8 h-8" />
                {room.buzz
                  ? isAr
                    ? "تم ضغط الجرس!"
                    : "BUZZ LOCKED!"
                  : isAr
                    ? "اضغط الجرس!"
                    : "BUZZ IN!"}
              </button>
              <button
                type="button"
                onClick={() => sendCtrl({ type: "REVEAL_ANSWER" })}
                className="ml-btn-secondary w-full py-3 text-xs cursor-pointer"
              >
                {isAr ? "كشف الإجابة على الشاشة" : "Reveal Answer on TV"}
              </button>
            </div>
          )}
        </div>
      )}

      {/* ANSWER REVEAL / AWARD CONTROLS ON PHONE (Zero Laptop Touching!) */}
      {room.tvMatchStarted &&
        (board.phase === "ANSWER_REVEAL" || board.phase === "AWARD_SELECT") &&
        aq && (
          <div className="ml-card p-5 space-y-4 text-center">
            <div className="text-xs font-black" style={{ color: "var(--ml-success)" }}>
              {isAr ? "الإجابة الصحيحة" : "Correct Answer"}
            </div>
            <div className="text-2xl font-black">{aq.question.answerText}</div>
            {aq.question.answerExplanation && (
              <p className="text-xs" style={{ color: "var(--ml-text-muted)" }}>
                {aq.question.answerExplanation}
              </p>
            )}
            {aq.question.sourceUrl && (
              <div className="flex justify-center">
                <a
                  href={aq.question.sourceUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold border underline"
                  style={{
                    backgroundColor: "var(--ml-bg-elevated)",
                    borderColor: "var(--ml-border)",
                    color: "var(--ml-accent)",
                  }}
                >
                  {isAr ? "عرض المصدر الموثّق ↗" : "Open Verified Source ↗"}
                </a>
              </div>
            )}

            {room.gradingMode === "AUTO_JUDGED" ? (
              <button
                type="button"
                onClick={() => sendCtrl({ type: "AUTO_RESOLVE" })}
                className="ml-btn-primary w-full py-3.5 text-sm cursor-pointer"
              >
                {isAr
                  ? "⚡ احتساب النقاط والرجوع للوحة"
                  : "⚡ Auto-Score & Next Turn"}
              </button>
            ) : (
              <div className="space-y-2">
                <div className="text-xs font-bold" style={{ color: "var(--ml-text-muted)" }}>
                  {isAr ? "أي فريق جاوب صح؟" : "Which team scored?"}
                </div>
                {board.teams.map((tm) => (
                  <button
                    key={tm.id}
                    type="button"
                    onClick={() =>
                      sendCtrl({ type: "AWARD_QUESTION", winnerTeamId: tm.id })
                    }
                    className="w-full py-3 rounded-xl font-black text-white cursor-pointer"
                    style={{ backgroundColor: tm.color }}
                  >
                    {tm.name}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() =>
                    sendCtrl({ type: "AWARD_QUESTION", winnerTeamId: null })
                  }
                  className="ml-btn-secondary w-full py-2.5 text-xs cursor-pointer"
                >
                  {isAr ? "ولا أحد" : "Nobody"}
                </button>
              </div>
            )}
          </div>
        )}

      {/* GAME OVER ON PHONE */}
      {board.phase === "GAME_OVER" && (
        <div className="ml-card p-6 text-center space-y-3">
          <Trophy className="w-12 h-12 mx-auto" style={{ color: "var(--ml-accent)" }} />
          <div className="text-xl font-black">
            {isAr
              ? `الفائز: ${getRankings(board)[0]?.name}`
              : `Winner: ${getRankings(board)[0]?.name}`}
          </div>
        </div>
      )}

      {/* Target Team Modal for THE_PIT / BLOCK_OPPONENT */}
      {pendingTargetLifeline && (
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
              .filter((t) => t.id !== creds.teamId)
              .map((tm) => (
                <button
                  key={tm.id}
                  type="button"
                  onClick={() => useOwnLifeline(pendingTargetLifeline, tm.id)}
                  className="w-full py-3 rounded-xl font-black text-white cursor-pointer"
                  style={{ backgroundColor: tm.color }}
                >
                  {tm.name}
                </button>
              ))}
          </div>
        </div>
      )}
    </div>
  );
}
