import crypto from "crypto";
import { Resend } from "resend";
import { config } from "../config.js";

export const EMAIL_VERIFICATION_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
export const EMAIL_RESEND_COOLDOWN_MS = 60 * 1000; // 60 seconds

let cachedResend: Resend | null = null;

function getResendClient(): Resend | null {
  if (!config.resendApiKey) return null;
  if (!cachedResend) {
    cachedResend = new Resend(config.resendApiKey);
  }
  return cachedResend;
}

export function hashVerificationToken(rawToken: string): string {
  return crypto.createHash("sha256").update(rawToken.trim()).digest("hex");
}

export function generateEmailVerificationToken(): {
  rawToken: string;
  tokenHash: string;
  expiresAt: Date;
} {
  const rawToken = crypto.randomBytes(32).toString("hex");
  return {
    rawToken,
    tokenHash: hashVerificationToken(rawToken),
    expiresAt: new Date(Date.now() + EMAIL_VERIFICATION_TTL_MS),
  };
}

function escapeHtml(input: string): string {
  return input
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export async function sendVerificationEmail(params: {
  to: string;
  firstName: string;
  lang: "AR" | "EN";
  rawToken: string;
}): Promise<{ sent: boolean; id?: string; reason?: string }> {
  const verifyUrl = `${config.webOrigin}/verify-email?token=${encodeURIComponent(
    params.rawToken
  )}`;

  const client = getResendClient();
  if (!client) {
    if (!config.isProd && process.env.NODE_ENV !== "test") {
      console.info(
        `[MindLoop Email DEV] RESEND_API_KEY not set — verification URL for ${params.to}: ${verifyUrl}`
      );
    }
    return { sent: false, reason: "RESEND_NOT_CONFIGURED" };
  }

  const isAr = params.lang === "AR";
  const safeName = escapeHtml(params.firstName || (isAr ? "صديقنا" : "Player"));
  const subject = isAr
    ? "تأكيد بريدك الإلكتروني في MindLoop ✨"
    : "Verify your MindLoop email address ✨";

  const html = isAr
    ? `
<!DOCTYPE html>
<html lang="ar" dir="rtl">
  <body style="margin:0;padding:24px;background:#0d0b14;color:#f8fafc;font-family:Segoe UI,Tahoma,Arial,sans-serif;">
    <div style="max-width:560px;margin:0 auto;background:#161325;border:1px solid #2e2847;border-radius:20px;padding:32px;">
      <div style="font-size:24px;font-weight:900;color:#e11d48;margin-bottom:8px;">MindLoop</div>
      <h1 style="font-size:22px;margin:0 0 12px;color:#ffffff;">أهلاً ${safeName}! 👋</h1>
      <p style="font-size:15px;line-height:1.7;color:#cbd5e1;margin:0 0 24px;">
        شكراً لانضمامك إلى منصة <strong>MindLoop</strong> للألعاب الجماعية والمسابقات الثقافية!
        اضغط على الزر بالأسفل لتأكيد بريدك الإلكتروني وتفعيل إنشاء غرف الأونلاين والـ QR وإضافة فئات المجتمع.
      </p>
      <div style="text-align:center;margin:28px 0;">
        <a href="${verifyUrl}" style="display:inline-block;background:linear-gradient(135deg,#e11d48,#f43f5e);color:#ffffff;text-decoration:none;font-weight:800;font-size:15px;padding:14px 32px;border-radius:14px;">
          تأكيد البريد الإلكتروني الآن
        </a>
      </div>
      <p style="font-size:12px;line-height:1.6;color:#94a3b8;margin:20px 0 0;">
        الرابط صالح لمدة 24 ساعة. إذا لم يعمل الزر، انسخ الرابط التالي في المتصفح:<br/>
        <a href="${verifyUrl}" style="color:#fb7185;word-break:break-all;">${verifyUrl}</a>
      </p>
    </div>
  </body>
</html>`
    : `
<!DOCTYPE html>
<html lang="en" dir="ltr">
  <body style="margin:0;padding:24px;background:#0d0b14;color:#f8fafc;font-family:Segoe UI,Helvetica,Arial,sans-serif;">
    <div style="max-width:560px;margin:0 auto;background:#161325;border:1px solid #2e2847;border-radius:20px;padding:32px;">
      <div style="font-size:24px;font-weight:900;color:#e11d48;margin-bottom:8px;">MindLoop</div>
      <h1 style="font-size:22px;margin:0 0 12px;color:#ffffff;">Welcome, ${safeName}! 👋</h1>
      <p style="font-size:15px;line-height:1.7;color:#cbd5e1;margin:0 0 24px;">
        Thanks for joining <strong>MindLoop</strong>! Click the button below to verify your email address and unlock hosting Online/TV QR rooms and submitting community categories.
      </p>
      <div style="text-align:center;margin:28px 0;">
        <a href="${verifyUrl}" style="display:inline-block;background:linear-gradient(135deg,#e11d48,#f43f5e);color:#ffffff;text-decoration:none;font-weight:800;font-size:15px;padding:14px 32px;border-radius:14px;">
          Verify Email Address
        </a>
      </div>
      <p style="font-size:12px;line-height:1.6;color:#94a3b8;margin:20px 0 0;">
        This link expires in 24 hours. If the button doesn't work, paste this link in your browser:<br/>
        <a href="${verifyUrl}" style="color:#fb7185;word-break:break-all;">${verifyUrl}</a>
      </p>
    </div>
  </body>
</html>`;

  try {
    const { data, error } = await client.emails.send({
      from: config.resendFromEmail,
      to: [params.to],
      subject,
      html,
    });

    if (error) {
      console.error("[MindLoop Resend Error]", error);
      return { sent: false, reason: error.message || "RESEND_ERROR" };
    }

    return { sent: true, id: data?.id };
  } catch (err) {
    console.error("[MindLoop Resend Exception]", err);
    return {
      sent: false,
      reason: err instanceof Error ? err.message : "RESEND_EXCEPTION",
    };
  }
}
