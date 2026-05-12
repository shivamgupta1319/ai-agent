import { embed } from 'ai';
import { createOpenAI } from '@ai-sdk/openai';

const openrouter = createOpenAI({
  baseURL: 'https://openrouter.ai/api/v1',
  apiKey: process.env.OPENROUTER_API_KEY || '',
});

// OpenRouter exposes text-embedding-3-small which is cheap and 1536-dimensional
const EMBEDDING_MODEL = process.env.EMBEDDING_MODEL || 'openai/text-embedding-3-small';

/**
 * Generates a vector embedding for a piece of text.
 * Used to store and search long-term memory in Qdrant.
 */
export async function generateEmbedding(text: string): Promise<number[]> {
  try {
    const { embedding } = await embed({
      model: openrouter.embedding(EMBEDDING_MODEL),
      value: text,
    });
    return embedding;
  } catch (err: any) {
    console.warn(`[EmbeddingHelper] Failed to generate embedding: ${err.message}`);
    // Return a zero vector as fallback so the system doesn't crash
    return new Array(1536).fill(0);
  }
}

/**
 * Truncates text to a safe token limit before embedding.
 * Rough heuristic: ~4 chars per token, 8k token limit.
 */
export function prepareTextForEmbedding(text: string): string {
  const MAX_CHARS = 8000 * 4;
  return text.length > MAX_CHARS ? text.slice(0, MAX_CHARS) + '...' : text;
}
