import { describe, expect, it } from 'vitest';
import { gameAccuracy, moveAccuracy } from './accuracy';
import { reviewGame } from './review';
import { cp, ev } from './testUtils';
import { parseInput } from '../chess/parse';
import { OPERA_GAME } from '../chess/samples';

describe('moveAccuracy (Lichess formula)', () => {
  it('is 100 when the position does not get worse', () => {
    expect(moveAccuracy(50, 50)).toBe(100);
    expect(moveAccuracy(40, 60)).toBe(100);
  });

  it('matches reference values', () => {
    // 103.1668 * e^(-0.04354 * diff) - 3.1669 + 1
    expect(moveAccuracy(60, 50)).toBeCloseTo(64.58, 1);
    expect(moveAccuracy(55, 50)).toBeCloseTo(80.82, 1);
    expect(moveAccuracy(52, 50)).toBeCloseTo(92.39, 1);
  });

  it('is clamped to 0 for catastrophic moves', () => {
    expect(moveAccuracy(100, 0)).toBe(0);
  });

  it('decreases monotonically with the loss', () => {
    let prev = 101;
    for (let loss = 0; loss <= 60; loss += 5) {
      const a = moveAccuracy(80, 80 - loss);
      expect(a).toBeLessThanOrEqual(prev);
      prev = a;
    }
  });
});

describe('gameAccuracy', () => {
  it('perfect game → 100 for both', () => {
    const acc = gameAccuracy(Array(21).fill(50));
    expect(acc.w).toBeCloseTo(100, 5);
    expect(acc.b).toBeCloseTo(100, 5);
  });

  it('a blunder lowers only the blunderer', () => {
    // moves: W, B(blunder: White 50→90), W, B, …
    const wp = [50, 50, 90, 90, 90, 90, 90, 90, 90, 90, 90];
    const acc = gameAccuracy(wp);
    expect(acc.w).toBeCloseTo(100, 5);
    expect(acc.b!).toBeLessThan(80);
  });

  it('a bigger blunder costs more', () => {
    const small = gameAccuracy([50, 50, 60, 60, 60, 60, 60, 60]).b!;
    const big = gameAccuracy([50, 50, 90, 90, 90, 90, 90, 90]).b!;
    expect(big).toBeLessThan(small);
  });

  it('respects games starting with Black to move', () => {
    // first move by Black (no change), second by White (White 50→20: White blunders)
    const acc = gameAccuracy([50, 50, 20], 'b');
    expect(acc.b).toBeCloseTo(100, 5);
    expect(acc.w!).toBeLessThan(50);
  });

  it('returns null without moves', () => {
    expect(gameAccuracy([50])).toEqual({ w: null, b: null });
  });
});

describe('reviewGame', () => {
  const game = parseInput(OPERA_GAME);
  // Every played move is the engine's choice (its line = the rest of the game) and the evaluation never changes.
  const evals = game.fens.map((fen, i) =>
    ev(fen, [
      [cp(0), game.moves.slice(i).map((m) => m.uci)],
      [cp(-10), ['a2a3']],
    ]),
  );

  it('classifies every move and computes accuracy when complete', () => {
    const r = reviewGame(game, evals, () => false);
    expect(r.complete).toBe(true);
    // 16.Qb8+ gives up the queen (next move Nxb8) without changing the eval → brilliant; all others best.
    const qb8 = game.moves.findIndex((m) => m.san === 'Qb8+');
    expect(r.moves[qb8]?.classification).toBe('brilliant');
    expect(r.moves.filter((_, i) => i !== qb8).every((m) => m?.classification === 'best')).toBe(true);
    expect(r.counts.w.best + r.counts.b.best + r.counts.w.brilliant).toBe(game.moves.length);
    expect(r.accuracy.w).toBeCloseTo(100, 5);
    expect(r.accuracy.b).toBeCloseTo(100, 5);
  });

  it('marks opening moves as book only while the game stays in the book', () => {
    const bookPlies = new Set([1, 2, 3, 5]); // ply 4 leaves the book → ply 5 is not book anymore
    const r = reviewGame(game, evals, (fen) => bookPlies.has(game.fens.indexOf(fen)));
    expect(r.moves.slice(0, 5).map((m) => m?.classification)).toEqual(['book', 'book', 'book', 'best', 'best']);
  });

  it('handles partial analysis', () => {
    const partial = evals.map((e, i) => (i < 10 ? e : null));
    const r = reviewGame(game, partial, () => false);
    expect(r.complete).toBe(false);
    expect(r.moves[8]).not.toBeNull();
    expect(r.moves[9]).toBeNull();
    expect(r.accuracy).toEqual({ w: null, b: null });
  });
});
