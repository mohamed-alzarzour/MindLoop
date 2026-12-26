"use client";

import {
  CopyPlus,
  Flame,
  HandMetal,
  Lightbulb,
  ListChecks,
  Minus,
  PhoneCall,
  Plus,
  RefreshCw,
  ShieldCheck,
  Snowflake,
  Zap,
} from "lucide-react";
import { LIFELINES, type LifelineId } from "@mindloop/shared";
import type { EngineTeam, GamePhase } from "@mindloop/game-engine";

interface TeamScoreDockProps {
  teams: EngineTeam[];
  currentTurnTeamId: string;
  phase: GamePhase;
  blockedTeamIds?: string[];
  layout?: "horizontal" | "vertical";
  isAr: boolean;
  onAdjustScore: (teamId: string, delta: number) => void;
  onTriggerLifeline: (teamId: string, lifelineId: LifelineId) => void;
}

const LF_ICON: Record<LifelineId, React.ReactNode> = {
  DOUBLE_ANSWER: <CopyPlus className="w-3.5 h-3.5" />,
  THE_PIT: <Flame className="w-3.5 h-3.5" />,
  MULTIPLE_CHOICE: <ListChecks className="w-3.5 h-3.5" />,
  SWAP_QUESTION: <RefreshCw className="w-3.5 h-3.5" />,
  DOUBLE_POINTS: <Zap className="w-3.5 h-3.5" />,
  BLOCK_OPPONENT: <Snowflake className="w-3.5 h-3.5" />,
  EXTRA_TIME: <PhoneCall className="w-3.5 h-3.5" />,
  HINT: <Lightbulb className="w-3.5 h-3.5" />,
  SHIELD: <ShieldCheck className="w-3.5 h-3.5" />,
  STEAL: <HandMetal className="w-3.5 h-3.5" />,
};

