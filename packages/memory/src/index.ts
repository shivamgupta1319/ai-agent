import { v4 as uuidv4 } from 'uuid';
import { WorkingMemory } from './working-memory';
import { LongTermMemory, MemoryType, MemoryEntry } from './long-term-memory';
import { generateEmbedding, prepareTextForEmbedding } from './embeddings';

export { WorkingMemory, LongTermMemory };
export type { MemoryType, MemoryEntry };

/**
 * MemoryManager — unified facade over both Working Memory (Redis)
 * and Long-Term Memory (Qdrant). This is what agents should use.
 *
 * Usage:
 *   const memory = new MemoryManager();
 *   await memory.initialize();  // call once at startup
 *
 *   // Working memory (per-run context)
 *   await memory.setContext(runId, 'architecture', { ... });
 *   const arch = await memory.getContext(runId, 'architecture');
 *
 *   // Long-term memory (persist across runs)
 *   await memory.remember('A fix for missing package.json', 'fix', { task });
 *   const relevant = await memory.recall('how to fix npm build error');
 */
export class MemoryManager {
  private working: WorkingMemory;
  private longTerm: LongTermMemory;

  constructor() {
    this.working = new WorkingMemory();
    this.longTerm = new LongTermMemory();
  }

  /** Initialize the long-term store (creates Qdrant collection if needed) */
  async initialize(): Promise<void> {
    await this.longTerm.initialize();
  }

  // ─── Working Memory (Redis) ───────────────────────────────────────────────

  /** Store a context value for an active run */
  async setContext(runId: string, field: string, value: unknown): Promise<void> {
    await this.working.set(runId, field, value);
  }

  /** Retrieve a context value for an active run */
  async getContext<T>(runId: string, field: string): Promise<T | null> {
    return this.working.get<T>(runId, field);
  }

  /** Get all context values for a run — useful for building LLM prompts */
  async getAllContext(runId: string): Promise<Record<string, unknown>> {
    return this.working.getAll(runId);
  }

  /** Log the outcome of a task execution to the run's history */
  async logTask(runId: string, task: string, result: 'success' | 'failure', details?: string): Promise<void> {
    await this.working.appendTaskLog(runId, { task, result, details });
  }

  /** Get the full task execution history for a run */
  async getTaskHistory(runId: string) {
    return this.working.getTaskLog(runId);
  }

  /** Clean up working memory after a run completes */
  async clearRun(runId: string): Promise<void> {
    await this.working.clear(runId);
  }

  // ─── Shared Run State (Multi-process sync) ───────────────────────────────

  async setRunStatus(runId: string, status: string): Promise<void> {
    await this.working.setStatus(runId, status);
  }

  async getRunStatus(runId: string): Promise<string | null> {
    return this.working.getStatus(runId);
  }

  async addLog(runId: string, level: string, message: string): Promise<void> {
    await this.working.log(runId, level, message);
  }

  async getLogs(runId: string): Promise<any[]> {
    return this.working.getLogs(runId);
  }

  onRunEvent(runId: string, callback: (event: any) => void): void {
    this.working.onEvent(runId, callback);
  }

  // ─── Long-Term Memory (Qdrant) ───────────────────────────────────────────

  /**
   * Persist a piece of knowledge to long-term memory.
   * Will embed the text and store in Qdrant.
   */
  async remember(
    content: string,
    type: MemoryType = 'general',
    metadata: Record<string, unknown> = {}
  ): Promise<void> {
    const prepared = prepareTextForEmbedding(content);
    const embedding = await generateEmbedding(prepared);
    const entry: MemoryEntry = {
      id: uuidv4(),
      type,
      content,
      metadata,
      createdAt: Date.now(),
    };
    await this.longTerm.store(entry, embedding);
  }

  /**
   * Search long-term memory for relevant context given a query.
   * Returns the top matching entries to inject into an LLM prompt.
   */
  async recall(
    query: string,
    options?: { limit?: number; type?: MemoryType; scoreThreshold?: number }
  ): Promise<MemoryEntry[]> {
    const embedding = await generateEmbedding(prepareTextForEmbedding(query));
    return this.longTerm.search(embedding, options);
  }

  /**
   * Convenience: format recalled memories as a context block for LLM injection.
   */
  async recallAsContext(query: string, type?: MemoryType): Promise<string> {
    const memories = await this.recall(query, { type, limit: 5 });
    if (memories.length === 0) return '';

    const lines = memories.map((m, i) =>
      `[Memory ${i + 1}] (${m.type}) ${m.content}`
    );
    return `## Relevant Past Knowledge\n${lines.join('\n')}\n`;
  }
}
