/**
 * Engine score, always from WHITE's point of view.
 * cp: centipawns (+ = White better). mate: moves to mate (+ = White mates, − = Black mates).
 */
export type Score = { type: 'cp'; value: number } | { type: 'mate'; value: number };

export interface EngineLine {
  /** 1 = best line. */
  multipv: number;
  depth: number;
  score: Score;
  /** Principal variation in UCI notation (e2e4, e7e8q, …). */
  pv: string[];
}

export type Terminal = 'checkmate' | 'draw';

export interface PositionEval {
  fen: string;
  /** Depth reached (of the best line). 0 for terminal positions. */
  depth: number;
  /** Sorted by multipv; empty for terminal positions. */
  lines: EngineLine[];
  /** Evaluation of the position (best line's score, or the result for terminal positions). */
  score: Score;
  terminal?: Terminal;
  /** Number of lines requested when this was computed (used by the cache). */
  multiPv: number;
}

export type Priority = 'interactive' | 'batch';

export interface AnalyzeOptions {
  depth: number;
  multiPv: number;
  priority: Priority;
  /** Streaming partial results (interactive analysis). */
  onInfo?: (e: PositionEval) => void;
  signal?: AbortSignal;
}
