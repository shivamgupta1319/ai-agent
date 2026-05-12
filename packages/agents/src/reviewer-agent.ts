import { z } from 'zod';
import { generateObject } from '@agent-system/ai';

const reviewSchema = z.object({
  approved: z.boolean().describe('Whether the code is approved for execution'),
  score: z.number().min(0).max(10).describe('Quality score out of 10'),
  issues: z.array(
    z.object({
      severity: z.enum(['critical', 'warning', 'info']),
      file: z.string().optional(),
      description: z.string(),
    })
  ).describe('List of issues found'),
  suggestions: z.array(z.string()).describe('Improvement suggestions'),
  summary: z.string().describe('Overall review summary'),
});

export type ReviewResult = z.infer<typeof reviewSchema>;

export class ReviewerAgent {
  /**
   * Reviews generated code for quality, security, and correctness.
   * Returns an approval decision with detailed feedback.
   */
  async review(task: string, files: Array<{ path: string; content: string }>): Promise<ReviewResult> {
    const systemPrompt = `You are the Reviewer Agent — a senior staff engineer doing code review.
Your job is to review code with a critical eye and check for:
- Correctness: Does the code actually accomplish the task?
- Security: Are there obvious vulnerabilities (injection, XSS, hardcoded secrets)?
- Type Safety: Is TypeScript used correctly? Are there any type errors?
- Error Handling: Does the code handle failure cases properly?
- Code Quality: Is it readable, well-structured, and maintainable?

Be strict but fair. Approve code if it's good enough to ship, even if not perfect.
Mark "approved: false" only for critical issues that would cause runtime failures or security holes.`;

    const filesContent = files
      .map(f => `File: ${f.path}\n\`\`\`\n${f.content}\n\`\`\``)
      .join('\n\n');

    const { object } = await generateObject({
      system: systemPrompt,
      messages: [
        { role: 'user', content: `Task: ${task}\n\nCode to review:\n${filesContent}` },
      ],
      schema: reviewSchema,
    });

    return object;
  }
}
