import { v4 as uuidv4 } from 'uuid';

export type RunStatus = 'pending' | 'running' | 'completed' | 'failed';

export interface LogEntry {
  timestamp: number;
  level: 'info' | 'error' | 'success';
  message: string;
}

export interface AgentRun {
  id: string;
  goal: string;
  status: RunStatus;
  createdAt: number;
  updatedAt: number;
  logs: LogEntry[];
}

/** In-memory store for MVP — replace with PostgreSQL later */
const runs = new Map<string, AgentRun>();

export function createRun(goal: string): AgentRun {
  const run: AgentRun = {
    id: uuidv4(),
    goal,
    status: 'pending',
    createdAt: Date.now(),
    updatedAt: Date.now(),
    logs: [],
  };
  runs.set(run.id, run);
  return run;
}

export function getRun(id: string): AgentRun | undefined {
  return runs.get(id);
}

export function getAllRuns(): AgentRun[] {
  return Array.from(runs.values()).sort((a, b) => b.createdAt - a.createdAt);
}

export function updateRunStatus(id: string, status: RunStatus): void {
  const run = runs.get(id);
  if (run) {
    run.status = status;
    run.updatedAt = Date.now();
  }
}

export function appendLog(id: string, entry: Omit<LogEntry, 'timestamp'>): void {
  const run = runs.get(id);
  if (run) {
    run.logs.push({ ...entry, timestamp: Date.now() });
    run.updatedAt = Date.now();
  }
}
