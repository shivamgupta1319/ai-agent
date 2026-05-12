import "dotenv/config";
import path from "path";
import Fastify from "fastify";
import cors from "@fastify/cors";
import { Server as SocketServer } from "socket.io";
import { createBullBoard } from "@bull-board/api";
import { BullMQAdapter } from "@bull-board/api/bullMQAdapter";
import { FastifyAdapter } from "@bull-board/fastify";
import fastifyStatic from "@fastify/static";
import fastifyView from "@fastify/view";
import ejs from "ejs";
import { runRoutes } from "./routes/runs";
import { setSocketServer } from "./logger";
import { getAgentQueue } from "@agent-system/shared";

const PORT = parseInt(process.env.PORT || "3001", 10);
const HOST = process.env.HOST || "0.0.0.0";

async function bootstrap() {
  const fastify = Fastify({ logger: true });

  // Debug Hook
  fastify.addHook("onRequest", async (request) => {
    console.log(`[API] 📥 ${request.method} ${request.url}`);
  });

  // CORS — Permissive in dev to allow network access
  await fastify.register(cors, {
    origin: true,
    methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
  });

  // ── Bull Board Requirements ────────────────────────────────────────────────
  await fastify.register(fastifyStatic, {
    root: path.join(__dirname, "../public"),
  });
  await fastify.register(fastifyView, {
    engine: { ejs },
  });

  // ── Bull Board queue monitoring UI ──────────────────────────────────────────
  const serverAdapter = new FastifyAdapter();
  serverAdapter.setBasePath("/admin/queues");

  createBullBoard({
    queues: [new BullMQAdapter(getAgentQueue())],
    serverAdapter,
  });

  await fastify.register(serverAdapter.registerPlugin(), {
    prefix: "/admin/queues",
  });

  // ── API routes ───────────────────────────────────────────────────────────────
  await fastify.register(runRoutes);

  // Health check
  fastify.get("/health", async () => ({
    status: "ok",
    ts: Date.now(),
    queueMode: process.env.USE_QUEUE === "true",
  }));

  // ── Socket.IO ────────────────────────────────────────────────────────────────
  await fastify.ready();
  const io = new SocketServer(fastify.server, {
    cors: {
      origin: process.env.CORS_ORIGIN || "http://localhost:3000",
      methods: ["GET", "POST"],
    },
  });

  setSocketServer(io);

  io.on("connection", (socket: any) => {
    fastify.log.info(`[WS] Client connected: ${socket.id}`);

    socket.on("subscribe", (runId: string) => {
      socket.join(runId);
      fastify.log.info(`[WS] ${socket.id} subscribed to run: ${runId}`);
    });

    socket.on("disconnect", () => {
      fastify.log.info(`[WS] Client disconnected: ${socket.id}`);
    });
  });

  // ── Start listening ──────────────────────────────────────────────────────────
  try {
    console.log(`[API] 🔌 Binding to ${HOST}:${PORT}...`);
    await fastify.listen({ port: PORT, host: HOST });
    
    console.log(`\n🚀 API Gateway running at http://${HOST}:${PORT}`);
    console.log(`📡 WebSocket ready`);
    console.log(`📊 Bull Board:  http://localhost:${PORT}/admin/queues`);
    console.log(`💊 Health:      http://localhost:${PORT}/health\n`);
  } catch (err) {
    fastify.log.error(err);
    process.exit(1);
  }
}

bootstrap().catch((err) => {
  console.error("Failed to start API:", err);
  process.exit(1);
});
