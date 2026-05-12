import { z } from 'zod';
import { generateObject } from '@agent-system/ai';
import { ToolRegistry } from '@agent-system/tools';
import { MemoryManager } from '@agent-system/memory';
import { PlannerAgent } from './planner-agent';
import { ExecutorAgent } from './executor-agent';
import { EvaluatorAgent } from './evaluator-agent';
import { CoderAgent } from './coder-agent';
import { ReviewerAgent } from './reviewer-agent';
import { ArchitectAgent } from './architect-agent';

// Re-export all agents so consumers only import from this package
export { PlannerAgent, ExecutorAgent, EvaluatorAgent, CoderAgent, ReviewerAgent, ArchitectAgent };

// Task routing schema
const routingSchema = z.object({
  agentType: z.enum(['coder', 'executor', 'architect']).describe(
    'Which specialist agent should handle this task: ' +
    '"architect" for structural/design decisions, ' +
    '"coder" for writing code files, ' +
    '"executor" for running commands or browser actions'
  ),
  reasoning: z.string().describe('Why this agent was chosen'),
});

export class AgentOrchestrator {
  private planner: PlannerAgent;
  private executor: ExecutorAgent;
  private coder: CoderAgent;
  private reviewer: ReviewerAgent;
  private architect: ArchitectAgent;
  private memory: MemoryManager;

  constructor(registry: ToolRegistry, memory?: MemoryManager) {
    const evaluator = new EvaluatorAgent();
    this.planner = new PlannerAgent();
    this.executor = new ExecutorAgent(registry, evaluator);
    this.coder = new CoderAgent();
    this.reviewer = new ReviewerAgent();
    this.architect = new ArchitectAgent();
    this.memory = memory ?? new MemoryManager();
  }

  private async routeTask(task: string): Promise<'coder' | 'executor' | 'architect'> {
    const { object } = await generateObject({
      system: `You are a task router. Decide which specialist agent should handle a given task.`,
      messages: [{ role: 'user', content: `Task: ${task}` }],
      schema: routingSchema,
    });
    console.log(`[Orchestrator] Route → ${object.agentType} (${object.reasoning})`);
    return object.agentType;
  }

  /**
   * Main entry point. Takes a high-level goal and a runId (for memory tracking).
   */
  async run(goal: string, runId: string = 'local') {
    console.log(`\n${'='.repeat(50)}`);
    console.log(`[Orchestrator] 🎯 Goal: ${goal}`);
    console.log(`${'='.repeat(50)}\n`);

    // Initialize memory stores
    await this.memory.initialize();

    // Step 0: Recall any relevant past knowledge for this goal
    const pastKnowledge = await this.memory.recallAsContext(goal);
    if (pastKnowledge) {
      console.log(`[Orchestrator] 🧠 Recalled relevant past knowledge`);
    }

    // Store the goal in working memory
    await this.memory.setContext(runId, 'goal', goal);

    // Step 1: Architect designs the approach
    console.log(`[Orchestrator] 🏛️  Consulting Architect...`);
    const architectContext = pastKnowledge
      ? `Past knowledge that may help:\n${pastKnowledge}`
      : '';
    const architecture = await this.architect.design(goal, architectContext);
    console.log(`[Orchestrator] Tech: ${JSON.stringify(architecture.techStack)}`);
    console.log(`[Orchestrator] Plan: ${architecture.implementationPlan.length} steps`);
    architecture.implementationPlan.forEach((step: string, i: number) =>
      console.log(`  ${i + 1}. ${step}`)
    );

    // Store architecture decision in working memory
    await this.memory.setContext(runId, 'architecture', architecture);

    // Step 2: Planner generates granular tasks
    console.log(`\n[Orchestrator] 📋 Generating task plan...`);
    const archContext = `Architecture decided:\n${JSON.stringify(architecture, null, 2)}`;
    const tasks = await this.planner.createPlan(goal, archContext + '\n' + pastKnowledge);
    console.log(`[Orchestrator] ${tasks.length} tasks generated\n`);
    await this.memory.setContext(runId, 'plan', tasks);

    // Step 3: Execute each task using the right specialist agent
    for (let i = 0; i < tasks.length; i++) {
      const task = tasks[i];
      console.log(`\n--- Task ${i + 1}/${tasks.length}: ${task} ---`);

      // Recall memories relevant to this specific task
      const taskMemories = await this.memory.recallAsContext(task, 'fix');
      const agentType = await this.routeTask(task);

      try {
        if (agentType === 'architect') {
          await this.architect.design(task);
          await this.memory.logTask(runId, task, 'success');

        } else if (agentType === 'coder') {
          const codeOutput = await this.coder.code(task, archContext + '\n' + taskMemories);
          console.log(`[Orchestrator] 🔍 Reviewing ${codeOutput.files.length} file(s)...`);
          const review = await this.reviewer.review(task, codeOutput.files);
          console.log(`[Orchestrator] Review: score=${review.score}/10, approved=${review.approved}`);

          if (!review.approved) {
            const criticals = review.issues.filter((iss: any) => iss.severity === 'critical');
            console.log(`[Orchestrator] ⚠️  ${criticals.length} critical issue(s). Retrying...`);
            const fixContext = `${archContext}\n\nReviewer feedback:\n${review.issues.map((iss: any) => `- [${iss.severity}] ${iss.description}`).join('\n')}\n${taskMemories}`;
            await this.coder.code(task, fixContext);
          }

          // Remember the approach for future runs
          await this.memory.remember(
            `Task: ${task}\nApproach: ${codeOutput.explanation}`,
            'code_pattern',
            { goal, task }
          );
          await this.memory.logTask(runId, task, 'success');

        } else {
          await this.executor.executeTask(task);

          // Remember successful command patterns
          await this.memory.remember(
            `Successfully executed: ${task}`,
            'fix',
            { goal, task }
          );
          await this.memory.logTask(runId, task, 'success');
        }

      } catch (e: any) {
        // Persist failure to long-term memory so agent learns from it
        await this.memory.remember(
          `Failed task: ${task}\nError: ${e.message}`,
          'error',
          { goal, task }
        );
        await this.memory.logTask(runId, task, 'failure', e.message);
        console.error(`[Orchestrator] Fatal: ${e.message}. Stopping.`);
        throw e; // Rethrow to inform the caller (worker) of the failure
      }
    }

    // Clean up working memory on completion
    await this.memory.clearRun(runId);

    console.log(`\n${'='.repeat(50)}`);
    console.log(`[Orchestrator] ✅ Goal Completed!`);
    console.log(`${'='.repeat(50)}\n`);
  }
}
