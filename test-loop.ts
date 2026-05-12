import { config } from 'dotenv';
config();

import { AgentOrchestrator } from '@agent-system/agents';
import { ToolRegistry, ReadFileTool, WriteFileTool, RunCommandTool } from '@agent-system/tools';

async function main() {
  console.log("Setting up Agent System...");

  // Register the tools the agent will have access to
  const registry = new ToolRegistry([
    ReadFileTool,
    WriteFileTool,
    RunCommandTool
  ]);

  // Initialize the main orchestrator
  const orchestrator = new AgentOrchestrator(registry);

  // Define a simple goal that tests planning, file writing, and evaluation
  const goal = `Create a file named "hello-agent.txt" with the content "Hello from the Autonomous Agent!". Then, write a script "hello.js" that reads this file and logs it. Finally, run the script using node.`;

  await orchestrator.run(goal);
}

main().catch(console.error);
