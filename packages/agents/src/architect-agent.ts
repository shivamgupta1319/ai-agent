import { z } from 'zod';
import { generateObject } from '@agent-system/ai';

const architectureSchema = z.object({
  techStack: z.object({
    frontend: z.string().optional(),
    backend: z.string().optional(),
    database: z.string().optional(),
    packageManager: z.string().optional(),
    other: z.array(z.string()).optional(),
  }),
  folderStructure: z.array(
    z.object({
      path: z.string().describe('Relative path (e.g. src/components)'),
      purpose: z.string().describe('What this directory contains'),
    })
  ),
  implementationPlan: z.array(z.string()).describe('Ordered list of files or modules to implement'),
  reasoning: z.string().describe('Explanation of why this architecture was chosen'),
});

export type ArchitectureDecision = z.infer<typeof architectureSchema>;

export class ArchitectAgent {
  /**
   * Designs the high-level architecture for a project or feature.
   * Returns a structured decision on tech stack, folder structure, and build order.
   */
  async design(goal: string, constraints: string = ''): Promise<ArchitectureDecision> {
    const systemPrompt = `You are the Architect Agent — a principal engineer who designs scalable, maintainable software systems.
Your job is to:
1. Choose the right tech stack for the goal
2. Design a clean folder structure
3. Define an ordered implementation plan (so dependencies are built first)

Constraints & preferences:
- Prefer TypeScript
- Prefer open-source, zero-cost tools
- Keep it simple — choose boring, reliable tech over trendy alternatives
- Monorepo-friendly when applicable
${constraints ? `\nAdditional constraints:\n${constraints}` : ''}

CRITICAL: Your entire response MUST be a single valid JSON object. 
- NO preamble (e.g. "Here is the architecture...")
- NO markdown code blocks (e.g. JSON blocks)
- NO comments inside the JSON
- NO postscript
- Start with { and end with }`;

    const { object } = await generateObject({
      system: systemPrompt,
      messages: [{ role: 'user', content: goal }],
      schema: architectureSchema,
    });

    return object;
  }
}
