import { Server as SocketServer } from 'socket.io';
import { appendLog } from './store';

let io: SocketServer | null = null;

export function setSocketServer(server: SocketServer) {
  io = server;
}

export function getSocketServer(): SocketServer | null {
  return io;
}

/**
 * Patches console.log/error so all agent output is captured and
 * broadcast over WebSocket in real-time to connected clients.
 */
export function createRunLogger(runId: string) {
  const emit = (level: 'info' | 'error' | 'success', message: string) => {
    const entry = { level, message };
    appendLog(runId, entry);
    if (io) {
      io.to(runId).emit('log', { runId, ...entry, timestamp: Date.now() });
    }
  };

  return {
    info: (msg: string) => emit('info', msg),
    error: (msg: string) => emit('error', msg),
    success: (msg: string) => emit('success', msg),
    /** Temporarily monkey-patch console to capture agent output for this run */
    patchConsole() {
      const original = { log: console.log, error: console.error };
      console.log = (...args: any[]) => {
        const msg = args.map(String).join(' ');
        original.log(msg);
        emit('info', msg);
      };
      console.error = (...args: any[]) => {
        const msg = args.map(String).join(' ');
        original.error(msg);
        emit('error', msg);
      };
      return () => {
        // Restore originals when the run finishes
        console.log = original.log;
        console.error = original.error;
      };
    },
  };
}
