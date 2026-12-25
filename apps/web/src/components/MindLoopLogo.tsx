"use client";

import { useId } from "react";
import { useApp } from "@/providers/AppProvider";
import {
  LOGO_DOT,
  LOGO_INNER_PATH,
  LOGO_OUTER_PATH,
  LOGO_VIEWBOX,
} from "./logoPaths";

interface MindLoopLogoProps {
  size?: "sm" | "md" | "lg" | "xl";
  showWordmark?: boolean;
  stacked?: boolean;
  animated?: boolean;
  className?: string;
}

const SIZE_MAP = {
  sm: { iconW: 52, iconH: 30, textClass: "text-xl" },
  md: { iconW: 72, iconH: 41, textClass: "text-2xl" },
  lg: { iconW: 120, iconH: 68, textClass: "text-3xl" },
  xl: { iconW: 190, iconH: 108, textClass: "text-4xl sm:text-5xl" },
};

/**
 * Pixel-exact vector MindLoop Concept 1 — Brain Infinity Loop
 * Dynamically adapts its gradients, inner accents, glowing spark, and wordmark
 * to all 5 site themes & Dark/Light modes.
 */
export function MindLoopLogo({
  size = "md",
  showWordmark = true,
  stacked = false,
  animated = false,
  className = "",
}: MindLoopLogoProps) {
  const { mode } = useApp();
  const uid = useId().replace(/:/g, "");
  const gradOuter = `ml-outer-${uid}`;
  const gradInner = `ml-inner-${uid}`;
  const gradSpark = `ml-spark-${uid}`;

  const { iconW, iconH, textClass } = SIZE_MAP[size];
  const isLight = mode === "light";

  return (
    <div
      dir="ltr"
      className={`inline-flex items-center select-none ${
        stacked ? "flex-col gap-2.5" : "flex-row gap-2.5"
      } ${className}`}
    >
      <svg
        width={iconW}
        height={iconH}
        viewBox={LOGO_VIEWBOX}
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-label="MindLoop logo"
        className={`shrink-0 overflow-visible ${animated ? "ml-logo-float" : ""}`}
      >
        <defs>
          <linearGradient
            id={gradOuter}
            x1="12"
            y1="80"
            x2="271"
            y2="80"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0%" style={{ stopColor: "var(--ml-logo-start)" }} />
            <stop offset="52%" style={{ stopColor: "var(--ml-logo-mid)" }} />
            <stop offset="100%" style={{ stopColor: "var(--ml-logo-end)" }} />
          </linearGradient>
          <linearGradient
            id={gradInner}
            x1="35"
            y1="40"
            x2="248"
            y2="120"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0%" style={{ stopColor: "var(--ml-primary-hover)" }} />
            <stop offset="100%" style={{ stopColor: "var(--ml-logo-mid)" }} />
          </linearGradient>
          <radialGradient id={gradSpark} cx="50%" cy="50%" r="50%">
            <stop
              offset="0%"
              style={{ stopColor: "var(--ml-logo-spark)", stopOpacity: 1 }}
            />
            <stop
              offset="40%"
              style={{ stopColor: "var(--ml-logo-end)", stopOpacity: 0.72 }}
            />
            <stop
              offset="100%"
              style={{ stopColor: "var(--ml-logo-start)", stopOpacity: 0 }}
            />
          </radialGradient>
        </defs>

        {/* Inner concentric brain-hemisphere loops */}
        <path
          d={LOGO_INNER_PATH}
          fill={isLight ? "var(--ml-primary)" : `url(#${gradInner})`}
          fillRule="evenodd"
        />

        {/* Outer interwoven Brain Infinity Loop ribbons */}
        <path
          d={LOGO_OUTER_PATH}
          fill={isLight ? "var(--ml-logo-wordmark)" : `url(#${gradOuter})`}
          fillRule="evenodd"
        />

        {/* Luminous center spark */}
        {!isLight && (
          <circle
            cx={LOGO_DOT.cx}
            cy={LOGO_DOT.cy}
            r="22"
            fill={`url(#${gradSpark})`}
            className={animated ? "ml-spark-pulse" : ""}
          />
        )}
        <circle
          cx={LOGO_DOT.cx}
          cy={LOGO_DOT.cy}
          r={LOGO_DOT.r}
          style={{
            fill: isLight ? "var(--ml-primary)" : "var(--ml-logo-spark)",
          }}
        />
      </svg>

      {showWordmark && (
        <span
          className={`font-extrabold tracking-tight leading-none ${textClass}`}
          style={{
            color: "var(--ml-logo-wordmark)",
            fontFamily: "var(--font-jakarta), system-ui, sans-serif",
          }}
        >
          MindLoop
        </span>
      )}
    </div>
  );
}
