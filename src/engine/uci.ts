import type { Score } from './types';

export interface UciInfo {
  depth: number;
  multipv: number;
  /** Score from the SIDE TO MOVE's point of view (raw UCI). */
  score: Score;
  bound?: 'lower' | 'upper';
  pv: string[];
  nodes?: number;
  nps?: number;
}

/**
 * Parses an "info … score … pv …" line. Returns null for lines without a score+pv
 * (e.g. "info string", "info currmove", "info depth 5 seldepth 7" without pv).
 */
export function parseInfo(line: string): UciInfo | null {
  if (!line.startsWith('info ')) return null;
  const t = line.split(/\s+/);
  let depth = -1;
  let multipv = 1;
  let score: Score | null = null;
  let bound: UciInfo['bound'];
  let pv: string[] = [];
  let nodes: number | undefined;
  let nps: number | undefined;

  for (let i = 1; i < t.length; i++) {
    switch (t[i]) {
      case 'depth':
        depth = Number(t[++i]);
        break;
      case 'multipv':
        multipv = Number(t[++i]);
        break;
      case 'nodes':
        nodes = Number(t[++i]);
        break;
      case 'nps':
        nps = Number(t[++i]);
        break;
      case 'score': {
        const kind = t[++i];
        const value = Number(t[++i]);
        if (kind === 'cp') score = { type: 'cp', value };
        else if (kind === 'mate') score = { type: 'mate', value };
        if (t[i + 1] === 'lowerbound' || t[i + 1] === 'upperbound') {
          bound = t[++i] === 'lowerbound' ? 'lower' : 'upper';
        }
        break;
      }
      case 'pv':
        pv = t.slice(i + 1);
        i = t.length;
        break;
    }
  }

  if (depth < 0 || !score || pv.length === 0) return null;
  return { depth, multipv, score, bound, pv, nodes, nps };
}

/** "bestmove e2e4 ponder e7e5" → "e2e4"; "bestmove (none)" → null. */
export function parseBestMove(line: string): string | null | undefined {
  if (!line.startsWith('bestmove')) return undefined;
  const mv = line.split(/\s+/)[1];
  return mv && mv !== '(none)' ? mv : null;
}

/** Converts a side-to-move score to White's point of view. */
export function toWhitePov(score: Score, sideToMove: 'w' | 'b'): Score {
  if (sideToMove === 'w') return score;
  return { type: score.type, value: -score.value } as Score;
}
