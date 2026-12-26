import "dotenv/config";

const isProd = process.env.NODE_ENV === "production";
const rawWebOrigin = (process.env.WEB_ORIGIN || "http://localhost:3000").replace(
  /\/+$/,
  ""
);

const extraOrigins = (process.env.CORS_ORIGINS || "")
  .split(",")
  .map((s) => s.trim().replace(/\/+$/, ""))
  .filter(Boolean);

const allowedOrigins = Array.from(new Set([rawWebOrigin, ...extraOrigins]));

const cookieDomain = process.env.COOKIE_DOMAIN?.trim() || undefined;
const rawSameSite = process.env.COOKIE_SAME_SITE?.trim().toLowerCase();
const cookieSameSite: "lax" | "none" | "strict" =
  rawSameSite === "none" || rawSameSite === "strict" || rawSameSite === "lax"
    ? rawSameSite
    : isProd && !cookieDomain
      ? "none"
      : "lax";

const uploadthingToken = process.env.UPLOADTHING_TOKEN?.trim() || "";

export const config = {
  port: Number(process.env.PORT || process.env.API_PORT || 4100),
  host: process.env.API_HOST || "0.0.0.0",
  webOrigin: rawWebOrigin,
  allowedOrigins,
  jwtSecret:
    process.env.JWT_SECRET ||
    "mindloop-dev-jwt-secret-key-min-32-characters-long",
  cookieSecret:
    process.env.COOKIE_SECRET ||
    "mindloop-dev-cookie-secret-key-min-32-characters",
  cookieDomain,
  cookieSameSite,
  freeMode: (process.env.FREE_MODE || "true").toLowerCase() === "true",
  mediaStorage:
    process.env.MEDIA_STORAGE || (uploadthingToken ? "uploadthing" : "local"),
  mediaBaseUrl: (
    process.env.MEDIA_BASE_URL || "http://localhost:4100/uploads"
  ).replace(/\/+$/, ""),
  uploadthingToken,
  resendApiKey: process.env.RESEND_API_KEY?.trim() || "",
  resendFromEmail:
    process.env.RESEND_FROM_EMAIL?.trim() ||
    "MindLoop <noreply@mindloop.moha5o.me>",
  geminiApiKey: process.env.GEMINI_API_KEY || "",
  geminiModel: process.env.GEMINI_MODEL || "gemini-2.5-flash",
  isProd,
} as const;