export function TeamScoreDock({
  teams,
  currentTurnTeamId,
  phase,
  blockedTeamIds = [],
  layout = "horizontal",
  isAr,
  onAdjustScore,
  onTriggerLifeline,
}: TeamScoreDockProps) {
  return (
    <div
      className={
        layout === "vertical"
          ? "flex flex-col gap-3"
          : "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3"
      }
    >
      {teams.map((team) => {
        const isCurrentTurn = team.id === currentTurnTeamId;
        const isBlocked = blockedTeamIds.includes(team.id);

        return (
          <div
            key={team.id}
            className="ml-card p-3.5 space-y-3 transition-all"
            style={{
              borderColor: isCurrentTurn ? team.color : "var(--ml-border)",
              boxShadow: isCurrentTurn ? `0 0 0 2px ${team.color}44` : "none",
              opacity: isBlocked ? 0.55 : 1,
            }}
          >
            {/* Team Title + Badges */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className="w-3.5 h-3.5 rounded-full shrink-0"
                  style={{ backgroundColor: team.color }}
                />
                <span className="font-extrabold text-sm truncate">{team.name}</span>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                {team.doublePointsActive && (
                  <span
                    className="text-[10px] font-extrabold px-2 py-0.5 rounded-full inline-flex items-center gap-1"
                    style={{
                      backgroundColor:
                        "color-mix(in srgb, var(--ml-primary) 22%, transparent)",
                      color: "var(--ml-primary)",
                    }}
                  >
                    <Zap className="w-3 h-3" />
                    {isAr ? "دبل 2× جاهز" : "2× Armed"}
                  </span>
                )}
                {team.pitTargetTeamId && (
                  <span
                    className="text-[10px] font-extrabold px-2 py-0.5 rounded-full inline-flex items-center gap-1"
                    style={{
                      backgroundColor:
                        "color-mix(in srgb, var(--ml-danger) 22%, transparent)",
                      color: "var(--ml-danger)",
                    }}
                  >
                    <Flame className="w-3 h-3" />
                    {isAr ? "حفرة جاهزة" : "Pit Armed"}
                  </span>
                )}
                {team.shieldActive && (
                  <span
                    className="text-[10px] font-extrabold px-2 py-0.5 rounded-full inline-flex items-center gap-1"
                    style={{
                      backgroundColor:
                        "color-mix(in srgb, var(--ml-success) 20%, transparent)",
                      color: "var(--ml-success)",
                    }}
                  >
                    <ShieldCheck className="w-3 h-3" />
                    {isAr ? "درع مفعّل" : "Shield ON"}
                  </span>
                )}
                {isBlocked && (
                  <span
                    className="text-[10px] font-extrabold px-2 py-0.5 rounded-full"
                    style={{
                      backgroundColor:
                        "color-mix(in srgb, var(--ml-danger) 20%, transparent)",
                      color: "var(--ml-danger)",
                    }}
                  >
                    {isAr ? "مجمّد" : "Blocked"}
                  </span>
                )}
              </div>
            </div>

            {/* Score Row with Manual - / + (matching gamepage.png & Questionpage.png!) */}
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => onAdjustScore(team.id, -100)}
                className="w-8 h-8 rounded-full border flex items-center justify-center cursor-pointer transition hover:opacity-80"
                style={{
                  backgroundColor: "var(--ml-bg-elevated)",
                  borderColor: "var(--ml-border)",
                }}
                title="-100"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>

              <div
                className="flex-1 text-center py-1 rounded-xl font-black text-xl border"
                style={{
                  backgroundColor: "var(--ml-bg-elevated)",
                  borderColor: "var(--ml-border)",
                  color: team.score < 0 ? "var(--ml-danger)" : "var(--ml-accent)",
                }}
              >
                {team.score}
              </div>

              <button
                type="button"
                onClick={() => onAdjustScore(team.id, 100)}
                className="w-8 h-8 rounded-full border flex items-center justify-center cursor-pointer transition hover:opacity-80"
                style={{
                  backgroundColor: "var(--ml-bg-elevated)",
                  borderColor: "var(--ml-border)",
                }}
                title="+100"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Lifelines Row */}
            {team.lifelines.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {team.lifelines.map((slot) => {
                  const def = LIFELINES[slot.id];
                  const isPreQuestion =
                    slot.id === "SHIELD" ||
                    slot.id === "DOUBLE_POINTS" ||
                    slot.id === "THE_PIT";
                  const clickable =
                    !slot.used &&
                    !isBlocked &&
                    ((phase === "BOARD" &&
                      ((slot.id === "SHIELD" && !team.shieldActive) ||
                        (slot.id === "DOUBLE_POINTS" &&
                          isCurrentTurn &&
                          !team.doublePointsActive &&
                          !team.pitTargetTeamId) ||
                        (slot.id === "THE_PIT" &&
                          isCurrentTurn &&
                          !team.pitTargetTeamId &&
                          !team.doublePointsActive))) ||
                      (phase === "QUESTION_OPEN" && !isPreQuestion));

                  return (
                    <button
                      key={slot.id}
                      type="button"
                      disabled={!clickable}
                      onClick={() => onTriggerLifeline(team.id, slot.id)}
                      title={
                        isAr
                          ? `${def.nameAr}: ${def.descriptionAr}`
                          : `${def.nameEn}: ${def.descriptionEn}`
                      }
                      className="px-2 py-1 rounded-lg text-[10px] font-bold border inline-flex items-center gap-1 transition cursor-pointer disabled:cursor-not-allowed"
                      style={{
                        backgroundColor: slot.used
                          ? "transparent"
                          : clickable
                            ? "color-mix(in srgb, var(--ml-primary) 16%, transparent)"
                            : "var(--ml-bg-elevated)",
                        borderColor: slot.used
                          ? "var(--ml-border)"
                          : clickable
                            ? "var(--ml-primary)"
                            : "var(--ml-border)",
                        color: slot.used
                          ? "var(--ml-text-muted)"
                          : clickable
                            ? "var(--ml-primary)"
                            : "var(--ml-text-muted)",
                        opacity: slot.used ? 0.35 : 1,
                        textDecoration: slot.used ? "line-through" : "none",
                      }}
                    >
                      {LF_ICON[slot.id]}
                      <span>{isAr ? def.nameAr : def.nameEn}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
