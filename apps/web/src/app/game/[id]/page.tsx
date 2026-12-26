"use client";

import { use, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { io, type Socket } from "socket.io-client";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Bell,
  Check,
  Copy,
  ExternalLink,
  Flag,
  Flame,
  LayoutGrid,
  Lightbulb,
  Pause,
  Play,
  RotateCcw,
  Save,
  ShieldCheck,
  Trophy,
  Users,
  Wifi,
  Zap,
} from "lucide-react";
import { LIFELINES, type LifelineId } from "@mindloop/shared";
import {
  EXTRA_TIME_BONUS_SECONDS,
  GameEngineError,
  activatePreQuestionLifeline,
  activateQuestionLifeline,
  adjustScoreManual,
  awardQuestion,
  backToAnswer,
  backToQuestion,
  canTeamPickCategory,
  endGameEarly,
  getCurrentTurnTeam,
  getRankings,
  openAwardSelect,
  revealAnswer,
  selectTile,
  type GameBoardState,
} from "@mindloop/game-engine";
import { useApp } from "@/providers/AppProvider";
import { ApiError, apiFetch, getWsUrl, resolveMediaUrl } from "@/lib/api";
import { MediaDisplay } from "@/components/game/MediaDisplay";
import { ReportQuestionModal } from "@/components/game/ReportQuestionModal";
import { TeamScoreDock } from "@/components/game/TeamScoreDock";

interface LoadedGameResponse {
  game: {
    id: string;
    name: string;
    mode: "SHARED_SCREEN" | "ONLINE";
    gradingMode: "HOST_MODERATED" | "AUTO_JUDGED";
    roomCode: string | null;
    status: string;
    boardState: GameBoardState;
  };
}

interface OnlineBuzz {
  teamId: string;
  displayName: string;
}

interface OnlineSubmission {
  teamId: string;
  displayName: string;
  isCorrect?: boolean;
  submittedText?: string;
}

