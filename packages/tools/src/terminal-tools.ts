import { z } from 'zod';
import * as pty from 'node-pty';
import { AgentTool } from './interfaces';
import * as os from 'os';

const shell = os.platform() === 'win32' ? 'powershell.exe' : 'bash';

export const RunCommandTool: AgentTool = {
  name: 'run_command',
  description: 'Executes a command in the terminal sandbox and returns the output. Useful for npm install, testing, etc.',
  schema: z.object({
    command: z.string().describe('The shell command to execute'),
    cwd: z.string().optional().describe('Optional working directory'),
  }),
  execute: async ({ command, cwd }) => {
    return new Promise((resolve) => {
      let output = '';
      const ptyProcess = pty.spawn(shell, ['-c', command], {
        name: 'xterm-color',
        cols: 80,
        rows: 30,
        cwd: cwd || process.env.AGENT_WORKSPACE || process.cwd(),
        env: process.env as any,
      });

      ptyProcess.onData((data) => {
        output += data;
        // Basic protection against infinite output in MVP
        if (output.length > 50000) {
          ptyProcess.kill('SIGKILL');
          resolve({ success: false, error: 'Output exceeded maximum length', partialOutput: output });
        }
      });

      ptyProcess.onExit(({ exitCode, signal }) => {
        if (exitCode === 0) {
          resolve({ success: true, output });
        } else {
          resolve({ success: false, exitCode, signal, output });
        }
      });
      
      // Safety timeout
      setTimeout(() => {
        ptyProcess.kill('SIGKILL');
        resolve({ success: false, error: 'Command timed out after 5 minutes', partialOutput: output });
      }, 300000);
    });
  },
};
