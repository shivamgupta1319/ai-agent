import { generateText as _generateText, generateObject as _generateObject, CoreMessage } from 'ai';
import { createOpenAI } from '@ai-sdk/openai';

// Initialize OpenRouter provider (compatible with OpenAI SDK)
const openrouter = createOpenAI({
  baseURL: 'https://openrouter.ai/api/v1',
  apiKey: process.env.OPENROUTER_API_KEY || '',
});

// Default to a highly reliable model for orchestration
const DEFAULT_MODEL = 'openai/gpt-4o-mini';

export interface GenerateOptions {
  model?: string;
  messages: CoreMessage[];
  system?: string;
  temperature?: number;
}

/**
 * Custom abstraction layer over AI generation to prevent vendor lock-in.
 */
export async function generateText(options: GenerateOptions) {
  const modelName = options.model || DEFAULT_MODEL;
  
  return _generateText({
    // @ts-ignore - internal version mismatch in AI SDK providers
    model: openrouter(modelName),
    messages: options.messages,
    system: options.system,
    temperature: options.temperature,
  });
}

export async function generateObject<T>(options: GenerateOptions & { schema: any }) {
  const modelName = options.model || DEFAULT_MODEL;

  try {
    return await _generateObject({
      // @ts-ignore - internal version mismatch in AI SDK providers
      model: openrouter(modelName),
      messages: options.messages,
      system: options.system,
      temperature: options.temperature,
      schema: options.schema,
    }) as any;
  } catch (err: any) {
    console.error(`[AI] generateObject failed: ${err.message}`);
    if (err.message.includes('No object generated')) {
      console.error(`[AI] Model ${modelName} failed to return a structured response.`);
    }
    throw err;
  }
}
