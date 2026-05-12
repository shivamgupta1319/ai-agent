# Shared Understanding

## Goal
Build an autonomous, fully self-correcting agent system capable of full-stack web/app development.
The primary focus is on zero/near-zero infrastructure cost, local-first execution, and leveraging open-source components with free tier API access.

## Core Principles
1. **Deterministic Execution**: The agent must rely on schema-validated inputs, structured outputs, and reliable retry loops rather than raw model intelligence.
2. **Observability**: Every action (tool call, edit, build attempt) must be logged and evaluated.
3. **Sandboxed Environment**: For safety, code generation and terminal operations must happen in isolated sandboxes (e.g., Docker).
4. **Context Engineering**: Success depends on feeding the right slices of files/logs to the LLM, not the whole codebase.

## Workflow Loop
`PLAN → EXECUTE → OBSERVE → ANALYZE → FIX → RETRY`
