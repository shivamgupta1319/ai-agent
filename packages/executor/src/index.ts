import { z } from 'zod';
import { generateObject } from '@agent-system/ai';
import { ToolRegistry } from '@agent-system/tools';
import { EvaluatorAgent } from '@agent-system/evaluator';

const executionDecisionSchema = z.object({
  toolName: z.string().describe('The name of the tool to execute'),
  parameters: z.record(z.any()).describe('A JSON object containing the arguments to pass to the tool'),
});

export class ExecutorAgent {
  private registry: ToolRegistry;
  private evaluator: EvaluatorAgent;

  constructor(registry: ToolRegistry, evaluator: EvaluatorAgent) {
    this.registry = registry;
    this.evaluator = evaluator;
  }

  /**
   * Executes a single task, retrying if necessary.
   */
  async executeTask(task: string, maxRetries = 3): Promise<void> {
    let attempt = 0;
    let contextHistory = '';

    while (attempt < maxRetries) {
      attempt++;
      console.log(`\n[Executor] Task: "${task}" | Attempt ${attempt}/${maxRetries}`);

      // 1. Decide which tool to use
      const tools = this.registry.getAllTools().map(t => {
        let argsDesc = "{}";
        if (t.name === 'run_command') argsDesc = '{ "command": "string", "cwd": "string (optional)" }';
        if (t.name === 'read_file') argsDesc = '{ "path": "string" }';
        if (t.name === 'write_file') argsDesc = '{ "path": "string", "content": "string" }';
        if (t.name === 'browser_screenshot') argsDesc = '{ "url": "string" }';
        if (t.name === 'extract_dom') argsDesc = '{ "url": "string" }';
        
        return `- ${t.name}: ${t.description}\n  Required Arguments: ${argsDesc}`;
      }).join('\n\n');

      const systemPrompt = `You are the Executor Agent. 
You need to pick ONE tool to accomplish the task. 
Available Tools:
${tools}

History of attempts: ${contextHistory || 'None yet.'}

CRITICAL: Your entire response MUST be a single valid JSON object. 
- NO preamble (e.g. "I will use...")
- NO markdown code blocks (e.g. JSON blocks)
- NO comments inside the JSON
- NO postscript
- Start with { and end with }`;

      const { object: decision } = await generateObject({
        system: systemPrompt,
        messages: [{ role: 'user', content: `Task: ${task}` }],
        schema: executionDecisionSchema,
      });

      console.log(`[Executor] Picked tool: ${decision.toolName}`);

      const tool = this.registry.getTool(decision.toolName);
      if (!tool) {
        contextHistory += `\nFailed: Tool ${decision.toolName} does not exist.`;
        continue;
      }

      // 2. Execute the tool
      console.log(`[Executor] Executing ${decision.toolName}...`);
      let output;
      try {
        output = await tool.execute(decision.parameters);
      } catch (e: any) {
        output = { success: false, error: e.message };
      }

      // 3. Evaluate the result
      console.log(`[Executor] Evaluating output...`);
      const evaluation = await this.evaluator.evaluate(task, tool.name, output);

      if (evaluation.success) {
        console.log(`[Executor] ✅ Task succeeded: ${evaluation.reasoning}`);
        return;
      } else {
        console.log(`[Executor] ❌ Task failed: ${evaluation.reasoning}`);
        if (evaluation.fix) {
          console.log(`[Executor] 🔧 Suggested fix: ${evaluation.fix}`);
          contextHistory += `\nAttempt ${attempt} failed: ${evaluation.reasoning}. Suggested fix: ${evaluation.fix}`;
          // The next loop iteration will see this fix in contextHistory
        }
      }
    }

    throw new Error(`Task failed after ${maxRetries} attempts: ${task}`);
  }
}
