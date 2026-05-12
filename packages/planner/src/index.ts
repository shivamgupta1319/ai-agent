import { z } from 'zod';
import { generateObject } from '@agent-system/ai';

const planSchema = z.object({
  tasks: z.array(z.string()).describe('An ordered list of tasks to accomplish the goal'),
});

export class PlannerAgent {
  /**
   * Generates a step-by-step plan for a given goal.
   */
  async createPlan(goal: string, context?: string): Promise<string[]> {
    const systemPrompt = `You are the Planner Agent. Your job is to break down the user's goal into a sequential, actionable list of simple string tasks. 
Each task should represent a single tool invocation or logical step.
Context: ${context || 'None provided.'}

CRITICAL: Your entire response MUST be a single valid JSON object. 
- NO preamble (e.g. "Here is the plan...")
- NO markdown code blocks (e.g. JSON blocks)
- NO comments inside the JSON
- NO postscript
- Start with { and end with }`;

    const { object } = await generateObject({
      system: systemPrompt,
      messages: [{ role: 'user', content: goal }],
      schema: planSchema,
    });

    return object.tasks;
  }
}
