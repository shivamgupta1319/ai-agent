import { z } from 'zod';

/**
 * Base interface for all tools in the system.
 * Follows the AI SDK schema format for easy integration.
 */
export interface AgentTool<TParams extends z.ZodTypeAny = any, TResult = any> {
  /** Uniquely identifies the tool */
  name: string;
  /** Description for the LLM to understand when to use it */
  description: string;
  /** Zod schema defining the input parameters */
  schema: TParams;
  /** The implementation function executed by the system */
  execute(params: z.infer<TParams>): Promise<TResult>;
}
