import "dotenv/config";

export const config = {
  port: Number(process.env.API_PORT || 4100),
  host: process.env.API_HOST || "0.0.0.0",
  webOrigin: process.env.WEB_ORIGIN || "http://localhost:3000",
  jwtSecret:
    process.env.JWT_SECRET ||
    "mindloop-dev-jwt-secret-key-min-32-characters-long",
  cookieSecret:
    process.env.COOKIE_SECRET ||
    "mindloop-dev-cookie-secret-key-min-32-characters",
  freeMode: (process.env.FREE_MODE || "true").toLowerCase() === "true",
  mediaStorage: process.env.MEDIA_STORAGE || "local",
  mediaBaseUrl: process.env.MEDIA_BASE_URL || "http://localhost:4100/uploads",
  geminiApiKey: process.env.GEMINI_API_KEY || "",
  geminiModel: process.env.GEMINI_MODEL || "gemini-2.5-flash",
  isProd: process.env.NODE_ENV === "production",
} as const;
