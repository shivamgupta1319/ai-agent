# System Architecture

## Overview
A Next.js frontend interacts with a Fastify API gateway, which coordinates an autonomous agent orchestrator. The orchestrator uses AI routing to dispatch tasks to the most appropriate specialist agent.

## Tech Stack
- **Monorepo**: pnpm workspaces + Turborepo
- **Backend/API**: Fastify + Node.js (TypeScript) — `apps/api` (upcoming)
- **Frontend**: Next.js + Tailwind + shadcn/ui — `apps/web` (upcoming)
- **AI Gateway**: Vercel AI SDK via OpenRouter — `packages/ai`
- **Database/Memory**: PostgreSQL + Qdrant (Vector DB) + Redis — (upcoming)
- **Sandbox/Runtime**: Docker + node-pty — `packages/tools`
- **Browser Automation**: Playwright (playwright-core) — `packages/tools`

## Multi-Agent Routing (Phase 4)

```
User Goal
    │
    ▼
AgentOrchestrator
    ├─► ArchitectAgent    — designs folder structure & tech stack decisions
    ├─► PlannerAgent      — breaks architecture plan into granular ordered tasks
    │
    └─► Per-Task Router (AI decides)
            ├─► CoderAgent     — writes & saves code files to disk
            │       └─► ReviewerAgent  — critiques code, blocks on critical issues
            └─► ExecutorAgent  — runs terminal commands & browser actions
                    └─► EvaluatorAgent  — checks output for success/failure + retry
```

## Package Dependency Graph
```
apps/api         apps/web
     └──────────────┘
                │
         packages/agents
          ┌─────┼──────────────────┐
   planner    executor          coder
              │   └─ evaluator  reviewer
              │                  architect
              │
        packages/tools
          ├── file-tools
          ├── terminal-tools (node-pty)
          └── browser-tools (playwright-core)
                │
          packages/ai  ←──  OpenRouter (free models)
```

## Directory Structure
- `apps/`: Frontend web app, API gateway, and background workers.
- `packages/`: Specialized modules for AI, agents, tools, memory, planner, executor, evaluator, prompts, and shared utilities.
- `docs/`: Living documentation — this file, understanding.md, and progress.md.
- `sandboxes/`: Docker container configurations for isolated code execution.
- `templates/`: Starter templates that agents can scaffold from.
