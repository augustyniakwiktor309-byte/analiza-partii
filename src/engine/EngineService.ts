import { Chess } from 'chess.js';
import { getCached, putCached } from './cache';
import { parseBestMove, parseInfo, toWhitePov } from './uci';
import type { AnalyzeOptions, EngineLine, PositionEval, Priority, Score } from './types';

/** Large cp value used for decided positions (checkmate on the board). */
export const MATE_CP = 100_000;

const ENGINE_URL = `${import.meta.env.BASE_URL}stockfish/stockfish-19-lite-single.js`;
const STREAM_INTERVAL_MS = 100;

export class AbortError extends Error {
  constructor() {
    super('Analysis aborted');
    this.name = 'AbortError';
  }
}

interface Job {
  id: number;
  fen: string;
  depth: number;
  multiPv: number;
  priority: Priority;
  onInfo?: (e: PositionEval) => void;
  resolve: (e: PositionEval) => void;
  reject: (err: Error) => void;
  /** Set when the job was stopped; its "bestmove" must not resolve it. */
  stopped?: 'cancel' | 'preempt';
}

/**
 * Talks UCI to a single Stockfish Web Worker. The engine is single-threaded, so jobs run one at a time:
 *  - "interactive" jobs (the position on screen) jump the queue and preempt a running batch job,
 *    which is put back at the front of the queue and restarted later;
 *  - a newer interactive job replaces an older one (only the latest board position matters);
 *  - "batch" jobs (whole-game analysis) run in FIFO order.
 * All engine work happens in the worker, so the UI thread never blocks.
 */
export class EngineService {
  private worker: Worker | null = null;
  private ready: Promise<void> | null = null;
  private queue: Job[] = [];
  private current: Job | null = null;
  private lines = new Map<number, EngineLine>();
  private engineMultiPv = 1;
  private lastStream = 0;
  private nextId = 1;
  private listeners = new Set<(busy: boolean) => void>();

  /** Evaluate a position. Resolves from cache when possible. Rejects with AbortError when cancelled. */
  async analyze(fen: string, opts: AnalyzeOptions): Promise<PositionEval> {
    const terminal = terminalEval(fen, opts.multiPv);
    if (terminal) return terminal;

    const cached = await getCached(fen, opts.depth, opts.multiPv);
    if (opts.signal?.aborted) throw new AbortError();
    if (cached) return trimLines(cached, opts.multiPv);

    return new Promise<PositionEval>((resolve, reject) => {
      const job: Job = {
        id: this.nextId++,
        fen,
        depth: opts.depth,
        multiPv: opts.multiPv,
        priority: opts.priority,
        onInfo: opts.onInfo,
        resolve,
        reject,
      };
      opts.signal?.addEventListener('abort', () => this.cancel(job), { once: true });
      this.enqueue(job);
    });
  }

  /** Cancel all queued and running jobs of the given priority. */
  cancelAll(priority?: Priority) {
    for (const j of [...this.queue]) if (!priority || j.priority === priority) this.cancel(j);
    if (this.current && (!priority || this.current.priority === priority)) this.cancel(this.current);
  }