export default function LiveGameArenaPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const router = useRouter();
  const { locale, user } = useApp();
  const isAr = locale === "ar";

  const socketRef = useRef<Socket | null>(null);
  const [gameName, setGameName] = useState("");
  const [gameMode, setGameMode] = useState<"SHARED_SCREEN" | "ONLINE">("SHARED_SCREEN");
  const [gradingMode, setGradingMode] = useState<"HOST_MODERATED" | "AUTO_JUDGED">("HOST_MODERATED");
  const [roomCode, setRoomCode] = useState<string | null>(null);
  const [onlinePlayersCount, setOnlinePlayersCount] = useState(0);
  const [liveBuzz, setLiveBuzz] = useState<OnlineBuzz | null>(null);
  const [liveSubmissions, setLiveSubmissions] = useState<OnlineSubmission[]>([]);
  const [copiedCode, setCopiedCode] = useState(false);

  const [board, setBoard] = useState<GameBoardState | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Countdown timer state for active question
  const [secondsLeft, setSecondsLeft] = useState(45);
  const [timerRunning, setTimerRunning] = useState(false);

  // Target opponent modal for THE_PIT & BLOCK_OPPONENT
  const [pendingTargetAction, setPendingTargetAction] = useState<{
    teamId: string;
    lifelineId: LifelineId;
  } | null>(null);

  // Report modal on Answer Reveal
  const [reportOpen, setReportOpen] = useState(false);

  useEffect(() => {
    apiFetch<LoadedGameResponse>(`/api/games/${id}`)
      .then((res) => {
        setGameName(res.game.name);
        setGameMode(res.game.mode);
        setGradingMode(res.game.gradingMode);
        setRoomCode(res.game.roomCode);
        setBoard(res.game.boardState);
        setSecondsLeft(res.game.boardState.settings.timerSeconds);
      })
      .catch((err) => {
        setLoadError(
          err instanceof ApiError ? err.message : "Could not load game"
        );
      })
      .finally(() => setLoading(false));
  }, [id]);

  // Connect Host Socket.IO when mode === "ONLINE"
  useEffect(() => {
    if (gameMode !== "ONLINE" || !roomCode || !user) return;
    const sock = io(getWsUrl(), { withCredentials: true });
    socketRef.current = sock;

    sock.on("connect", () => {
      sock.emit("room:join", { roomCode, hostUserId: user.id });
    });

    sock.on(
      "room:state",
      (payload: {
        boardState: GameBoardState;
        participants: Array<{ isConnected: boolean; isHost: boolean }>;
        buzz: OnlineBuzz | null;
        submissions: OnlineSubmission[];
      }) => {
        setBoard(payload.boardState);
        setOnlinePlayersCount(
          payload.participants.filter((p) => p.isConnected && !p.isHost).length
        );
        setLiveBuzz(payload.buzz);
        setLiveSubmissions(payload.submissions);
      }
    );

    return () => {
      sock.disconnect();
      socketRef.current = null;
    };
  }, [gameMode, roomCode, user]);

  // Countdown tick
  useEffect(() => {
    if (!timerRunning || !board || board.phase !== "QUESTION_OPEN") return;
    if (secondsLeft <= 0) {
      setTimerRunning(false);
      return;
    }
    const handle = window.setInterval(() => {
      setSecondsLeft((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(handle);
  }, [timerRunning, secondsLeft, board]);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 3500);
  }, []);

  const persistState = useCallback(
    async (
      nextBoard: GameBoardState,
      explicitStatus?: "IN_PROGRESS" | "PAUSED" | "FINISHED"
    ) => {
      try {
        await apiFetch(`/api/games/${id}/state`, {
          method: "PATCH",
          body: JSON.stringify({
            boardState: nextBoard,
            status: explicitStatus,
          }),
        });
      } catch {
        // Keep playing locally; user can retry save
      }
    },
    [id]
  );

  const commitTransition = useCallback(
    (
      fn: (curr: GameBoardState) => GameBoardState,
      opts?: {
        explicitStatus?: "IN_PROGRESS" | "PAUSED" | "FINISHED";
        toastMessage?: string;
        resetTimer?: boolean;
      }
    ) => {
      if (!board) return;
      try {
        const next = fn(board);
        setBoard(next);
        if (opts?.resetTimer) {
          setSecondsLeft(next.settings.timerSeconds);
          setTimerRunning(next.settings.timerEnabled);
        }
        if (opts?.toastMessage) showToast(opts.toastMessage);
        void persistState(next, opts?.explicitStatus);
      } catch (err) {
        if (err instanceof GameEngineError) {
          showToast(err.message);
        }
      }
    },
    [board, persistState, showToast]
  );

  const emitHost = useCallback(
    (action: Record<string, unknown>) => {
      if (gameMode === "ONLINE" && roomCode && socketRef.current) {
        socketRef.current.emit("host:action", { roomCode, ...action });
        return true;
      }
      return false;
    },
    [gameMode, roomCode]
  );

  if (loading) {
    return (
      <div className="max-w-5xl mx-auto px-4 py-20 text-center" style={{ color: "var(--ml-text-muted)" }}>
        {isAr ? "جاري تحميل ساحة اللعب..." : "Loading game arena..."}
      </div>
    );
  }

  if (loadError || !board) {
    return (
      <div className="max-w-md mx-auto px-4 py-20 text-center">
        <div className="ml-card p-8 space-y-4">
          <p className="font-bold" style={{ color: "var(--ml-danger)" }}>
            {loadError || "Game not found"}
          </p>
          <Link href="/my-games" className="ml-btn-primary inline-block px-5 py-2.5 text-sm">
            {isAr ? "العودة لألعابي" : "Back to My Games"}
          </Link>
        </div>
      </div>
    );
  }

  const currentTeam = getCurrentTurnTeam(board);
  const aq = board.activeQuestion;
  const rankings = getRankings(board);

  const handleTriggerLifeline = (teamId: string, lifelineId: LifelineId) => {
    const def = LIFELINES[lifelineId];
    if (def.requiresTargetTeam) {
      setPendingTargetAction({ teamId, lifelineId });
      return;
    }

    if (
      board.phase === "BOARD" &&
      (lifelineId === "SHIELD" || lifelineId === "DOUBLE_POINTS")
    ) {
      if (gameMode === "ONLINE" && roomCode && socketRef.current) {
        socketRef.current.emit("game:use_lifeline", { roomCode, teamId, lifelineId });
        return;
      }
      commitTransition(
        (s) => activatePreQuestionLifeline(s, teamId, lifelineId),
        {
          toastMessage:
            lifelineId === "SHIELD"
              ? isAr
                ? "🛡️ تم تفعيل درع الحماية للسؤال القادم!"
                : "🛡️ Shield activated for the upcoming question!"
              : isAr
                ? "⚡ تم تفعيل دبل النقاط (2×) — اختر سؤالك الآن!"
                : "⚡ Double Points (2×) armed — pick your question now!",
        }
      );
      return;
    }

    if (gameMode === "ONLINE" && roomCode && socketRef.current) {
      socketRef.current.emit("game:use_lifeline", { roomCode, teamId, lifelineId });
      if (lifelineId === "EXTRA_TIME") {
        setSecondsLeft((prev) => prev + EXTRA_TIME_BONUS_SECONDS);
      }
      return;
    }

    commitTransition((s) => activateQuestionLifeline(s, teamId, lifelineId), {
      toastMessage: isAr
        ? `تم تفعيل وسيلة: ${def.nameAr}`
        : `Activated lifeline: ${def.nameEn}`,
    });

    if (lifelineId === "EXTRA_TIME") {
      setSecondsLeft((prev) => prev + EXTRA_TIME_BONUS_SECONDS);
    }
  };

  const handleConfirmTarget = (targetTeamId: string) => {
    if (!pendingTargetAction) return;
    const { teamId, lifelineId } = pendingTargetAction;
    const def = LIFELINES[lifelineId];
    setPendingTargetAction(null);
    if (gameMode === "ONLINE" && roomCode && socketRef.current) {
      socketRef.current.emit("game:use_lifeline", {
        roomCode,
        teamId,
        lifelineId,
        targetTeamId,
      });
      return;
    }
    if (board.phase === "BOARD" && lifelineId === "THE_PIT") {
      const targetName =
        board.teams.find((t) => t.id === targetTeamId)?.name || "";
      commitTransition(
        (s) => activatePreQuestionLifeline(s, teamId, "THE_PIT", targetTeamId),
        {
          toastMessage: isAr
            ? `🔥 تم تفعيل الحفرة ضد ${targetName} — اختر سؤالك الآن!`
            : `🔥 The Pit armed against ${targetName} — pick your question now!`,
        }
      );
      return;
    }
    commitTransition(
      (s) => activateQuestionLifeline(s, teamId, lifelineId, targetTeamId),
      {
        toastMessage: isAr
          ? `تم تفعيل ${def.nameAr}!`
          : `${def.nameEn} activated!`,
      }
    );
  };

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  };

  const choiceLetters = isAr ? ["أ", "ب", "ج", "د"] : ["A", "B", "C", "D"];

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-6 py-4 space-y-5">
      {/* ================= TOP GAME HEADER (gamepage.png) ================= */}
      <div className="ml-card px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          {board.phase !== "GAME_OVER" && (
            <div
              className="px-4 py-1.5 rounded-full text-xs sm:text-sm font-black flex items-center gap-2 text-white shadow-sm"
              style={{ backgroundColor: currentTeam.color }}
            >
              <span>
                {isAr ? `الدور: ${currentTeam.name}` : `Turn: ${currentTeam.name}`}
              </span>
            </div>
          )}
          <h1 className="font-extrabold text-sm sm:text-base truncate max-w-[200px] sm:max-w-xs">
            {gameName}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {board.phase !== "BOARD" && board.phase !== "GAME_OVER" && (
            <button
              type="button"
              onClick={() => {
                setTimerRunning(false);
                setBoard((curr) =>
                  curr ? { ...curr, phase: "BOARD", activeQuestion: null } : curr
                );
              }}
              className="ml-btn-secondary px-3 py-1.5 text-xs inline-flex items-center gap-1.5 cursor-pointer"
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              {isAr ? "الرجوع للوحة" : "Back to Board"}
            </button>
          )}

          {board.phase !== "GAME_OVER" && (
            <>
              <button
                type="button"
                onClick={async () => {
                  await persistState(board, "PAUSED");
                  router.push("/my-games");
                }}
                className="ml-btn-secondary px-3 py-1.5 text-xs inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" style={{ color: "var(--ml-accent)" }} />
                {isAr ? "حفظ وخروج" : "Save & Pause"}
              </button>

              <button
                type="button"
                onClick={() => {
                  setTimerRunning(false);
                  if (!emitHost({ type: "END_GAME" })) {
                    commitTransition((s) => endGameEarly(s), {
                      explicitStatus: "FINISHED",
                    });
                  }
                }}
                className="px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer"
                style={{
                  borderColor: "color-mix(in srgb, var(--ml-danger) 45%, transparent)",
                  color: "var(--ml-danger)",
                }}
              >
                {isAr ? "إنهاء اللعبة" : "End Game"}
              </button>
            </>
          )}
        </div>
      </div>

      {/* Online Room Invite Banner (when mode === ONLINE) */}
      {gameMode === "ONLINE" && roomCode && (
        <div
          className="ml-card px-4 py-3 flex flex-wrap items-center justify-between gap-3 border-2"
          style={{ borderColor: "var(--ml-accent)" }}
        >
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <span className="inline-flex items-center gap-1.5 font-extrabold" style={{ color: "var(--ml-success)" }}>
              <Wifi className="w-4 h-4" />
              {isAr ? "غرفة أونلاين مباشرة" : "Live Online Room"}
            </span>
            <span className="font-mono text-base font-black px-3 py-0.5 rounded-lg" style={{ backgroundColor: "var(--ml-bg-elevated)", color: "var(--ml-accent)" }}>
              {roomCode}
            </span>
            <span className="inline-flex items-center gap-1 font-bold" style={{ color: "var(--ml-text-muted)" }}>
              <Users className="w-3.5 h-3.5" />
              {onlinePlayersCount} {isAr ? "لاعب متصل" : "connected"}
            </span>
            <span className="px-2 py-0.5 rounded-md font-bold" style={{ backgroundColor: "var(--ml-bg-elevated)" }}>
              {gradingMode === "AUTO_JUDGED"
                ? isAr
                  ? "تصحيح تلقائي"
                  : "Auto-Judged"
                : isAr
                  ? "تحكيم الهوست + جرس"
                  : "Host + Buzzer"}
            </span>
          </div>

          <button
            type="button"
            onClick={() => {
              const link = `${window.location.origin}/room/${roomCode}`;
              void navigator.clipboard.writeText(link);
              setCopiedCode(true);
              window.setTimeout(() => setCopiedCode(false), 2000);
            }}
            className="ml-btn-secondary px-3 py-1.5 text-xs inline-flex items-center gap-1.5 cursor-pointer"
          >
            {copiedCode ? <Check className="w-3.5 h-3.5" style={{ color: "var(--ml-success)" }} /> : <Copy className="w-3.5 h-3.5" />}
            {copiedCode
              ? isAr
                ? "تم نسخ رابط الدعوة!"
                : "Invite Link Copied!"
              : isAr
                ? "نسخ رابط دعوة اللاعبين"
                : "Copy Player Invite Link"}
          </button>
        </div>
      )}

      {/* Live Toast Notification */}
      {toast && (
        <div
          className="px-4 py-2.5 rounded-xl text-xs font-extrabold text-center border"
          style={{
            backgroundColor: "color-mix(in srgb, var(--ml-primary) 16%, transparent)",
            borderColor: "var(--ml-primary)",
            color: "var(--ml-text)",
          }}
        >
          {toast}
        </div>
      )}

      {/* ================= VIEW 1: GAME BOARD (gamepage.png) ================= */}
      {board.phase === "BOARD" && (
        <div className="space-y-6">
          {/* Category Grid with Left & Right flanking 100/200/400/600/800 buttons */}
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
            {board.categories.map((cat) => {
              const allowed = canTeamPickCategory(
                board,
                currentTeam.id,
                cat.subCategoryId
              );
              const leftTiles = cat.tiles.filter((t) => t.side === "LEFT");
              const rightTiles = cat.tiles.filter((t) => t.side === "RIGHT");
              const ownerTeam = board.teams.find((t) => t.id === cat.ownerTeamId);

              return (
                <div
                  key={cat.subCategoryId}
                  className="ml-card p-3.5 transition-opacity"
                  style={{ opacity: allowed ? 1 : 0.45 }}
                >
                  <div className="flex items-stretch gap-2.5">
                    {/* LEFT TIER COLUMN */}
                    <div className="flex flex-col justify-between gap-1.5 w-16 shrink-0">
                      {leftTiles.map((tile) => (
                        <button
                          key={tile.tileId}
                          type="button"
                          disabled={tile.answered || !allowed}
                          onClick={() => {
                            if (emitHost({ type: "SELECT_TILE", tileId: tile.tileId })) {
                              setSecondsLeft(board.settings.timerSeconds);
                              setTimerRunning(board.settings.timerEnabled);
                              return;
                            }
                            commitTransition((s) => selectTile(s, tile.tileId), {
                              resetTimer: true,
                            });
                          }}
                          className="flex-1 min-h-[38px] rounded-xl text-sm font-black border transition cursor-pointer disabled:cursor-not-allowed"
                          style={{
                            backgroundColor: tile.answered
                              ? "color-mix(in srgb, var(--ml-success) 20%, transparent)"
                              : "var(--ml-bg-elevated)",
                            borderColor: tile.answered
                              ? "var(--ml-success)"
                              : "var(--ml-border)",
                            color: tile.answered
                              ? "var(--ml-success)"
                              : "var(--ml-primary)",
                            opacity: tile.answered ? 0.65 : 1,
                          }}
                        >
                          {tile.answered ? "✓" : tile.points}
                        </button>
                      ))}
                    </div>

                    {/* CENTER CATEGORY CARD WITH ARTWORK COVER */}
                    <div
                      className="relative flex-1 rounded-2xl p-4 border flex flex-col items-center justify-between text-center min-h-[210px] overflow-hidden"
                      style={{
                        background:
                          "linear-gradient(160deg, var(--ml-bg-elevated), var(--ml-surface))",
                        borderColor: ownerTeam?.color || "var(--ml-border)",
                      }}
                    >
                      {cat.imageUrl && (
                        <>
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={resolveMediaUrl(cat.imageUrl)}
                            alt={isAr ? cat.nameAr : cat.nameEn}
                            className="absolute inset-0 w-full h-full object-cover opacity-55"
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/45 to-black/35" />
                        </>
                      )}

                      <div className="relative z-10 flex flex-wrap items-center justify-center gap-1.5">
                        {ownerTeam && (
                          <span
                            className="text-[10px] font-bold px-2.5 py-0.5 rounded-full text-white shadow"
                            style={{ backgroundColor: ownerTeam.color }}
                          >
                            {ownerTeam.name}
                          </span>
                        )}
                        {cat.isCommunity && (
                            <span
                              className="text-[10px] font-bold px-2 py-0.5 rounded-full inline-flex items-center gap-0.5 backdrop-blur-sm"
                              style={{
                                backgroundColor: "rgba(15, 23, 42, 0.72)",
                                color: "var(--ml-accent)",
                              }}
                            >
                              ✓ {isAr ? "مجتمع موثّق" : "Community"}
                            </span>
                          )}
                      </div>

                      <div className="relative z-10 my-auto py-3">
                        <h2
                          className={`text-lg font-black leading-snug ${
                            cat.imageUrl ? "text-white drop-shadow-md" : ""
                          }`}
                        >
                          {isAr ? cat.nameAr : cat.nameEn}
                        </h2>
                      </div>

                      <div
                        className="relative z-10 text-[11px] font-semibold px-2.5 py-1 rounded-lg w-full backdrop-blur-sm"
                        style={{
                          backgroundColor: cat.imageUrl
                            ? "rgba(10, 12, 22, 0.72)"
                            : "var(--ml-surface)",
                          color: cat.imageUrl ? "#E2E8F0" : "var(--ml-text-muted)",
                        }}
                      >
                        {cat.backupQuestions.length}{" "}
                        {isAr ? "احتياط للتبديل" : "swap backups"}
                      </div>
                    </div>

                    {/* RIGHT TIER COLUMN (when 2 questions per tier) */}
                    {rightTiles.length > 0 && (
                      <div className="flex flex-col justify-between gap-1.5 w-16 shrink-0">
                        {rightTiles.map((tile) => (
                          <button
                            key={tile.tileId}
                            type="button"
                            disabled={tile.answered || !allowed}
                            onClick={() =>
                              commitTransition((s) => selectTile(s, tile.tileId), {
                                resetTimer: true,
                              })
                            }
                            className="flex-1 min-h-[38px] rounded-xl text-sm font-black border transition cursor-pointer disabled:cursor-not-allowed"
                            style={{
                              backgroundColor: tile.answered
                                ? "color-mix(in srgb, var(--ml-success) 20%, transparent)"
                                : "var(--ml-bg-elevated)",
                              borderColor: tile.answered
                                ? "var(--ml-success)"
                                : "var(--ml-border)",
                              color: tile.answered
                                ? "var(--ml-success)"
                                : "var(--ml-primary)",
                              opacity: tile.answered ? 0.65 : 1,
                            }}
                          >
                            {tile.answered ? "✓" : tile.points}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Bottom Team Dock with Manual +/- and Pre-Question Shield activation */}
          <TeamScoreDock
            teams={board.teams}
            currentTurnTeamId={currentTeam.id}
            phase={board.phase}
            layout="horizontal"
            isAr={isAr}
            onAdjustScore={(teamId, delta) =>
              commitTransition((s) => adjustScoreManual(s, teamId, delta))
            }
            onTriggerLifeline={handleTriggerLifeline}
          />
        </div>
      )}

      {/* ================= VIEW 2: QUESTION OPEN (Questionpage.png) ================= */}
      {board.phase === "QUESTION_OPEN" && aq && (
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-5">
          {/* Main Question Stage */}
          <div
            className="lg:col-span-3 ml-card p-6 sm:p-8 flex flex-col justify-between gap-6 min-h-[520px] border-2"
            style={{ borderColor: "var(--ml-primary)" }}
          >
            {/* Top Bar: Timer + Point & Active Lifeline Badges */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              {/* Interactive Timer */}
              {board.settings.timerEnabled ? (
                <div
                  className="inline-flex items-center gap-3 px-4 py-2 rounded-2xl border"
                  style={{
                    backgroundColor: "var(--ml-bg-elevated)",
                    borderColor:
                      secondsLeft <= 10 ? "var(--ml-danger)" : "var(--ml-border)",
                  }}
                >
                  <button
                    type="button"
                    onClick={() => setTimerRunning((r) => !r)}
                    className="p-1.5 rounded-lg cursor-pointer"
                    style={{
                      backgroundColor: "var(--ml-primary)",
                      color: "var(--ml-primary-fg)",
                    }}
                  >
                    {timerRunning ? (
                      <Pause className="w-4 h-4" />
                    ) : (
                      <Play className="w-4 h-4" />
                    )}
                  </button>
                  <span
                    className="font-mono text-2xl font-black tracking-wider"
                    style={{
                      color:
                        secondsLeft <= 10 ? "var(--ml-danger)" : "var(--ml-text)",
                    }}
                  >
                    {formatTimer(secondsLeft)}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setSecondsLeft(
                        board.settings.timerSeconds + aq.extraTimeAddedSeconds
                      );
                      setTimerRunning(false);
                    }}
                    className="p-1.5 rounded-lg cursor-pointer"
                    style={{ color: "var(--ml-text-muted)" }}
                  >
                    <RotateCcw className="w-4 h-4" />
                  </button>
                </div>
              ) : (
                <span className="text-xs font-bold px-3 py-1.5 rounded-xl" style={{ backgroundColor: "var(--ml-bg-elevated)", color: "var(--ml-text-muted)" }}>
                  {isAr ? "بدون مؤقت" : "Untimed"}
                </span>
              )}

              {/* Active Modifiers */}
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className="px-4 py-1.5 rounded-xl text-sm font-black"
                  style={{
                    backgroundColor: "var(--ml-bg-elevated)",
                    color: "var(--ml-accent)",
                  }}
                >
                  {aq.points} {isAr ? "نقطة" : "PTS"}
                </span>
                {aq.doublePointsTeamId && (
                  <span className="px-3 py-1.5 rounded-xl text-xs font-black inline-flex items-center gap-1 text-white" style={{ backgroundColor: "var(--ml-primary)" }}>
                    <Zap className="w-3.5 h-3.5" />
                    2×
                  </span>
                )}
                {aq.pitActivatorTeamId && (
                  <span className="px-3 py-1.5 rounded-xl text-xs font-black inline-flex items-center gap-1 text-white" style={{ backgroundColor: "var(--ml-danger)" }}>
                    <Flame className="w-3.5 h-3.5" />
                    {isAr ? "الحفرة مفعّلة" : "THE PIT"}
                  </span>
                )}
                {aq.attemptsRemaining > 1 && (
                  <span className="px-3 py-1.5 rounded-xl text-xs font-black" style={{ backgroundColor: "var(--ml-accent)", color: "var(--ml-accent-fg)" }}>
                    {isAr ? "جاوب جوابين" : "2 Attempts"}
                  </span>
                )}
              </div>
            </div>

            {/* Question Text + Media + Conditional Hint & Choices */}
            <div className="space-y-6 my-auto text-center">
              <h2 className="text-2xl sm:text-4xl font-black leading-snug">
                {aq.question.questionText}
              </h2>

              <MediaDisplay
                mediaType={aq.question.questionMediaType}
                mediaUrl={aq.question.questionMediaUrl}
                alt={aq.question.questionText}
              />

              {aq.hintRevealed && aq.question.hint && (
                <div
                  className="max-w-xl mx-auto p-3.5 rounded-2xl border text-sm font-bold inline-flex items-center gap-2"
                  style={{
                    backgroundColor:
                      "color-mix(in srgb, var(--ml-accent) 14%, transparent)",
                    borderColor: "var(--ml-accent)",
                    color: "var(--ml-accent)",
                  }}
                >
                  <Lightbulb className="w-5 h-5 shrink-0" />
                  <span>{aq.question.hint}</span>
                </div>
              )}

              {/* Live Online Buzzer / Submissions Feed inside Question View */}
              {gameMode === "ONLINE" && liveBuzz && (
                <div className="max-w-md mx-auto p-3.5 rounded-2xl border-2 flex items-center justify-between gap-3" style={{ borderColor: "var(--ml-accent)", backgroundColor: "var(--ml-bg-elevated)" }}>
                  <div className="font-black text-sm flex items-center gap-2" style={{ color: "var(--ml-accent)" }}>
                    <Bell className="w-4 h-4" />
                    {liveBuzz.displayName} ({board.teams.find((t) => t.id === liveBuzz.teamId)?.name})
                  </div>
                  <button
                    type="button"
                    onClick={() => emitHost({ type: "CLEAR_BUZZ" })}
                    className="ml-btn-secondary px-2.5 py-1 text-xs cursor-pointer"
                  >
                    {isAr ? "تصفير الجرس" : "Clear"}
                  </button>
                </div>
              )}

              {gameMode === "ONLINE" &&
                gradingMode === "AUTO_JUDGED" &&
                liveSubmissions.length > 0 && (
                  <div className="max-w-lg mx-auto ml-card-elevated p-3.5 space-y-2 text-start">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-extrabold">
                        {isAr ? "إجابات الفرق المستلمة:" : "Received Team Answers:"}
                      </span>
                      <button
                        type="button"
                        onClick={() => emitHost({ type: "AUTO_RESOLVE" })}
                        className="ml-btn-primary px-3 py-1 text-xs cursor-pointer"
                      >
                        {isAr ? "احتساب تلقائي الآن" : "Auto-Resolve Now"}
                      </button>
                    </div>
                    {liveSubmissions.map((sub) => (
                      <div key={sub.teamId} className="flex items-center justify-between text-xs">
                        <span className="font-bold">
                          {board.teams.find((t) => t.id === sub.teamId)?.name} ({sub.displayName})
                        </span>
                        <span style={{ color: sub.isCorrect ? "var(--ml-success)" : "var(--ml-danger)" }}>
                          {sub.isCorrect ? "✓" : "✕"} {sub.submittedText || ""}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

              {aq.choicesRevealed && aq.question.choices.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-2xl mx-auto pt-2">
                  {aq.question.choices.map((choice, idx) => (
                    <div
                      key={`${choice}-${idx}`}
                      className="ml-card-elevated p-4 flex items-center gap-3 text-start font-bold text-base"
                    >
                      <span
                        className="w-8 h-8 rounded-lg flex items-center justify-center font-black shrink-0"
                        style={{
                          backgroundColor: "var(--ml-primary)",
                          color: "var(--ml-primary-fg)",
                        }}
                      >
                        {choiceLetters[idx]}
                      </span>
                      <span>{choice}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Bottom Controls */}
            <div className="flex items-center justify-between gap-3 pt-4 border-t" style={{ borderColor: "var(--ml-border)" }}>
              <span
                className="px-4 py-1.5 rounded-full text-xs font-extrabold"
                style={{
                  backgroundColor:
                    "color-mix(in srgb, var(--ml-primary) 16%, transparent)",
                  color: "var(--ml-primary)",
                }}
              >
                {isAr ? aq.categoryNameAr : aq.categoryNameEn}
              </span>

              <button
                type="button"
                onClick={() => {
                  setTimerRunning(false);
                  if (emitHost({ type: "REVEAL_ANSWER" })) return;
                  commitTransition((s) => revealAnswer(s));
                }}
                className="px-8 py-3 rounded-xl text-base font-black text-white shadow-lg cursor-pointer transition hover:brightness-110"
                style={{ backgroundColor: "var(--ml-success)" }}
              >
                {isAr ? "الإجابة" : "Reveal Answer"}
              </button>
            </div>
          </div>

          {/* Right/Side Teams Dock with Live Lifelines */}
          <TeamScoreDock
            teams={board.teams}
            currentTurnTeamId={aq.activeAnsweringTeamId}
            phase={board.phase}
            blockedTeamIds={aq.blockedTeamIds}
            layout="vertical"
            isAr={isAr}
            onAdjustScore={(teamId, delta) =>
              commitTransition((s) => adjustScoreManual(s, teamId, delta))
            }
            onTriggerLifeline={handleTriggerLifeline}
          />
        </div>
      )}

      {/* ================= VIEW 3: ANSWER REVEAL (Answerpage.png) ================= */}
      {board.phase === "ANSWER_REVEAL" && aq && (
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-5">
          <div
            className="lg:col-span-3 ml-card p-6 sm:p-8 flex flex-col justify-between gap-6 min-h-[500px] border-2"
            style={{ borderColor: "var(--ml-success)" }}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold" style={{ color: "var(--ml-text-muted)" }}>
                {aq.question.questionText}
              </span>
              <button
                type="button"
                onClick={() => setReportOpen(true)}
                className="ml-btn-secondary px-3 py-1.5 text-xs inline-flex items-center gap-1.5 cursor-pointer"
                style={{ color: "var(--ml-danger)" }}
              >
                <Flag className="w-3.5 h-3.5" />
                {isAr ? "بلّغ عن خطأ" : "Report Error"}
              </button>
            </div>

            <div className="my-auto text-center space-y-5">
              <div className="text-xs font-extrabold uppercase tracking-wider" style={{ color: "var(--ml-success)" }}>
                {isAr ? "الإجابة الصحيحة" : "Correct Answer"}
              </div>
              <h2 className="text-3xl sm:text-5xl font-black">
                {aq.question.answerText}
              </h2>
              {aq.question.answerExplanation && (
                <p
                  className="max-w-xl mx-auto text-sm sm:text-base leading-relaxed"
                  style={{ color: "var(--ml-text-muted)" }}
                >
                  {aq.question.answerExplanation}
                </p>
              )}

              <MediaDisplay
                mediaType={aq.question.answerMediaType}
                mediaUrl={aq.question.answerMediaUrl}
                alt={aq.question.answerText}
              />

              {aq.question.sourceUrl && (
                <a
                  href={aq.question.sourceUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs underline"
                  style={{ color: "var(--ml-accent)" }}
                >
                  {isAr ? "رابط المصدر الموثّق" : "Verified Source"}
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
            </div>

            <div className="flex items-center justify-between gap-3 pt-4 border-t" style={{ borderColor: "var(--ml-border)" }}>
              <button
                type="button"
                onClick={() => commitTransition((s) => backToQuestion(s))}
                className="ml-btn-secondary px-5 py-2.5 text-sm inline-flex items-center gap-1.5 cursor-pointer"
              >
                {isAr ? <ArrowRight className="w-4 h-4" /> : <ArrowLeft className="w-4 h-4" />}
                {isAr ? "ارجع للسؤال" : "Back to Question"}
              </button>

              <button
                type="button"
                onClick={() => {
                  if (emitHost({ type: "OPEN_AWARD" })) return;
                  commitTransition((s) => openAwardSelect(s));
                }}
                className="ml-btn-primary px-8 py-3 text-base cursor-pointer"
              >
                {isAr ? "أي فريق؟" : "Which Team?"}
              </button>
            </div>
          </div>

          <TeamScoreDock
            teams={board.teams}
            currentTurnTeamId={aq.activeAnsweringTeamId}
            phase={board.phase}
            blockedTeamIds={aq.blockedTeamIds}
            layout="vertical"
            isAr={isAr}
            onAdjustScore={(teamId, delta) =>
              commitTransition((s) => adjustScoreManual(s, teamId, delta))
            }
            onTriggerLifeline={handleTriggerLifeline}
          />
        </div>
      )}

      {/* ================= VIEW 4: WHO ANSWERED? (answererpage.png) ================= */}
      {board.phase === "AWARD_SELECT" && aq && (
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-5">
          <div className="lg:col-span-3 ml-card p-8 flex flex-col justify-between gap-8 min-h-[460px]">
            <div className="text-center space-y-2 pt-4">
              <h2 className="text-3xl sm:text-4xl font-black">
                {isAr ? "أي فريق جاوب صح؟" : "Which team answered correctly?"}
              </h2>
              <p className="text-sm" style={{ color: "var(--ml-text-muted)" }}>
                {aq.points} {isAr ? "نقطة" : "PTS"}
                {aq.doublePointsTeamId ? " • 2×" : ""}
                {aq.pitActivatorTeamId
                  ? isAr
                    ? " • الحفرة مفعّلة!"
                    : " • The Pit Active!"
                  : ""}
              </p>
            </div>

            <div className="space-y-4 max-w-2xl mx-auto w-full">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {board.teams.map((tm) => {
                  const blocked = aq.blockedTeamIds.includes(tm.id);
                  return (
                    <button
                      key={tm.id}
                      type="button"
                      disabled={blocked}
                      onClick={() => {
                        if (emitHost({ type: "AWARD_QUESTION", winnerTeamId: tm.id })) return;
                        commitTransition((s) => awardQuestion(s, tm.id), {
                          toastMessage: isAr
                            ? `تم احتساب النقاط لـ ${tm.name}!`
                            : `Points awarded to ${tm.name}!`,
                        });
                      }}
                      className="p-5 rounded-2xl text-lg font-black text-white shadow-md transition hover:scale-[1.02] cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
                      style={{ backgroundColor: tm.color }}
                    >
                      {tm.name}
                      {blocked && (isAr ? " (مجمّد)" : " (Blocked)")}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => {
                  if (emitHost({ type: "AWARD_QUESTION", winnerTeamId: null })) return;
                  commitTransition((s) => awardQuestion(s, null), {
                    toastMessage: isAr
                      ? "لم يحصل أحد على نقاط هذا السؤال"
                      : "No team scored this round",
                  });
                }}
                className="ml-btn-secondary w-full py-4 text-base font-extrabold cursor-pointer"
              >
                {isAr ? "ولا أحد" : "Nobody"}
              </button>
            </div>

            <div className="flex justify-start">
              <button
                type="button"
                onClick={() => commitTransition((s) => backToAnswer(s))}
                className="ml-btn-secondary px-5 py-2 text-xs cursor-pointer"
              >
                {isAr ? "العودة للإجابة" : "Back to Answer"}
              </button>
            </div>
          </div>

          <TeamScoreDock
            teams={board.teams}
            currentTurnTeamId={aq.activeAnsweringTeamId}
            phase={board.phase}
            blockedTeamIds={aq.blockedTeamIds}
            layout="vertical"
            isAr={isAr}
            onAdjustScore={(teamId, delta) =>
              commitTransition((s) => adjustScoreManual(s, teamId, delta))
            }
            onTriggerLifeline={handleTriggerLifeline}
          />
        </div>
      )}

      {/* ================= VIEW 5: WINNER CELEBRATION (winerpage.png) ================= */}
      {board.phase === "GAME_OVER" && (
        <div className="ml-card p-8 sm:p-12 max-w-3xl mx-auto text-center space-y-8">
          <div className="space-y-3">
            <div
              className="w-20 h-20 mx-auto rounded-3xl flex items-center justify-center shadow-xl"
              style={{
                background:
                  "linear-gradient(135deg, var(--ml-primary), var(--ml-accent))",
                color: "#fff",
              }}
            >
              <Trophy className="w-10 h-10" />
            </div>
            <div className="text-sm font-extrabold uppercase tracking-wider" style={{ color: "var(--ml-accent)" }}>
              {isAr ? "مبروك الفوز!" : "Congratulations!"}
            </div>
            <h2 className="text-4xl sm:text-5xl font-black">
              {rankings[0]?.name}
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {rankings.map((entry) => (
              <div
                key={entry.teamId}
                className="ml-card-elevated p-5 flex items-center justify-between border-2"
                style={{
                  borderColor:
                    entry.rank === 1 ? "var(--ml-success)" : "var(--ml-border)",
                }}
              >
                <div className="flex items-center gap-3">
                  <span
                    className="w-9 h-9 rounded-full flex items-center justify-center font-black text-white"
                    style={{ backgroundColor: entry.color }}
                  >
                    #{entry.rank}
                  </span>
                  <span className="font-extrabold text-lg">{entry.name}</span>
                </div>
                <span
                  className="text-2xl font-black"
                  style={{
                    color:
                      entry.rank === 1 ? "var(--ml-success)" : "var(--ml-accent)",
                  }}
                >
                  {entry.score}
                </span>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap justify-center gap-3 pt-4">
            <Link href="/play" className="ml-btn-primary px-8 py-3.5 text-base">
              {isAr ? "العب مرة ثانية" : "Play Again"}
            </Link>
            <Link href="/my-games" className="ml-btn-secondary px-6 py-3.5 text-base">
              {isAr ? "ألعابي" : "My Games"}
            </Link>
          </div>
        </div>
      )}

      {/* ================= TARGET OPPONENT PICKER MODAL (THE_PIT / BLOCK_OPPONENT) ================= */}
      {pendingTargetAction && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
          onClick={() => setPendingTargetAction(null)}
        >
          <div
            className="w-full max-w-sm rounded-3xl p-6 border shadow-2xl space-y-4 text-center"
            style={{
              backgroundColor: "var(--ml-surface)",
              borderColor: "var(--ml-border)",
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-lg font-extrabold">
              {isAr
                ? `اختر الفريق المستهدف لـ «${LIFELINES[pendingTargetAction.lifelineId].nameAr}»`
                : `Choose target team for ${LIFELINES[pendingTargetAction.lifelineId].nameEn}`}
            </h3>
            <div className="space-y-2.5">
              {board.teams
                .filter((tm) => tm.id !== pendingTargetAction.teamId)
                .map((tm) => (
                  <button
                    key={tm.id}
                    type="button"
                    onClick={() => handleConfirmTarget(tm.id)}
                    className="w-full py-3.5 rounded-xl font-black text-white flex items-center justify-center gap-2 cursor-pointer transition hover:brightness-110"
                    style={{ backgroundColor: tm.color }}
                  >
                    <span>{tm.name}</span>
                    {tm.shieldActive && (
                      <ShieldCheck className="w-4 h-4" />
                    )}
                  </button>
                ))}
            </div>
            <button
              type="button"
              onClick={() => setPendingTargetAction(null)}
              className="ml-btn-secondary w-full py-2 text-xs cursor-pointer"
            >
              {isAr ? "إلغاء" : "Cancel"}
            </button>
          </div>
        </div>
      )}

      {/* ================= IN-GAME REPORT MODAL ================= */}
      {reportOpen && aq && (
        <ReportQuestionModal
          questionId={aq.question.id}
          gameSessionId={id}
          questionText={aq.question.questionText}
          currentAnswer={aq.question.answerText}
          isAr={isAr}
          onClose={() => setReportOpen(false)}
        />
      )}
    </div>
  );
}
