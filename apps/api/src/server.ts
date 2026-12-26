import { Server as SocketIOServer } from "socket.io";
import { buildApp } from "./app.js";
import { config } from "./config.js";
import { isOriginAllowed } from "./lib/cors.js";
import { attachSocketAuthMiddleware } from "./realtime/socketAuth.js";
import { OnlineRoomManager } from "./realtime/roomManager.js";
import { letterRushManager } from "./realtime/letterRushManager.js";
import { hexLettersManager } from "./realtime/hexLettersManager.js";
import { codenamesManager } from "./realtime/codenamesManager.js";
import { bluffLoopManager } from "./realtime/bluffLoopManager.js";
import { millionaireManager } from "./realtime/millionaireManager.js";
import { spyLoopManager } from "./realtime/spyLoopManager.js";
import { auctionManager } from "./realtime/auctionManager.js";

async function start() {
  const app = await buildApp();

  const io = new SocketIOServer(app.server, {
    cors: {
      origin: (origin, cb) => {
        if (isOriginAllowed(origin)) {
          return cb(null, true);
        }
        return cb(new Error("Not allowed by Socket CORS"), false);
      },
      credentials: true,
    },
  });

  attachSocketAuthMiddleware(io, app);

  new OnlineRoomManager(io);
  letterRushManager.attachIO(io);
  hexLettersManager.attachIO(io);
  codenamesManager.attachIO(io);
  bluffLoopManager.attachIO(io);
  millionaireManager.attachIO(io);
  spyLoopManager.attachIO(io);
  auctionManager.attachIO(io);

  await app.listen({ port: config.port, host: config.host });
  app.log.info(
    `🚀 MindLoop API + Socket.IO running on http://${config.host}:${config.port}`
  );
}

start().catch((err) => {
  console.error("Failed to start MindLoop API:", err);
  process.exit(1);
});
