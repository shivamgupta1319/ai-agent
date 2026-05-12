import 'dotenv/config';
import { Worker, Job } from 'bullmq';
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
import {
  AGENT_QUEUE_NAME,
  AgentJobData,
  AgentJobResult,
  createRedisConnection,
} from '@agent-system/shared';

const CONCURRENCY = parseInt(process.env.WORKER_CONCURRENCY || '2', 10);

console.log(`\n🔧 Agent Worker starting...`);
console.log(`   Queue  : ${AGENT_QUEUE_NAME}`);
console.log(`   Concurrency: ${CONCURRENCY}`);
console.log(`   Redis  : ${process.env.REDIS_HOST || 'localhost'}:${process.env.REDIS_PORT || 6379}\n`);

// Build the tool registry once — reused across all jobs in this worker
const registry = new ToolRegistry([
  ReadFileTool,
  WriteFileTool,
  RunCommandTool,
  BrowserScreenshotTool,
  ExtractDOMTool,
]);

const worker = new Worker<AgentJobData, AgentJobResult>(
  AGENT_QUEUE_NAME,
  async (job: Job<AgentJobData, AgentJobResult>) => {
    const { runId, goal } = job.data;
    console.log(`[Worker] 🚀 Processing job ${job.id} | runId: ${runId}`);
    console.log(`[Worker] 🎯 Goal: ${goal}`);

    const memory = new MemoryManager();
    console.log(`[Worker] 🧠 MemoryManager initialized for ${runId}`);
    
    const orchestrator = new AgentOrchestrator(registry, memory);
    console.log(`[Worker] 🤖 Orchestrator ready for ${runId}`);

    let originalConsole: typeof console | null = null;
    try {
      await memory.setRunStatus(runId, 'running');
      await memory.addLog(runId, 'info', '🚀 Agent started processing goal...');
      
      // Monkey patch console to capture agent logs and sync to Redis
      originalConsole = { ...console };
      console.log = (...args) => {
        originalConsole!.log(...args);
        memory.addLog(runId, 'info', args.join(' '));
      };
      console.error = (...args) => {
        originalConsole!.error(...args);
        memory.addLog(runId, 'error', args.join(' '));
      };

      await orchestrator.run(goal, runId);
      
      await memory.setRunStatus(runId, 'completed');
      await memory.addLog(runId, 'success', '✅ Goal achieved successfully!');
      
      if (originalConsole) {
        Object.assign(console, originalConsole);
      }

      console.log(`[Worker] ✅ Job ${job.id} completed`);
      return { runId, status: 'completed' };
    } catch (err: any) {
      await memory.setRunStatus(runId, 'failed');
      await memory.addLog(runId, 'error', `❌ Agent failed: ${err.message}`);
      
      if (originalConsole) {
        Object.assign(console, originalConsole);
      }
      
      console.error(`[Worker] ❌ Job ${job.id} failed: ${err.message}`);
      throw err; // Re-throw so BullMQ handles retry logic
    }
  },
  {
    connection: createRedisConnection(),
    concurrency: CONCURRENCY,
  }
);

// ─── Worker lifecycle events ──────────────────────────────────────────────────

worker.on('ready', () => {
  console.log(`[Worker] ✅ Worker is ready and connected to Redis`);
});

worker.on('active', (job: any) => {
  console.log(`[Worker] ⚡ Job ${job.id} is now active`);
});

worker.on('completed', (job: any) => {
  console.log(`[Worker] ✅ Job ${job.id} done`);
});

worker.on('failed', (job: any | undefined, err: Error) => {
  console.error(`[Worker] ❌ Job ${job?.id} failed after retries: ${err.message}`);
});

worker.on('stalled', (jobId: string) => {
  console.warn(`[Worker] ⚠️  Job ${jobId} stalled — will be retried`);
});

// ─── Graceful shutdown ────────────────────────────────────────────────────────

async function shutdown() {
  console.log('\n[Worker] Shutting down gracefully...');
  await worker.close();
  console.log('[Worker] Done. Goodbye.');
  process.exit(0);
}

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
