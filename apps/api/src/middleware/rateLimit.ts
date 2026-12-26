import type { FastifyReply, FastifyRequest } from "fastify";

interface BucketEntry {
  count: number;
  resetAt: number;
}

const buckets = new Map<string, BucketEntry>();

// Periodic cleanup of expired rate-limit entries to keep memory bounded
setInterval(() => {
  const now = Date.now();
  for (const [key, entry] of buckets.entries()) {
    if (entry.resetAt <= now) {
      buckets.delete(key);
    }
  }
}, 10 * 60 * 1000).unref();

/**
 * Lightweight sliding-window IP rate limiter for sensitive auth endpoints.
 * Bypassed only in automated `NODE_ENV=test` runs.
 */
export function createIpRateLimiter(params: {
  name: string;
  maxRequests: number;
  windowMs: number;
}) {
  return async (request: FastifyRequest, reply: FastifyReply): Promise<void> => {
    if (process.env.NODE_ENV === "test") return;

    const ip = request.ip || "unknown";
    const key = `${params.name}:${ip}`;
    const now = Date.now();

    const existing = buckets.get(key);
    if (!existing || existing.resetAt <= now) {
      buckets.set(key, { count: 1, resetAt: now + params.windowMs });
      return;
    }

    if (existing.count >= params.maxRequests) {
      const retryAfterSeconds = Math.max(
        1,
        Math.ceil((existing.resetAt - now) / 1000)
      );
      reply.header("Retry-After", String(retryAfterSeconds));
      return reply.status(429).send({
        error: "TOO_MANY_REQUESTS",
        message: "Too many attempts. Please wait a moment and try again.",
        retryAfterSeconds,
      });
    }

    existing.count += 1;
  };
}
