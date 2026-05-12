import { Queue, QueueEvents } from 'bullmq';
import Redis from 'ioredis';

// ─── Shared job payload types ─────────────────────────────────────────────────

export interface AgentJobData {
  runId: string;
  goal: string;
}

export interface AgentJobResult {
  runId: string;
  status: 'completed' | 'failed';
  error?: string;
}

// ─── Queue name constants ─────────────────────────────────────────────────────

export const AGENT_QUEUE_NAME = 'agent-runs';

// ─── Shared Redis connection factory ─────────────────────────────────────────

export function createRedisConnection(): Redis {
  const host = process.env.REDIS_HOST || 'localhost';
  const port = parseInt(process.env.REDIS_PORT || '6379', 10);
  console.log(`[Shared] 🔌 Creating Redis connection to ${host}:${port}...`);
  
  const redis = new Redis({
    host,
    port,
    password: process.env.REDIS_PASSWORD,
    maxRetriesPerRequest: null,
  });

  redis.on('connect', () => console.log(`[Shared] ✅ Redis connected to ${host}:${port}`));
  redis.on('error', (err) => console.error(`[Shared] ❌ Redis connection error: ${err.message}`));
  
  return redis;
}

// ─── Shared Queue instance (for producer side — API) ─────────────────────────

let agentQueue: Queue<AgentJobData, AgentJobResult> | null = null;

export function getAgentQueue(): Queue<AgentJobData, AgentJobResult> {
  if (!agentQueue) {
    console.log(`[Shared] 📦 Initializing BullMQ Queue: ${AGENT_QUEUE_NAME}`);
    agentQueue = new Queue<AgentJobData, AgentJobResult>(AGENT_QUEUE_NAME, {
      connection: createRedisConnection(),
      defaultJobOptions: {
        attempts: 2,              // Retry once on failure
        backoff: { type: 'exponential', delay: 3000 },
        removeOnComplete: { count: 100 },  // Keep last 100 completed jobs
        removeOnFail: { count: 50 },       // Keep last 50 failed jobs
      },
    });
  }
  return agentQueue;
}

// ─── Queue events (for listening to job lifecycle events) ────────────────────

export function createQueueEvents(): QueueEvents {
  return new QueueEvents(AGENT_QUEUE_NAME, {
    connection: createRedisConnection(),
  });
}
