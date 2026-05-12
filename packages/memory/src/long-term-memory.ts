import { QdrantClient } from '@qdrant/js-client-rest';

const COLLECTION = 'agent_memories';
const VECTOR_SIZE = 1536; // matches OpenAI/OpenRouter embedding dimensions

let qdrantClient: QdrantClient | null = null;

function getQdrantClient(): QdrantClient {
  if (!qdrantClient) {
    qdrantClient = new QdrantClient({
      url: process.env.QDRANT_URL || 'http://localhost:6333',
      apiKey: process.env.QDRANT_API_KEY, // optional for local
    });
  }
  return qdrantClient;
}

export type MemoryType = 'fix' | 'code_pattern' | 'architecture' | 'error' | 'general';

export interface MemoryEntry {
  id: string;
  type: MemoryType;
  content: string;           // the raw text that was embedded
  metadata: Record<string, unknown>;
  createdAt: number;
}

/**
 * Long-Term Memory — semantic vector store backed by Qdrant.
 * Stores embeddings of code patterns, previous fixes, and architectural decisions.
 * Allows the agent to search for relevant past knowledge before writing new code.
 */
export class LongTermMemory {
  private client: QdrantClient;

  constructor() {
    this.client = getQdrantClient();
  }

  /** Ensure the Qdrant collection exists — call once at startup */
  async initialize(): Promise<void> {
    try {
      const collections = await this.client.getCollections();
      const exists = collections.collections.some(c => c.name === COLLECTION);

      if (!exists) {
        await this.client.createCollection(COLLECTION, {
          vectors: {
            size: VECTOR_SIZE,
            distance: 'Cosine',
          },
        });
        console.log(`[LongTermMemory] Created Qdrant collection: ${COLLECTION}`);
      }
    } catch (err: any) {
      console.warn(`[LongTermMemory] Qdrant unavailable — long-term memory disabled: ${err.message}`);
    }
  }

  /** Store a memory with its embedding vector */
  async store(entry: MemoryEntry, embedding: number[]): Promise<void> {
    try {
      await this.client.upsert(COLLECTION, {
        points: [
          {
            id: entry.id,
            vector: embedding,
            payload: {
              type: entry.type,
              content: entry.content,
              createdAt: entry.createdAt,
              ...entry.metadata,
            },
          },
        ],
      });
    } catch (err: any) {
      console.warn(`[LongTermMemory] Failed to store memory: ${err.message}`);
    }
  }

  /** Search for the most relevant memories given a query embedding */
  async search(queryEmbedding: number[], options?: {
    limit?: number;
    type?: MemoryType;
    scoreThreshold?: number;
  }): Promise<MemoryEntry[]> {
    const { limit = 5, type, scoreThreshold = 0.7 } = options ?? {};

    try {
      const filter = type
        ? { must: [{ key: 'type', match: { value: type } }] }
        : undefined;

      const results = await this.client.search(COLLECTION, {
        vector: queryEmbedding,
        limit,
        score_threshold: scoreThreshold,
        filter,
        with_payload: true,
      });

      return results.map(r => ({
        id: String(r.id),
        type: r.payload?.type as MemoryType,
        content: r.payload?.content as string,
        createdAt: r.payload?.createdAt as number,
        metadata: Object.fromEntries(
          Object.entries(r.payload ?? {}).filter(([k]) => !['type', 'content', 'createdAt'].includes(k))
        ),
      }));
    } catch (err: any) {
      console.warn(`[LongTermMemory] Search failed: ${err.message}`);
      return [];
    }
  }
}
