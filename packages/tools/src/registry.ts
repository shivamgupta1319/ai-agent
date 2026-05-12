import { AgentTool } from './interfaces';

/**
 * Manages the available tools for the agent orchestrator
 */
export class ToolRegistry {
  private tools: Map<string, AgentTool> = new Map();

  constructor(initialTools: AgentTool[] = []) {
    initialTools.forEach(t => this.register(t));
  }

  register(tool: AgentTool) {
    if (this.tools.has(tool.name)) {
      console.warn(`Tool with name ${tool.name} is being overwritten.`);
    }
    this.tools.set(tool.name, tool);
  }

  getTool(name: string): AgentTool | undefined {
    return this.tools.get(name);
  }

  getAllTools(): AgentTool[] {
    return Array.from(this.tools.values());
  }
}
