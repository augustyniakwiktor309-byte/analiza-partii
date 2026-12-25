import { Chess } from 'chess.js';
import type { PositionEval, Score } from '../engine/types';
import type { Color } from '../chess/types';
import { CLASSIFICATION, type ClassificationConfig } from './config';
import { sacrificeAmount } from './material';
import { winPercent } from './winPercent';

export type Classification =
  | 'book'
  | 'brilliant'
  | 'great'
  | 'best'
  | 'excellent'
  | 'good'
  | 'inaccuracy'
  | 'mistake'
  | 'blunder';

export interface ClassifyInput {
  uci: string;
  color: Color;
  fenBefore: string;
  fenAfter: string;
  to: string;
  captured?: string;
  /** The opponent's previous move (for recapture detection). */
  prevMove?: { to: string; captured?: string };
  isBook: boolean;
}

export interface MoveVerdict {
  classification: Classification;
  /** Mover's winning chances before / after the move (0–100). */
  winBefore: number;
  winAfter: number;
  /** max(0, winBefore − winAfter). */
  loss: number;
  /** Engine's best move in the position before (UCI), if known. */
  bestMove?: string;
  /** Material given up (pawns) if the move was a sacrifice. */
  sacrifice: number;
}

/** Win% from the mover's point of view. */
export function moverWin(score: Score, color: Color): number {
  const w = winPercent(score);
  return color === 'w' ? w : 100 - w;
}

function isForcedMateFor(score: Score, color: Color): boolean {
  if (score.type === 'mate') return color === 'w' ? score.value > 0 : score.value < 0;
  return color === 'w' ? score.value >= 50_000 : score.value <= -50_000; // checkmate on the board
}

/**
 * Classifies a single move from the evaluations of the position before and after it.
 * Both evaluations are from White's point of view (as produced by EngineService).
 */
export function classifyMove(
  m: ClassifyInput,
  before: PositionEval,
  after: PositionEval,
  cfg: ClassificationConfig = CLASSIFICATION,
): MoveVerdict {
  const winBefore = moverWin(before.score, m.color);
  const winAfter = moverWin(after.score, m.color);
  const loss = Math.max(0, winBefore - winAfter);
  const bestMove = before.lines[0]?.pv[0];
  const isEngineBest = bestMove === m.uci;
  const isBest = isEngineBest || loss <= cfg.bestMaxLoss;

  const sacrifice = sacrificeAmount(m.fenBefore, m.fenAfter, after.lines[0]?.pv ?? [], cfg.brilliant.pvPlies);
  const verdict = (classification: Classification): MoveVerdict => ({
    classification,
    winBefore,
    winAfter,
    loss,
    bestMove,
    sacrifice,
  });

  if (m.isBook) return verdict('book');

  // Brilliant: a (nearly) best move that gives up material and keeps at least equality.
  const b = cfg.brilliant;
  if (
    loss <= b.maxLoss &&
    sacrifice >= b.minSacrifice &&
    winAfter >= b.minWinAfter &&
    (winBefore < b.maxWinBefore || (b.allowIfForcedMate && isForcedMateFor(after.score, m.color)))
  ) {
    return verdict('brilliant');
  }

  // Great: the best move, and the alternative was clearly worse (the only good move).
  const alternative = before.lines.find((l) => l.pv[0] !== m.uci);
  if (isBest && alternative && before.lines.length >= 2) {
    const g = cfg.great;
    const secondWin = moverWin(alternative.score, m.color);
    const isRecapture = !!(m.captured && m.prevMove?.captured && m.prevMove.to === m.to);
    const forced = g.excludeForced && new Chess(m.fenBefore).moves().length <= 1;
    if (
      winAfter - secondWin >= g.minGapToSecond &&
      winBefore < g.maxWinBefore &&
      !(g.excludeRecaptures && isRecapture) &&
      !forced
    ) {
      return verdict('great');
    }
  }

  if (isBest) return verdict('best');
  if (loss < cfg.excellentMaxLoss) return verdict('excellent');
  if (loss < cfg.goodMaxLoss) return verdict('good');
  if (loss < cfg.inaccuracyMaxLoss) return verdict('inaccuracy');
  if (loss < cfg.mistakeMaxLoss) return verdict('mistake');
  return verdict('blunder');
}
