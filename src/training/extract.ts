import type { Color, GameMove, Opening, ParsedGame } from '../chess/types';
import type { PositionEval } from '../engine/types';
import type { GameReview } from '../analysis/review';
import { explain, phaseOf, type Explanation, type Phase, type Theme } from '../coach/explain';
import { newSchedule, type Schedule } from './schedule';

export interface PhaseStats {
  moves: number;
  /** Sum of win% lost, for the average per move. */
  loss: number;
  errors: number;
}

/** One analysed game of the user, reduced to what the progress view needs. */
export interface GameRecord {
  id: string;
  /** "YYYY-MM-DD" from the PGN, or null if unknown. */
  date: string | null;
  addedAt: number;
  side: Color;
  white: string;
  black: string;
  outcome: 'win' | 'draw' | 'loss' | null;
  accuracy: number;
  mistakes: number;
  blunders: number;
  phases: Record<Phase, PhaseStats>;
  themes: Partial<Record<Theme, number>>;
  /** Opening family, e.g. "Sicilian Defense". */
  opening: string | null;
}

/** A position from the user's own game where they went wrong: "find the better move". */
export interface Card extends Schedule {
  id: string;
  gameId: string;
  gameLabel: string;
  fen: string;
  prevMove: { from: string; to: string } | null;
  moveNumber: number;
  color: Color;
  playedUci: string;
  playedSan: string;
  bestUci: string;
  winBefore: number;
  winAfter: number;
  explanation: Explanation;
}

export function gameId(game: ParsedGame): string {
  const h = game.headers;
  const key = [h.White, h.Black, h.UTCDate ?? h.Date, h.UTCTime, game.startFen, ...game.moves.map((m) => m.uci)].join('|');
  let a = 5381;
  let b = 52711;
  for (let i = 0; i < key.length; i++) {
    a = (Math.imul(a, 33) ^ key.charCodeAt(i)) >>> 0;
    b = (Math.imul(b, 31) + key.charCodeAt(i)) >>> 0;
  }
  return a.toString(36) + b.toString(36);
}

/** Turns a finished review into a progress record and training cards for one side. */
export function extractTraining(
  game: ParsedGame,
  review: GameReview,
  evals: (PositionEval | null)[],
  side: Color,
  opening: Opening | null,
  now = Date.now(),
): { record: GameRecord; cards: Card[] } | null {
  const accuracy = review.accuracy[side];
  if (!review.complete || accuracy == null) return null;

  const id = gameId(game);
  const white = game.headers.White ?? 'Białe';
  const black = game.headers.Black ?? 'Czarne';
  const phases: Record<Phase, PhaseStats> = {
    opening: { moves: 0, loss: 0, errors: 0 },
    middlegame: { moves: 0, loss: 0, errors: 0 },
    endgame: { moves: 0, loss: 0, errors: 0 },
  };
  const themes: GameRecord['themes'] = {};
  const cards: Card[] = [];
  let mistakes = 0;
  let blunders = 0;

  game.moves.forEach((move: GameMove, i) => {
    const r = review.moves[i];
    if (move.color !== side || !r) return;
    const phase = phases[phaseOf(move.fenBefore, move.moveNumber)];
    phase.moves++;
    phase.loss += r.loss;
    if (r.classification !== 'mistake' && r.classification !== 'blunder') return;
    phase.errors++;
    if (r.classification === 'mistake') mistakes++;
    else blunders++;
    if (!r.bestMove || r.bestMove === move.uci) return;

    const prev = game.moves[i - 1];
    const explanation = explain({ move, prev, review: r, before: evals[i]!, after: evals[i + 1]! });
    themes[explanation.theme] = (themes[explanation.theme] ?? 0) + 1;
    cards.push({
      ...newSchedule(now),
      id: `${move.fenBefore.split(' ').slice(0, 4).join(' ')}|${move.uci}`,
      gameId: id,
      gameLabel: `${white} – ${black}`,
      fen: move.fenBefore,
      prevMove: prev ? { from: prev.from, to: prev.to } : null,
      moveNumber: move.moveNumber,
      color: side,
      playedUci: move.uci,
      playedSan: move.san,
      bestUci: r.bestMove,
      winBefore: r.winBefore,
      winAfter: r.winAfter,
      explanation,
    });
  });

  return {
    record: {
      id,
      date: isoDate(game.headers.UTCDate ?? game.headers.Date),
      addedAt: now,
      side,
      white,
      black,
      outcome: outcomeOf(game.headers.Result, side),
      accuracy,
      mistakes,
      blunders,
      phases,
      themes,
      opening: opening ? opening.name.split(':')[0] : null,
    },
    cards,
  };
}

function isoDate(d?: string): string | null {
  const m = /^(\d{4})\.(\d{2})\.(\d{2})$/.exec(d ?? '');
  return m ? `${m[1]}-${m[2]}-${m[3]}` : null;
}

function outcomeOf(result: string | undefined, side: Color): GameRecord['outcome'] {
  if (result === '1/2-1/2') return 'draw';
  if (result === '1-0') return side === 'w' ? 'win' : 'loss';
  if (result === '0-1') return side === 'b' ? 'win' : 'loss';
  return null;
}
