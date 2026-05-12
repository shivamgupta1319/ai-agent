import Redis from "ioredis";

let client: Redis | null = null;

function getRedisClient(): Redis {
  if (!client) {
    const host = process.env.REDIS_HOST || "localhost";
    const port = parseInt(process.env.REDIS_PORT || "6379", 10);
    console.log(`[WorkingMemory] 🔌 Connecting to Redis at ${host}:${port}...`);
    client = new Redis({
      host,
      port,
      password: process.env.REDIS_PASSWORD,
      lazyConnect: true,
      enableOfflineQueue: true,
    });

    client.on("error", (err) => {
      // Log but don't crash — working memory degrades gracefully
      console.warn(`[WorkingMemory] Redis error: ${err.message}`);
    });
  }
  return client;
}

// Create a separate client for Pub/Sub (cannot share with normal commands)
let subClient: Redis | null = null;
function getSubClient(): Redis {
  if (!subClient) {
    console.log(`[WorkingMemory] 📣 Initializing Redis Pub/Sub client...`);
    subClient = getRedisClient().duplicate();
  }
  return subClient;
}

/**
 * Working Memory — short-lived, fast, in-memory context for a single agent run.
 * Uses Redis hashes keyed by runId. Each key expires after 24h.
 */
export class WorkingMemory {
  private redis: Redis;
  private readonly TTL_SECONDS = 60 * 60 * 24; // 24 hours

  constructor() {
    this.redis = getRedisClient();
  }

  private key(runId: string): string {
    return `run:${runId}:context`;
  }

  /** Store a named value in the working memory for a run */
  async set(runId: string, field: string, value: unknown): Promise<void> {
    try {
      const k = this.key(runId);
      await this.redis.hset(k, field, JSON.stringify(value));
      await this.redis.expire(k, this.TTL_SECONDS);
    } catch {
      // Silently degrade — agents can work without working memory
    }
  }

  /** Retrieve a named value from working memory */
  async get<T>(runId: string, field: string): Promise<T | null> {
    try {
      const raw = await this.redis.hget(this.key(runId), field);
      return raw ? (JSON.parse(raw) as T) : null;
    } catch {
      return null;
    }
  }

  /** Retrieve all fields for a run */
  async getAll(runId: string): Promise<Record<string, unknown>> {
    try {
      const raw = await this.redis.hgetall(this.key(runId));
      return Object.fromEntries(
        Object.entries(raw).map(([k, v]) => [k, JSON.parse(v)]),
      );
    } catch {
      return {};
    }
  }

  /** Append a log entry to a run's task history list */
  async appendTaskLog(
    runId: string,
    entry: { task: string; result: "success" | "failure"; details?: string },
  ): Promise<void> {
    try {
      const logKey = `run:${runId}:task_log`;
      await this.redis.rpush(
        logKey,
        JSON.stringify({ ...entry, ts: Date.now() }),
      );
      await this.redis.expire(logKey, this.TTL_SECONDS);
    } catch {
      /* degrade gracefully */
    }
  }

  /** Get the full task log for a run */
  async getTaskLog(
    runId: string,
  ): Promise<
    Array<{ task: string; result: string; details?: string; ts: number }>
  > {
    try {
      const entries = await this.redis.lrange(`run:${runId}:task_log`, 0, -1);
      return entries.map((e) => JSON.parse(e));
    } catch {
      return [];
    }
  }

  /** Clear all working memory for a run */
  async clear(runId: string): Promise<void> {
    try {
      await this.redis.del(
        this.key(runId),
        `run:${runId}:task_log`,
        `run:${runId}:status`,
        `run:${runId}:logs`,
      );
    } catch {
      /* no-op */
    }
  }

  // ─── Status & Real-time Logs ─────────────────────────────────────────────

  async setStatus(runId: string, status: string): Promise<void> {
    try {
      console.log(
        `[WorkingMemory] 🏷️  Updating status for ${runId}: ${status}`,
      );
      await this.redis.set(
        `run:${runId}:status`,
        status,
        "EX",
        this.TTL_SECONDS,
      );
      // Also publish an event so the API knows the status changed
      await this.redis.publish(
        `run:${runId}:events`,
        JSON.stringify({ type: "status", status }),
      );
    } catch (err: any) {
      console.error(`[WorkingMemory] ❌ Failed to set status: ${err.message}`);
    }
  }

  async getStatus(runId: string): Promise<string | null> {
    try {
      return await this.redis.get(`run:${runId}:status`);
    } catch {
      return null;
    }
  }

  /** Pushes a log to a list (persistence) and publishes to a channel (real-time) */
  async log(runId: string, level: string, message: string): Promise<void> {
    try {
      const entry = { timestamp: Date.now(), level, message };
      const raw = JSON.stringify(entry);
      const logKey = `run:${runId}:logs`;

      await this.redis.rpush(logKey, raw);
      await this.redis.expire(logKey, this.TTL_SECONDS);

      // Real-time broadcast
      await this.redis.publish(
        `run:${runId}:events`,
        JSON.stringify({ type: "log", ...entry }),
      );
    } catch {
      /* ignore */
    }
  }

  async getLogs(runId: string): Promise<any[]> {
    try {
      const logs = await this.redis.lrange(`run:${runId}:logs`, 0, -1);
      return logs.map((l) => JSON.parse(l));
    } catch {
      return [];
    }
  }

  /** Listens for real-time events for a run */
  onEvent(runId: string, callback: (event: any) => void): void {
    const sub = getSubClient();
    const channel = `run:${runId}:events`;

    console.log(
      `[WorkingMemory] 👂 Listening for events on channel: ${channel}`,
    );
    sub
      .subscribe(channel)
      .then(() => {
        console.log(`[WorkingMemory] ✅ Subscribed to ${channel}`);
      })
      .catch((err) => {
        console.error(`[WorkingMemory] ❌ Subscription failed: ${err.message}`);
      });

    const handler = (chan: string, message: string) => {
      if (chan === channel) {
        callback(JSON.parse(message));
      }
    };

    sub.on("message", handler);
  }
}
