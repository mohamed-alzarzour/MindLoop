"use client";

import type { HexCell } from "@mindloop/shared";

interface HexGridBoardProps {
  cells: HexCell[];
  activeCellIndex?: number | null;
  winningPath?: number[];
  interactive?: boolean;
  onSelectCell?: (cellIndex: number) => void;
  redTeamName?: string;
  greenTeamName?: string;
  compact?: boolean;
}

const SQRT3 = Math.sqrt(3);

function pointyHexPoints(cx: number, cy: number, r: number): string {
  const pts: string[] = [];
  for (let i = 0; i < 6; i++) {
    const angle = ((60 * i - 30) * Math.PI) / 180;
    pts.push(
      `${(cx + r * Math.cos(angle)).toFixed(2)},${(cy + r * Math.sin(angle)).toFixed(2)}`
    );
  }
  return pts.join(" ");
}

export function HexGridBoard({
  cells,
  activeCellIndex = null,
  winningPath = [],
  interactive = false,
  onSelectCell,
  redTeamName,
  greenTeamName,
  compact = false,
}: HexGridBoardProps) {
  const r = 46;
  const hexW = SQRT3 * r;
  const hexH = 2 * r;
  const vertSpacing = hexH * 0.75;
  const padX = 56;
  const padY = 58;

  const totalW = padX * 2 + 5.5 * hexW;
  const totalH = padY * 2 + 4 * vertSpacing + hexH;

  const winSet = new Set(winningPath);

  const centerOf = (row: number, col: number) => {
    const cx = padX + hexW / 2 + col * hexW + (row % 2 === 1 ? hexW / 2 : 0);
    const cy = padY + r + row * vertSpacing;
    return { cx, cy };
  };

  return (
    <div className="w-full flex flex-col items-center">
      {/* Top RED Goal Rail Label */}
      {redTeamName && !compact && (
        <div className="mb-1 text-xs sm:text-sm font-black px-4 py-1 rounded-full bg-red-500/20 text-red-400 border border-red-500/50">
          🔴 {redTeamName} (↕)
        </div>
      )}

      <div className="w-full max-w-[660px] flex items-center justify-center gap-2">
        <svg
          viewBox={`0 0 ${totalW.toFixed(0)} ${totalH.toFixed(0)}`}
          className="w-full h-auto select-none drop-shadow-2xl"
          role="img"
          aria-label="5x5 Hex Letters Honeycomb Board"
        >
          <defs>
            <linearGradient id="hexRed" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#FB7185" />
              <stop offset="50%" stopColor="#EF4444" />
              <stop offset="100%" stopColor="#991B1B" />
            </linearGradient>
            <linearGradient id="hexGreen" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#34D399" />
              <stop offset="50%" stopColor="#10B981" />
              <stop offset="100%" stopColor="#065F46" />
            </linearGradient>
            <linearGradient id="hexEmpty" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#232946" />
              <stop offset="100%" stopColor="#121629" />
            </linearGradient>
            <linearGradient id="hexActive" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#FDE047" />
              <stop offset="100%" stopColor="#F59E0B" />
            </linearGradient>
            <filter id="goldGlow" x="-25%" y="-25%" width="150%" height="150%">
              <feDropShadow
                dx="0"
                dy="0"
                stdDeviation="6"
                floodColor="#FACC15"
                floodOpacity="0.85"
              />
            </filter>
          </defs>

          {/* Outer Goal Rails: RED Top & Bottom, GREEN Left & Right */}
          <rect
            x={padX - 6}
            y={12}
            width={totalW - padX * 2 + 12}
            height={16}
            rx={8}
            fill="#EF4444"
            opacity="0.92"
          />
          <rect
            x={padX - 6}
            y={totalH - 28}
            width={totalW - padX * 2 + 12}
            height={16}
            rx={8}
            fill="#EF4444"
            opacity="0.92"
          />
          <rect
            x={12}
            y={padY - 4}
            width={16}
            height={totalH - padY * 2 + 8}
            rx={8}
            fill="#10B981"
            opacity="0.92"
          />
          <rect
            x={totalW - 28}
            y={padY - 4}
            width={16}
            height={totalH - padY * 2 + 8}
            rx={8}
            fill="#10B981"
            opacity="0.92"
          />

          {/* 25 Honeycomb Cells */}
          {cells.map((cell) => {
            const { cx, cy } = centerOf(cell.row, cell.col);
            const isActive = activeCellIndex === cell.index;
            const isWinning = winSet.has(cell.index);
            const canClick =
              interactive && cell.owner === null && Boolean(onSelectCell);

            const fill = isActive
              ? "url(#hexActive)"
              : cell.owner === "RED"
                ? "url(#hexRed)"
                : cell.owner === "GREEN"
                  ? "url(#hexGreen)"
                  : "url(#hexEmpty)";

            const stroke = isWinning
              ? "#FDE047"
              : isActive
                ? "#FFFFFF"
                : cell.owner === "RED"
                  ? "#FCA5A5"
                  : cell.owner === "GREEN"
                    ? "#6EE7B7"
                    : "#475569";

            return (
              <g
                key={cell.index}
                onClick={() => canClick && onSelectCell?.(cell.index)}
                className={
                  canClick
                    ? "cursor-pointer transition-opacity hover:opacity-90"
                    : ""
                }
                filter={isWinning ? "url(#goldGlow)" : undefined}
              >
                <polygon
                  points={pointyHexPoints(cx, cy, r - 3)}
                  fill={fill}
                  stroke={stroke}
                  strokeWidth={isWinning ? 6 : isActive ? 5 : 3}
                />
                <text
                  x={cx}
                  y={cy + 2}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fill={isActive ? "#0E111D" : "#FFFFFF"}
                  fontSize={compact ? 30 : 32}
                  fontWeight={900}
                  style={{ fontFamily: "inherit", pointerEvents: "none" }}
                >
                  {cell.letter}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Bottom Legend for Green */}
      {greenTeamName && !compact && (
        <div className="mt-1 text-xs sm:text-sm font-black px-4 py-1 rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/50">
          🟢 {greenTeamName} (↔)
        </div>
      )}
    </div>
  );
}
