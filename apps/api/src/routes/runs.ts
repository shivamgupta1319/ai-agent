import { FastifyInstance } from 'fastify';
import { AgentOrchestrator } from '@agent-system/agents';
import { MemoryManager } from '@agent-system/memory';
import {
  ToolRegistry,
  ReadFileTool,
  WriteFileTool,
  RunCommandTool,
  BrowserScreenshotTool,
  ExtractDOMTool,
} from '@agent-system/tools';
import { getAgentQueue } from '@agent-system/shared';
import { createRun, getRun, getAllRuns, updateRunStatus, appendLog } from '../store';
import { createRunLogger, getSocketServer } from '../logger';

const USE_QUEUE = process.env.USE_QUEUE === 'true';

export async function runRoutes(fastify: FastifyInstance) {
  // POST /api/runs — Start a new agent run
  fastify.post<{ Body: { goal: string } }>('/api/runs', async (request, reply) => {
    const { goal } = request.body;

    if (!goal || typeof goal !== 'string' || goal.trim().length === 0) {
      return reply.status(400).send({ error: 'goal is required' });
    }

    const run = createRun(goal.trim());

    if (USE_QUEUE) {
      // ── Queue mode: hand off to dedicated worker process ────────────────────
      console.log(`[API] 🚀 Starting enqueue process for run ${run.id}`);
      const queue = getAgentQueue();
      const memory = new MemoryManager();
      
      // Subscribe to events BEFORE enqueuing to catch the first logs
      console.log(`[API] 👂 Subscribing to events for run ${run.id}`);
      memory.onRunEvent(run.id, (event: any) => {
        console.log(`[API] 📬 Received worker event for ${run.id}:`, event.type);
        if (event.type === 'status') {
          updateRunStatus(run.id, event.status);
          
          // Emit status update to WebSockets
          const io = getSocketServer();
          if (io) {
            console.log(`[API] 📡 Forwarding status update to UI: ${event.status}`);
            io.to(run.id).emit('status', { runId: run.id, status: event.status });
          }
        } else if (event.type === 'log') {
          const { level, message, timestamp } = event;
          appendLog(run.id, { level, message });
          
          // Emit to WebSockets for live UI updates
          const io = getSocketServer();
          if (io) {
            console.log(`[API] 📡 Forwarding log to UI: ${message.substring(0, 30)}...`);
            io.to(run.id).emit('log', { runId: run.id, level, message, timestamp });
          }
        }
      });

      console.log(`[API] 📦 Adding job to BullMQ...`);
      await queue.add('run-goal', { runId: run.id, goal: goal.trim() }, { jobId: run.id });
      console.log(`[API] ✅ Job added to queue for run ${run.id}`);
      
      updateRunStatus(run.id, 'pending');
    } else {
      // ── Inline mode: run in the same process (dev / no-Redis fallback) ──────
      setImmediate(async () => {
        const logger = createRunLogger(run.id);
        const restoreConsole = logger.patchConsole();
        updateRunStatus(run.id, 'running');
        try {
          const registry = new ToolRegistry([
            ReadFileTool, WriteFileTool, RunCommandTool,
            BrowserScreenshotTool, ExtractDOMTool,
          ]);
          const memory = new MemoryManager();
          const orchestrator = new AgentOrchestrator(registry, memory);
          await orchestrator.run(goal.trim(), run.id);
          updateRunStatus(run.id, 'completed');
          logger.success(`Run ${run.id} completed.`);
        } catch (err: any) {
          updateRunStatus(run.id, 'failed');
          logger.error(`Run ${run.id} failed: ${err.message}`);
        } finally {
          restoreConsole();
        }
      });
    }

    return reply.status(202).send({ runId: run.id, status: run.status });
  });

  // GET /api/runs — List all runs
  fastify.get('/api/runs', async (_request, reply) => {
    return reply.send(getAllRuns().map(r => ({
      id: r.id,
      goal: r.goal,
      status: r.status,
      createdAt: r.createdAt,
      updatedAt: r.updatedAt,
      logCount: r.logs.length,
    })));
  });

  // GET /api/runs/:id — Get a specific run with full logs
  fastify.get<{ Params: { id: string } }>('/api/runs/:id', async (request, reply) => {
    const run = getRun(request.params.id);
    if (!run) return reply.status(404).send({ error: 'Run not found' });
    return reply.send(run);
  });

  // GET /api/queue/stats — Queue statistics
  fastify.get('/api/queue/stats', async (_request, reply) => {
    try {
      const queue = getAgentQueue();
      const [waiting, active, completed, failed, delayed] = await Promise.all([
        queue.getWaitingCount(),
        queue.getActiveCount(),
        queue.getCompletedCount(),
        queue.getFailedCount(),
        queue.getDelayedCount(),
      ]);
      return reply.send({ waiting, active, completed, failed, delayed });
    } catch {
      return reply.send({ error: 'Queue unavailable (Redis not connected)' });
    }
  });
}
