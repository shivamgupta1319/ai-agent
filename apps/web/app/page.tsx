'use client';

import { useEffect, useRef, useState } from 'react';
import { io, Socket } from 'socket.io-client';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';

type LogLevel = 'info' | 'error' | 'success';
type RunStatus = 'pending' | 'running' | 'completed' | 'failed';

interface LogEntry {
  timestamp: number;
  level: LogLevel;
  message: string;
}

interface AgentRun {
  id: string;
  goal: string;
  status: RunStatus;
  createdAt: number;
  logs: LogEntry[];
}

const levelColor: Record<LogLevel, string> = {
  info: 'text-slate-300',
  error: 'text-red-400',
  success: 'text-emerald-400',
};

const statusBadge: Record<RunStatus, string> = {
  pending: 'bg-slate-700 text-slate-300',
  running: 'bg-blue-900 text-blue-300 animate-pulse',
  completed: 'bg-emerald-900 text-emerald-300',
  failed: 'bg-red-900 text-red-300',
};

export default function Home() {
  const [goal, setGoal] = useState('');
  const [runs, setRuns] = useState<AgentRun[]>([]);
  const [activeRun, setActiveRun] = useState<AgentRun | null>(null);
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const socketRef = useRef<Socket | null>(null);
  const logsEndRef = useRef<HTMLDivElement>(null);

  console.log('[Web] API_URL:', API_URL);

  // Fetch existing runs on mount
  useEffect(() => {
    fetchRuns();
  }, []);

  // Auto-scroll logs
  useEffect(() => {
    logsEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [logs]);

  // Setup Socket.IO
  useEffect(() => {
    const socket = io(API_URL);
    socketRef.current = socket;

    socket.on('log', (entry: LogEntry & { runId: string }) => {
      setLogs(prev => [...prev, entry]);
      // Update run logs in list
      setRuns(prev =>
        prev.map(r => r.id === entry.runId ? { ...r, logs: [...r.logs, entry] } : r)
      );
    });

    socket.on('status', ({ runId, status }: { runId: string, status: RunStatus }) => {
      setRuns(prev =>
        prev.map(r => r.id === runId ? { ...r, status } : r)
      );
      // Update active run if it matches
      setActiveRun(prev => prev?.id === runId ? { ...prev, status } : prev);
    });

    return () => { socket.disconnect(); };
  }, []);

  const fetchRuns = async () => {
    try {
      const res = await fetch(`${API_URL}/api/runs`);
      const data = await res.json();
      setRuns(data);
    } catch { /* API may not be running yet */ }
  };

  const submitGoal = async () => {
    if (!goal.trim() || isSubmitting) return;
    setIsSubmitting(true);
    console.log(`[Web] Sending goal to ${API_URL}/api/runs:`, goal);
    try {
      const res = await fetch(`${API_URL}/api/runs`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ goal }),
      });
      console.log(`[Web] Response status: ${res.status}`);
      const { runId } = await res.json();
      setGoal('');
      setLogs([]);

      // Subscribe to live logs for this run
      socketRef.current?.emit('subscribe', runId);

      // Fetch the new run and make it active
      const runRes = await fetch(`${API_URL}/api/runs/${runId}`);
      const run = await runRes.json();
      setActiveRun(run);
      setRuns(prev => [run, ...prev]);
    } finally {
      setIsSubmitting(false);
    }
  };

  const retryRun = async () => {
    if (!activeRun || isSubmitting) return;
    setGoal(activeRun.goal);
    // Wait for state update to be reflected if needed, but here we can just call submitGoal
    // actually, we can just call submitGoal with the goal we just set, but setGoal is async.
    // Better to pass the goal directly to a modified submitGoal or just use activeRun.goal.
    
    setIsSubmitting(true);
    try {
      const res = await fetch(`${API_URL}/api/runs`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ goal: activeRun.goal }),
      });
      const { runId } = await res.json();
      setGoal('');
      setLogs([]);
      socketRef.current?.emit('subscribe', runId);
      const runRes = await fetch(`${API_URL}/api/runs/${runId}`);
      const run = await runRes.json();
      setActiveRun(run);
      setRuns(prev => [run, ...prev]);
    } finally {
      setIsSubmitting(false);
    }
  };

  const selectRun = async (run: AgentRun) => {
    setActiveRun(run);
    socketRef.current?.emit('subscribe', run.id);
    const res = await fetch(`${API_URL}/api/runs/${run.id}`);
    const data = await res.json();
    setActiveRun(data);
    setLogs(data.logs || []);
  };

  return (
    <div className="flex h-screen bg-[#0d0d0f] text-white font-mono overflow-hidden">
      {/* Sidebar */}
      <aside className="w-72 border-r border-white/[0.06] flex flex-col bg-[#111113]">
        <div className="p-4 border-b border-white/[0.06]">
          <div className="flex items-center gap-2 mb-1">
            <span className="text-lg">⚡</span>
            <h1 className="text-sm font-bold tracking-widest uppercase text-white/80">AgentSystem</h1>
          </div>
          <p className="text-[10px] text-white/30 ml-6">Autonomous Dev Agent</p>
        </div>

        <div className="flex-1 overflow-y-auto p-2 space-y-1">
          {runs.length === 0 && (
            <p className="text-[11px] text-white/20 text-center mt-8 px-4">No runs yet. Start a goal below.</p>
          )}
          {runs.map(run => (
            <button
              key={run.id}
              onClick={() => selectRun(run)}
              className={`w-full text-left px-3 py-2.5 rounded-lg transition-all text-[11px] group ${
                activeRun?.id === run.id
                  ? 'bg-white/[0.08] text-white'
                  : 'text-white/50 hover:bg-white/[0.04] hover:text-white/80'
              }`}
            >
              <div className="flex items-center gap-2 mb-1">
                <span className={`text-[9px] px-1.5 py-0.5 rounded-full font-semibold ${statusBadge[run.status]}`}>
                  {run.status}
                </span>
              </div>
              <p className="truncate leading-snug">{run.goal}</p>
              <p className="text-[9px] text-white/20 mt-0.5">
                {new Date(run.createdAt).toLocaleTimeString()}
              </p>
            </button>
          ))}
        </div>
      </aside>

      {/* Main content */}
      <main className="flex-1 flex flex-col overflow-hidden">
        {/* Header */}
        <div className="border-b border-white/[0.06] px-6 py-3 flex items-center justify-between bg-[#111113]">
          <div>
            {activeRun ? (
              <>
                <p className="text-xs text-white/40">Active Run</p>
                <p className="text-sm text-white/80 truncate max-w-xl">{activeRun.goal}</p>
              </>
            ) : (
              <p className="text-sm text-white/30">Select a run or start a new one</p>
            )}
          </div>
          {activeRun && (
            <div className="flex items-center gap-3">
              {activeRun.status === 'failed' && (
                <button
                  onClick={retryRun}
                  className="text-[10px] px-2 py-1 rounded bg-blue-600 hover:bg-blue-500 text-white font-bold transition-colors"
                >
                  🔄 Retry
                </button>
              )}
              <span className={`text-[10px] px-2 py-1 rounded-full font-semibold ${statusBadge[activeRun.status]}`}>
                {activeRun.status}
              </span>
            </div>
          )}
        </div>

        {/* Terminal / Log output */}
        <div className="flex-1 overflow-y-auto p-4 bg-[#0a0a0c] text-[12px] leading-relaxed">
          {logs.length === 0 && (
            <div className="flex flex-col items-center justify-center h-full gap-3 text-white/20">
              <span className="text-4xl">🤖</span>
              <p className="text-sm">Start a goal to see live agent logs</p>
            </div>
          )}
          {logs.map((log, i) => (
            <div key={i} className="flex gap-3 hover:bg-white/[0.02] px-2 py-0.5 rounded">
              <span className="text-white/20 shrink-0 tabular-nums text-[10px] mt-0.5">
                {new Date(log.timestamp).toLocaleTimeString('en-US', { hour12: false })}
              </span>
              <span className={`whitespace-pre-wrap break-all ${levelColor[log.level]}`}>
                {log.message}
              </span>
            </div>
          ))}
          <div ref={logsEndRef} />
        </div>

        {/* Goal input */}
        <div className="border-t border-white/[0.06] p-4 bg-[#111113]">
          <div className="flex gap-3 items-end">
            <div className="flex-1">
              <label className="text-[10px] text-white/30 uppercase tracking-widest mb-1.5 block">
                Agent Goal
              </label>
              <textarea
                id="goal-input"
                rows={3}
                value={goal}
                onChange={e => setGoal(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) submitGoal(); }}
                placeholder="Build a REST API with Express, TypeScript, and basic CRUD for a todo list..."
                className="w-full bg-white/[0.04] border border-white/[0.08] rounded-lg px-3 py-2 text-sm text-white placeholder-white/20 resize-none focus:outline-none focus:border-blue-500/50 transition-colors"
              />
            </div>
            <button
              id="run-goal-btn"
              onClick={submitGoal}
              disabled={isSubmitting || !goal.trim()}
              className="px-5 py-2.5 rounded-lg text-sm font-semibold transition-all bg-blue-600 hover:bg-blue-500 disabled:opacity-30 disabled:cursor-not-allowed text-white whitespace-nowrap"
            >
              {isSubmitting ? '⏳ Running...' : '▶ Run Goal'}
            </button>
          </div>
          <p className="text-[10px] text-white/20 mt-1.5">
            Press <kbd className="px-1 rounded bg-white/10">⌘ Enter</kbd> to submit
          </p>
        </div>
      </main>
    </div>
  );
}
