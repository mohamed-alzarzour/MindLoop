"use client";

import { useState } from "react";
import { usePathname } from "next/navigation";
import { CheckCircle2, MailWarning, RefreshCw } from "lucide-react";
import { useApp } from "@/providers/AppProvider";
import { ApiError, apiFetch } from "@/lib/api";

export function EmailVerifyBanner() {
  const pathname = usePathname();
  const { locale, user } = useApp();
  const isAr = locale === "ar";
  const [sending, setSending] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (
    !user ||
    user.emailVerified ||
    user.role !== "PLAYER" ||
    pathname?.startsWith("/tv/") ||
    pathname?.startsWith("/controller/") ||
    pathname?.startsWith("/verify-email") ||
    /\/arcade\/[^/]+\/(tv|play)\//.test(pathname || "")
  ) {
    return null;
  }

  const handleResend = async () => {
    setSending(true);
    setFeedback(null);
    setError(null);
    try {
      const res = await apiFetch<{ ok: boolean; sent?: boolean; alreadyVerified?: boolean }>(
        "/api/auth/resend-verification",
        { method: "POST", body: JSON.stringify({}) }
      );
      if (res.alreadyVerified) {
        setFeedback(isAr ? "بريدك مؤكد بالفعل!" : "Your email is already verified!");
      } else {
        setFeedback(
          isAr
            ? `تم إرسال رابط التفعيل إلى ${user.email} — تفقد بريدك (والرسائل غير المرغوب فيها).`
            : `Verification link sent to ${user.email} — check your inbox.`
        );
      }
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : isAr
            ? "تعذر إرسال الرسالة، حاول لاحقاً"
            : "Could not send verification email"
      );
    } finally {
      setSending(false);
    }
  };

  return (
    <div
      className="border-b px-4 py-2.5 text-xs"
      style={{
        backgroundColor: "color-mix(in srgb, var(--ml-accent) 14%, var(--ml-bg))",
        borderColor: "color-mix(in srgb, var(--ml-accent) 35%, var(--ml-border))",
      }}
    >
      <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 font-bold">
          <MailWarning
            className="w-4 h-4 shrink-0"
            style={{ color: "var(--ml-accent)" }}
          />
          <span>
            {isAr
              ? "بريدك الإلكتروني غير مؤكد بعد — يمكنك اللعب الآن بشاشة واحدة، وأكّد بريدك لتفعيل غرف الأونلاين والـ QR وفئات المجتمع."
              : "Your email isn't verified yet — play Shared Screen now, and verify your email to host Online/QR rooms or submit community categories."}
          </span>
        </div>

        <div className="flex items-center gap-2">
          {feedback && (
            <span
              className="font-bold inline-flex items-center gap-1"
              style={{ color: "var(--ml-success)" }}
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              {feedback}
            </span>
          )}
          {error && (
            <span className="font-bold" style={{ color: "var(--ml-danger)" }}>
              {error}
            </span>
          )}
          <button
            type="button"
            disabled={sending}
            onClick={() => void handleResend()}
            className="ml-btn-secondary px-3 py-1 text-[11px] font-extrabold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            style={{ borderColor: "var(--ml-accent)", color: "var(--ml-accent)" }}
          >
            <RefreshCw className={`w-3 h-3 ${sending ? "animate-spin" : ""}`} />
            {sending
              ? isAr
                ? "جاري الإرسال..."
                : "Sending..."
              : isAr
                ? "إعادة إرسال رابط التفعيل"
                : "Resend Link"}
          </button>
        </div>
      </div>
    </div>
  );
}
