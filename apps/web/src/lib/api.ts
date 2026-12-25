export const API_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:4100";

const CONFIGURED_WS_URL =
  process.env.NEXT_PUBLIC_WS_URL ||
  process.env.NEXT_PUBLIC_API_URL ||
  "http://localhost:4100";

function isLocalhostUrl(url: string): boolean {
  return /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/i.test(url);
}

/**
 * Resolves the API base URL at runtime.
 * If opened from a phone on the same Wi-Fi (e.g. http://192.168.1.161:3000) while
 * NEXT_PUBLIC_API_URL still defaults to localhost:4100, automatically rewrite to
 * http://<current-lan-host>:4100 so phones connect seamlessly!
 */
export function getApiUrl(): string {
  if (typeof window !== "undefined") {
    const host = window.location.hostname;
    if (host && host !== "localhost" && host !== "127.0.0.1" && isLocalhostUrl(API_URL)) {
      const portMatch = API_URL.match(/:(\d+)/);
      const port = portMatch ? portMatch[1] : "4100";
      return `${window.location.protocol}//${host}:${port}`;
    }
  }
  return API_URL;
}

export function getWsUrl(): string {
  if (typeof window !== "undefined") {
    const host = window.location.hostname;
    if (
      host &&
      host !== "localhost" &&
      host !== "127.0.0.1" &&
      isLocalhostUrl(CONFIGURED_WS_URL)
    ) {
      const portMatch = CONFIGURED_WS_URL.match(/:(\d+)/);
      const port = portMatch ? portMatch[1] : "4100";
      return `${window.location.protocol}//${host}:${port}`;
    }
  }
  return CONFIGURED_WS_URL;
}

/**
 * Rewrites uploaded localhost media URLs to the active LAN API host when viewed on phones.
 */
export function resolveMediaUrl(url: string | null | undefined): string {
  if (!url) return "";
  if (url.startsWith("/uploads/")) {
    return `${getApiUrl()}${url}`;
  }
  if (typeof window !== "undefined" && isLocalhostUrl(url)) {
    const host = window.location.hostname;
    if (host && host !== "localhost" && host !== "127.0.0.1") {
      return url.replace(/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?/i, getApiUrl());
    }
  }
  return url;
}

export class ApiError extends Error {
  status: number;
  code: string;
  details?: Record<string, string[]>;

  constructor(
    status: number,
    code: string,
    message: string,
    details?: Record<string, string[]>
  ) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const res = await fetch(`${getApiUrl()}${path}`, {
    ...options,
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new ApiError(
      res.status,
      data.error || "API_ERROR",
      data.message || "Request failed",
      data.details
    );
  }
  return data as T;
}
