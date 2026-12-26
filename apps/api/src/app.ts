import path from "path";
import Fastify, { type FastifyInstance } from "fastify";
import cors from "@fastify/cors";
import cookie from "@fastify/cookie";
import jwt from "@fastify/jwt";
import multipart from "@fastify/multipart";
import fastifyStatic from "@fastify/static";
import { config } from "./config.js";
import { isOriginAllowed } from "./lib/cors.js";
import { authRoutes } from "./routes/auth.js";
import { catalogRoutes } from "./routes/catalog.js";
import { adminRoutes } from "./routes/admin.js";
import { aiAndCommunityRoutes } from "./routes/ai-community.js";
import { gameRoutes } from "./routes/games.js";
import { onlineRoutes } from "./routes/online.js";
import { mediaAndContentRoutes } from "./routes/media-content.js";
import { letterRushRoutes } from "./routes/letter-rush.js";
import { hexLettersRoutes } from "./routes/hex-letters.js";
import { codenamesRoutes } from "./routes/codenames.js";
import { bluffLoopRoutes } from "./routes/bluff-loop.js";
import { millionaireRoutes } from "./routes/millionaire.js";
import { spyLoopRoutes } from "./routes/spy-loop.js";
import { auctionRoutes } from "./routes/auction.js";
import { prisma } from "./lib/prisma.js";

export async function buildApp(): Promise<FastifyInstance> {
  const app = Fastify({
    logger: process.env.NODE_ENV !== "test",
    trustProxy: true,
  });

  await app.register(cors, {
    origin: (origin, cb) => {
      if (isOriginAllowed(origin)) {
        return cb(null, true);
      }
      return cb(new Error("Not allowed by CORS"), false);
    },
    methods: ["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
    credentials: true,
  });

  await app.register(cookie, {
    secret: config.cookieSecret,
  });

  await app.register(jwt, {
    secret: config.jwtSecret,
  });

  await app.register(multipart, {
    limits: {
      fileSize: 25 * 1024 * 1024, // 25 MB for audio/video/image uploads
    },
  });

  await app.register(fastifyStatic, {
    root: path.resolve(process.cwd(), "uploads"),
    prefix: "/uploads/",
    decorateReply: false,
    setHeaders: (res) => {
      res.setHeader("X-Content-Type-Options", "nosniff");
    },
  });

  app.addHook("onSend", async (_request, reply, payload) => {
    reply.header("X-Content-Type-Options", "nosniff");
    reply.header("X-Frame-Options", "DENY");
    reply.header("Referrer-Policy", "strict-origin-when-cross-origin");
    reply.header("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
    return payload;
  });

  app.setErrorHandler((err: unknown, request, reply) => {
    const typedErr = err as { statusCode?: number; code?: string; message?: string };
    const statusCode =
      typeof typedErr?.statusCode === "number" ? typedErr.statusCode : 500;
    const errMessage =
      err instanceof Error ? err.message : typedErr?.message || "";

    if (statusCode >= 500) {
      request.log.error(err);
      return reply.status(500).send({
        error: "INTERNAL_ERROR",
        message: config.isProd
          ? "An unexpected error occurred"
          : errMessage || "Internal server error",
      });
    }

    return reply.status(statusCode).send({
      error: typedErr?.code || "REQUEST_ERROR",
      message: errMessage || "Request failed",
    });
  });

  app.get("/api/health", async (_request, reply) => {
    try {
      await prisma.$queryRaw`SELECT 1`;
      return reply.send({
        status: "ok",
        service: "mindloop-api",
        ...(config.isProd
          ? {}
          : {
              freeMode: config.freeMode,
              mediaStorage: config.mediaStorage,
              emailConfigured: Boolean(config.resendApiKey),
            }),
        timestamp: new Date().toISOString(),
      });
    } catch {
      return reply.status(503).send({ status: "degraded" });
    }
  });

  await app.register(authRoutes);
  await app.register(catalogRoutes);
  await app.register(adminRoutes);
  await app.register(aiAndCommunityRoutes);
  await app.register(gameRoutes);
  await app.register(onlineRoutes);
  await app.register(mediaAndContentRoutes);
  await app.register(letterRushRoutes);
  await app.register(hexLettersRoutes);
  await app.register(codenamesRoutes);
  await app.register(bluffLoopRoutes);
  await app.register(millionaireRoutes);
  await app.register(spyLoopRoutes);
  await app.register(auctionRoutes);

  return app;
}
