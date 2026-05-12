import { z } from 'zod';
import * as fs from 'fs/promises';
import * as path from 'path';
import { AgentTool } from './interfaces';

export const ReadFileTool: AgentTool = {
  name: 'read_file',
  description: 'Reads the contents of a file. Provide the absolute or relative path to the file.',
  schema: z.object({
    path: z.string().describe('The path to the file to read'),
  }),
  execute: async ({ path: filePath }) => {
    try {
      const baseDir = process.env.AGENT_WORKSPACE || process.cwd();
      const content = await fs.readFile(path.resolve(baseDir, filePath), 'utf-8');
      return { success: true, content };
    } catch (error: any) {
      return { success: false, error: error.message };
    }
  },
};

export const WriteFileTool: AgentTool = {
  name: 'write_file',
  description: 'Writes content to a file, completely overwriting it. It will create directories if they do not exist.',
  schema: z.object({
    path: z.string().describe('The path to the file to write'),
    content: z.string().describe('The entire content to write to the file'),
  }),
  execute: async ({ path: filePath, content }) => {
    try {
      const baseDir = process.env.AGENT_WORKSPACE || process.cwd();
      const absolutePath = path.resolve(baseDir, filePath);
      await fs.mkdir(path.dirname(absolutePath), { recursive: true });
      await fs.writeFile(absolutePath, content, 'utf-8');
      return { success: true };
    } catch (error: any) {
      return { success: false, error: error.message };
    }
  },
};