  onBusyChange(fn: (busy: boolean) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  get busy() {
    return this.current !== null || this.queue.length > 0;
  }

  // ---------------------------------------------------------------- internals

  private enqueue(job: Job) {
    if (job.priority === 'interactive') {
      // Only the latest interactive request matters.
      for (const j of this.queue.filter((q) => q.priority === 'interactive')) this.cancel(j);
      const cur = this.current;
      if (cur && !cur.stopped) {
        if (cur.priority === 'interactive') this.cancel(cur);
        else this.preempt(cur);
      }
      const firstBatch = this.queue.findIndex((q) => q.priority === 'batch');
      this.queue.splice(firstBatch === -1 ? this.queue.length : firstBatch, 0, job);
    } else {
      this.queue.push(job);
    }
    this.emitBusy();
    void this.pump();
  }

  /** Cancel by id: after preemption the queued copy is a different object with the same id. */
  private cancel(job: Job) {
    this.queue = this.queue.filter((q) => q.id !== job.id);
    const cur = this.current;
    if (cur && cur.id === job.id && !cur.stopped) {
      cur.stopped = 'cancel';
      this.worker?.postMessage('stop');
    }
    job.reject(new AbortError());
    this.emitBusy();
  }

  /** Stop a running batch job and put a fresh copy back at the front of the batch queue. */
  private preempt(job: Job) {
    job.stopped = 'preempt';
    this.worker?.postMessage('stop');
    const firstBatch = this.queue.findIndex((q) => q.priority === 'batch');
    this.queue.splice(firstBatch === -1 ? this.queue.length : firstBatch, 0, { ...job, stopped: undefined });
  }

  private async pump() {
    if (this.current) return;
    const job = this.queue.shift();
    if (!job) {
      this.emitBusy();
      return;
    }
    this.current = job;
    this.lines.clear();
    try {
      await this.ensureWorker();
    } catch (e) {
      this.current = null;
      job.reject(e instanceof Error ? e : new Error(String(e)));
      for (const j of this.queue.splice(0)) j.reject(new Error('Engine failed to start'));
      this.emitBusy();
      return;
    }
    if (job.stopped) {
      // Cancelled while the worker was starting.
      this.current = null;
      void this.pump();
      return;
    }
    const w = this.worker!;
    if (this.engineMultiPv !== job.multiPv) {
      w.postMessage(`setoption name MultiPV value ${job.multiPv}`);
      this.engineMultiPv = job.multiPv;
    }
    w.postMessage(`position fen ${job.fen}`);
    w.postMessage(`go depth ${job.depth}`);
  }

  private ensureWorker(): Promise<void> {
    if (this.ready) return this.ready;
    this.ready = new Promise<void>((resolve, reject) => {
      const w = new Worker(ENGINE_URL);
      this.worker = w;
      let initialized = false;
      w.onmessage = (ev: MessageEvent) => {
        const line = String(ev.data);
        if (!initialized) {
          if (line === 'uciok') w.postMessage('isready');
          else if (line === 'readyok') {
            initialized = true;
            resolve();
          }
          return;
        }
        this.onLine(line);
      };
      w.onerror = (ev) => {
        const err = new Error(`Stockfish worker error: ${ev.message || 'failed to load'}`);
        this.worker = null;
        this.ready = null;
        this.engineMultiPv = 1;
        if (!initialized) reject(err);
        else {
          const cur = this.current;
          this.current = null;
          cur?.reject(err);
          void this.pump();
        }
      };
      w.postMessage('uci');
      w.postMessage('setoption name Hash value 32');
    });
    return this.ready;
  }

  private onLine(line: string) {
    const job = this.current;
    if (!job) return;

    const info = parseInfo(line);
    if (info) {
      if (job.stopped) return;
      const turn = sideToMove(job.fen);
      this.lines.set(info.multipv, {
        multipv: info.multipv,
        depth: info.depth,
        score: toWhitePov(info.score, turn),
        pv: info.pv,
      });
      const now = performance.now();
      if (job.onInfo && now - this.lastStream >= STREAM_INTERVAL_MS) {
        this.lastStream = now;
        job.onInfo(this.snapshot(job));
      }
      return;
    }

    if (parseBestMove(line) !== undefined) {
      this.current = null;
      if (!job.stopped) {
        const result = this.snapshot(job);
        job.onInfo?.(result);
        void putCached(result);
        job.resolve(result);
      }
      void this.pump();
    }
  }

  private snapshot(job: Job): PositionEval {
    const lines = [...this.lines.values()].sort((a, b) => a.multipv - b.multipv);
    const best = lines[0];
    return {
      fen: job.fen,
      depth: best?.depth ?? 0,
      lines,
      score: best?.score ?? { type: 'cp', value: 0 },
      multiPv: job.multiPv,
    };
  }

  private emitBusy() {
    const b = this.busy;
    for (const fn of this.listeners) fn(b);
  }
}

function sideToMove(fen: string): 'w' | 'b' {
  return fen.split(' ')[1] === 'b' ? 'b' : 'w';
}

/** Checkmate / stalemate / insufficient material: no engine needed. */
export function terminalEval(fen: string, multiPv: number): PositionEval | null {
  const chess = new Chess(fen);
  if (chess.isCheckmate()) {
    const score: Score = { type: 'cp', value: chess.turn() === 'w' ? -MATE_CP : MATE_CP };
    return { fen, depth: 0, lines: [], score, terminal: 'checkmate', multiPv };
  }
  if (chess.isStalemate() || chess.isInsufficientMaterial()) {
    return { fen, depth: 0, lines: [], score: { type: 'cp', value: 0 }, terminal: 'draw', multiPv };
  }
  return null;
}

function trimLines(e: PositionEval, multiPv: number): PositionEval {
  return e.lines.length > multiPv ? { ...e, lines: e.lines.slice(0, multiPv), multiPv } : e;
}

/** App-wide engine instance (one Stockfish worker). */
export const engine = new EngineService();
