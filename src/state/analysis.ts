import { create } from 'zustand';
import { AbortError, engine } from '../engine/EngineService';
import type { PositionEval } from '../engine/types';
import { BATCH_MULTIPV } from './settings';

export type AnalysisStatus = 'idle' | 'running' | 'done' | 'cancelled' | 'error';

interface AnalysisState {
  /** evals[i] = evaluation of game.fens[i]; null while not computed yet. */
  evals: (PositionEval | null)[];
  status: AnalysisStatus;
  done: number;
  total: number;
  depth: number;
  error?: string;
  /** Identifies the run, so results of a cancelled run don't leak into a new one. */
  runId: number;

  start: (fens: string[], depth: number) => Promise<void>;
  cancel: () => void;
  reset: (positions: number) => void;
}

let controller: AbortController | null = null;

export const useAnalysis = create<AnalysisState>((set, get) => ({
  evals: [],
  status: 'idle',
  done: 0,
  total: 0,
  depth: 0,
  runId: 0,

  reset: (positions) => {
    controller?.abort();
    controller = null;
    set((s) => ({ evals: Array(positions).fill(null), status: 'idle', done: 0, total: positions, depth: 0, error: undefined, runId: s.runId + 1 }));
  },

  cancel: () => {
    controller?.abort();
    controller = null;
    if (get().status === 'running') set({ status: 'cancelled' });
  },

  /**
   * Analyse every position of the game, one after another (batch priority, so the live analysis
   * of the position on screen always goes first). Cached positions resolve instantly.
   */
  start: async (fens, depth) => {
    controller?.abort();
    const ctrl = new AbortController();
    controller = ctrl;
    const runId = get().runId + 1;
    const prev = get().evals;
    // Keep results already computed at sufficient depth (e.g. resuming after "cancel").
    const evals = fens.map((_, i) => (prev[i] && prev[i]!.fen === fens[i] && (prev[i]!.depth >= depth || prev[i]!.terminal) ? prev[i] : null));
    set({ evals, status: 'running', done: evals.filter(Boolean).length, total: fens.length, depth, error: undefined, runId });

    try {
      for (let i = 0; i < fens.length; i++) {
        if (evals[i]) continue;
        const e = await engine.analyze(fens[i], { depth, multiPv: BATCH_MULTIPV, priority: 'batch', signal: ctrl.signal });
        if (get().runId !== runId) return;
        set((s) => {
          const next = s.evals.slice();
          next[i] = e;
          return { evals: next, done: s.done + 1 };
        });
      }
      if (get().runId === runId) set({ status: 'done' });
    } catch (err) {
      if (get().runId !== runId) return;
      if (err instanceof AbortError) set({ status: 'cancelled' });
      else set({ status: 'error', error: err instanceof Error ? err.message : String(err) });
    } finally {
      if (controller === ctrl) controller = null;
    }
  },
}));
