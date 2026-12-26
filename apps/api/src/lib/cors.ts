import { config } from "../config.js";

const LOCAL_OR_LAN_ORIGIN_RE =
  /^http:\/\/(localhost|127\.0\.0\.1|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+|100\.\d+\.\d+\.\d+):\d+$/;

export function isOriginAllowed(origin: string | undefined): boolean {
  if (!origin) return true;
  const normalized = origin.replace(/\/+$/, "");

  if (config.allowedOrigins.includes(normalized)) {
    return true;
  }

  // Always allow local & LAN origins during development/testing
  if (!config.isProd && LOCAL_OR_LAN_ORIGIN_RE.test(normalized)) {
    return true;
  }

  return false;
}
