"use client";

import { Music, Video } from "lucide-react";
import { resolveMediaUrl } from "@/lib/api";

interface MediaDisplayProps {
  mediaType: "NONE" | "IMAGE" | "AUDIO" | "VIDEO";
  mediaUrl: string | null;
  alt: string;
}

export function MediaDisplay({ mediaType, mediaUrl, alt }: MediaDisplayProps) {
  const src = resolveMediaUrl(mediaUrl);
  if (mediaType === "NONE" || !src) return null;

  if (mediaType === "IMAGE") {
    return (
      <div className="w-full max-w-lg mx-auto rounded-2xl overflow-hidden border shadow-lg" style={{ borderColor: "var(--ml-border)" }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={src}
          alt={alt}
          className="w-full max-h-72 object-contain bg-black/25"
        />
      </div>
    );
  }

  if (mediaType === "AUDIO") {
    return (
      <div
        className="w-full max-w-md mx-auto rounded-2xl p-4 border flex flex-col items-center gap-3"
        style={{
          backgroundColor: "var(--ml-bg-elevated)",
          borderColor: "var(--ml-primary)",
        }}
      >
        <div
          className="w-12 h-12 rounded-full flex items-center justify-center"
          style={{
            backgroundColor: "color-mix(in srgb, var(--ml-primary) 18%, transparent)",
            color: "var(--ml-primary)",
          }}
        >
          <Music className="w-6 h-6" />
        </div>
        <audio controls className="w-full" src={src} />
      </div>
    );
  }

  if (mediaType === "VIDEO") {
    return (
      <div
        className="w-full max-w-lg mx-auto rounded-2xl overflow-hidden border shadow-lg"
        style={{ borderColor: "var(--ml-border)" }}
      >
        <div
          className="px-3 py-1.5 text-xs font-bold flex items-center gap-1.5"
          style={{
            backgroundColor: "var(--ml-bg-elevated)",
            color: "var(--ml-accent)",
          }}
        >
          <Video className="w-3.5 h-3.5" />
          Video Clip
        </div>
        <video
          controls
          playsInline
          className="w-full max-h-72 bg-black"
          src={src}
        />
      </div>
    );
  }

  return null;
}
