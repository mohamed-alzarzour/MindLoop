"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { CheckCircle2, Loader2, MailCheck, XCircle } from "lucide-react";
import type { AuthUserDTO } from "@mindloop/shared";
import { useApp } from "@/providers/AppProvider";
import { ApiError, apiFetch } from "@/lib/api";

function VerifyEmailInner() {
  const searchParams = useSearchParams();
  const token = searchParams.get("token")?.trim() || "";
  const { locale, user, setUserDirect, refreshUser } = useApp();
  const isAr = locale === "ar";

  const [status, setStatus] = useState<"loading" | "success" | "error">(
    token ? "loading" : "error"
  );
  const [message, setMessage] = useState<string>(
    token
      ? ""
      : isAr
        ? "رابط التفعيل غير مكتمل أو مفقود."
        : "Verification token is missing."
  );
  const [resending, setResending] = useState(false);
  const [resendMsg, setResendMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!token) return;
    let cancelled = false;

    apiFetch<{ ok: boolean; user?: AuthUserDTO }>("/api/auth/verify-email", {
      method: "POST",
      body: JSON.stringify({ token }),
    })
      .then(async (res) => {
        if (cancelled) return;
        if (res.user) setUserDirect(res.user);
        else await refreshUser();
        setStatus("success");
        setMessage(
          isAr
            ? "تم تأكيد بريدك الإلكتروني بنجاح! يمكنك الآن إنشاء غرف الأونلاين والـ QR وإضافة فئات المجتمع."
            : "Your email is verified! You can now host Online/QR rooms and submit community categories."
        );
      })
      .catch((err) => {
        if (cancelled) return;
        setStatus("error");
        setMessage(
          err instanceof ApiError
            ? err.message
            : isAr
              ? "رابط التفعيل غير صالح أو منتهي الصلاحية."
              : "Verification link is invalid or expired."
        );
      });

    return () => {
      cancelled = true;
    };
  }, [token, isAr, setUserDirect, refreshUser]);

  const handleResend = async () => {
    setResending(true);
    setResendMsg(null);
    try {
      await apiFetch("/api/auth/resend-verification", {
        method: "POST",
        body: JSON.stringify({}),
      });
      setResendMsg(
        isAr
          ? "تم إرسال رابط تفعيل جديد إلى بريدك الإلكتروني."
          : "A fresh verification link has been sent to your email."
      );
    } catch (err) {
      setResendMsg(
        err instanceof ApiError
          ? err.message
          : isAr
            ? "تعذر الإرسال حالياً"
            : "Could not resend email"
      );
    } finally {
      setResending(false);
    }
  };

  return (
    <div className="ml-arena-bg min-h-[calc(100vh-4rem)] flex items-center justify-center px-4 py-16">
      <div className="ml-card p-8 max-w-md w-full text-center space-y-5 ml-pop-in">
        {status === "loading" && (
          <>
            <Loader2
              className="w-12 h-12 mx-auto animate-spin"
              style={{ color: "var(--ml-primary)" }}
            />
            <h1 className="text-xl font-black">
              {isAr ? "جاري تأكيد بريدك الإلكتروني..." : "Verifying your email..."}
            </h1>
          </>
        )}

        {status === "success" && (
          <>
            <div
              className="w-16 h-16 rounded-2xl mx-auto flex items-center justify-center"
              style={{
                backgroundColor:
                  "color-mix(in srgb, var(--ml-success) 18%, transparent)",
                color: "var(--ml-success)",
              }}
            >
              <CheckCircle2 className="w-9 h-9" />
            </div>
            <h1 className="text-2xl font-black">
              {isAr ? "تم التفعيل بنجاح! 🎉" : "Email Verified! 🎉"}
            </h1>
            <p className="text-sm leading-relaxed" style={{ color: "var(--ml-text-muted)" }}>
              {message}
            </p>
            <div className="flex flex-wrap justify-center gap-3 pt-2">
              <Link href="/play" className="ml-btn-primary px-6 py-2.5 text-sm">
                {isAr ? "ابدأ لعبة جديدة" : "Start a New Game"}
              </Link>
              <Link href="/arcade" className="ml-btn-secondary px-6 py-2.5 text-sm">
                {isAr ? "صالة الألعاب" : "Party Hub"}
              </Link>
            </div>
          </>
        )}

        {status === "error" && (
          <>
            <div
              className="w-16 h-16 rounded-2xl mx-auto flex items-center justify-center"
              style={{
                backgroundColor:
                  "color-mix(in srgb, var(--ml-danger) 18%, transparent)",
                color: "var(--ml-danger)",
              }}
            >
              <XCircle className="w-9 h-9" />
            </div>
            <h1 className="text-2xl font-black">
              {isAr ? "تعذر تأكيد البريد" : "Verification Failed"}
            </h1>
            <p className="text-sm leading-relaxed" style={{ color: "var(--ml-text-muted)" }}>
              {message}
            </p>
            {resendMsg && (
              <p className="text-xs font-bold" style={{ color: "var(--ml-accent)" }}>
                {resendMsg}
              </p>
            )}
            <div className="flex flex-wrap justify-center gap-3 pt-2">
              {user && !user.emailVerified && (
                <button
                  type="button"
                  disabled={resending}
                  onClick={() => void handleResend()}
                  className="ml-btn-primary px-5 py-2.5 text-sm inline-flex items-center gap-2 cursor-pointer"
                >
                  <MailCheck className="w-4 h-4" />
                  {resending
                    ? isAr
                      ? "جاري الإرسال..."
                      : "Sending..."
                    : isAr
                      ? "أرسل رابط تفعيل جديد"
                      : "Send New Link"}
                </button>
              )}
              <Link href="/" className="ml-btn-secondary px-5 py-2.5 text-sm">
                {isAr ? "الصفحة الرئيسية" : "Back Home"}
              </Link>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

export default function VerifyEmailPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-[calc(100vh-4rem)] flex items-center justify-center">
          <Loader2 className="w-8 h-8 animate-spin" />
        </div>
      }
    >
      <VerifyEmailInner />
    </Suspense>
  );
}
