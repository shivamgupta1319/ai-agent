import { z } from 'zod';
import { generateObject } from '@agent-system/ai';

const evaluationSchema = z.object({
  success: z.boolean().describe('Whether the action was successful or not'),
  reasoning: z.string().describe('Explanation of why it succeeded or failed'),
  fix: z.string().optional().describe('If it failed, specific instructions on what to do next to fix it'),
});

export type EvaluationResult = z.infer<typeof evaluationSchema>;

export class EvaluatorAgent {
  /**
   * Evaluates the output of a tool execution.
   */
  async evaluate(task: string, toolName: string, output: any): Promise<EvaluationResult> {
    const systemPrompt = `You are the Evaluator Agent. The system just attempted to execute a task using a tool.
Analyze the output and determine if it was successful. Be strict. If a build failed, or a file read failed, mark success as false and provide a fix.`;

    const content = `Task: ${task}
Tool Used: ${toolName}
Output: ${JSON.stringify(output).substring(0, 5000)}`; // Trim to avoid context length issues

    const { object } = await generateObject({
      system: systemPrompt,
      messages: [{ role: 'user', content }],
      schema: evaluationSchema,
    });

    return object;
  }
}
