import { z } from 'zod';
import { generateObject } from '@agent-system/ai';
import { WriteFileTool } from '@agent-system/tools';

const codeOutputSchema = z.object({
  files: z.array(
    z.object({
      path: z.string().describe('The file path relative to the project workspace'),
      content: z.string().describe('The complete file content to write'),
      language: z.string().describe('Programming language (e.g. typescript, javascript, css, html)'),
    })
  ).describe('Array of files to create or overwrite'),
  explanation: z.string().describe('Short explanation of what was created and why'),
});

export type CodeOutput = z.infer<typeof codeOutputSchema>;

export class CoderAgent {
  /**
   * Generates code files for a given task.
   * Returns the files it created.
   */
  async code(task: string, context: string = ''): Promise<CodeOutput> {
    const systemPrompt = `You are the Coder Agent — an expert full-stack TypeScript developer.
Your job is to write complete, working code for the task given.
Rules:
- Write full file contents, never partial snippets.
- Use TypeScript unless specified otherwise.
- Follow modern best practices (ES2022+, strict mode, etc.).
- Prefer small, focused files over large monoliths.
- Use the exact file paths that make sense for the project structure.
${context ? `\nProject Context:\n${context}` : ''}`;

    const { object } = await generateObject({
      system: systemPrompt,
      messages: [{ role: 'user', content: task }],
      schema: codeOutputSchema,
    });

    // Actually write the files using our WriteFileTool
    for (const file of object.files) {
      await WriteFileTool.execute({ path: file.path, content: file.content });
      console.log(`[CoderAgent] ✏️ Wrote: ${file.path}`);
    }

    return object;
  }
}
