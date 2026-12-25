import type { Color, ParsedGame } from '../chess/types';
import type { PositionEval } from '../engine/types';
import { classifyMove, type Classification, type MoveVerdict } from './classify';
import { gameAccuracy, moveAccuracy } from './accuracy';
import { winPercent } from './winPercent';
import { CLASSIFICATION, type ClassificationConfig } from './config';

export interface MoveReview extends MoveVerdict {
  ply: number;
  color: Color;
  accuracy: number;
}

export interface GameReview {
  /** moves[i] = review of game.moves[i]; null until both surrounding positions are evaluated. */
  moves: (MoveReview | null)[];
  /** Per-player accuracy; null until the whole game is evaluated. */
  accuracy: Record<Color, number | null>;
  counts: Record<Color, Record<Classification, number>>;
  complete: boolean;
}

const EMPTY_COUNTS = (): Record<Classification, number> => ({
  book: 0,
  brilliant: 0,
  great: 0,
  best: 0,
  excellent: 0,
  good: 0,
  inaccuracy: 0,
  mistake: 0,
  blunder: 0,
});

/**
 * Builds the move-by-move review from per-position evaluations (evals[i] ↔ game.fens[i]).
 * Works on partial results, so the move list fills in while the analysis runs.
 * A move is "book" while it and every move before it reach named opening positions.
 */
export function reviewGame(
  game: ParsedGame,
  evals: (PositionEval | null)[],
  isBookPosition: (fen: string) => boolean,
  cfg: ClassificationConfig = CLASSIFICATION,
): GameReview {
  const counts = { w: EMPTY_COUNTS(), b: EMPTY_COUNTS() };
  let inBook = true;

  const moves = game.moves.map((m, i): MoveReview | null => {
    inBook = inBook && isBookPosition(m.fenAfter);
    const before = evals[i];
    const after = evals[i + 1];
    if (!before || !after) return null;
    const prev = game.moves[i - 1];
    const v = classifyMove(
      {
        uci: m.uci,
        color: m.color,
        fenBefore: m.fenBefore,
        fenAfter: m.fenAfter,
        to: m.to,
        captured: m.captured,
        prevMove: prev ? { to: prev.to, captured: prev.captured } : undefined,
        isBook: inBook,
      },
      before,
      after,
      cfg,
    );
    counts[m.color][v.classification]++;
    return { ...v, ply: m.ply, color: m.color, accuracy: moveAccuracy(v.winBefore, v.winAfter) };
  });

  const complete = evals.length === game.fens.length && evals.every(Boolean);
  const startColor: Color = game.startFen.split(' ')[1] === 'b' ? 'b' : 'w';
  const accuracy = complete
    ? gameAccuracy(evals.map((e) => winPercent(e!.score)), startColor)
    : { w: null, b: null };

  return { moves, accuracy, counts, complete };
}
