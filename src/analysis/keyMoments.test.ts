import { describe, expect, it } from 'vitest';
import { findKeyMoments } from './keyMoments';
import type { MoveReview } from './review';
import type { Classification } from './classify';

/** A move by `color` that took the mover from `before` to `after` win%. */
function mv(i: number, cls: Classification, before: number, after: number): MoveReview {
  const color = i % 2 === 0 ? 'w' : 'b';
  return {
    ply: i + 1,
    color,
    classification: cls,
    winBefore: before,
    winAfter: after,
    loss: Math.max(0, before - after),
    sacrifice: 0,
    accuracy: 100,
  };
}

describe('findKeyMoments', () => {
  it('picks notable moves by importance and returns them in game order', () => {
    const moves = [
      mv(0, 'book', 50, 50),
      mv(1, 'book', 50, 50),
      mv(2, 'mistake', 55, 43), // 12
      mv(3, 'best', 57, 57),
      mv(4, 'blunder', 60, 20), // 40
      mv(5, 'inaccuracy', 80, 74), // 6
      mv(6, 'brilliant', 30, 31), // small swing but bonus
      mv(7, 'blunder', 69, 30), // 39
      mv(8, 'mistake', 75, 64), // 11
      mv(9, 'mistake', 40, 30), // 10
    ];
    const km = findKeyMoments(moves);
    expect(km).toHaveLength(5);
    expect(km.map((k) => k.index)).toEqual([2, 4, 6, 7, 8]); // the weakest mistake (#9) is dropped
  });

  it('tops up with the biggest swings when there are few notable moves', () => {
    const moves = [mv(0, 'good', 50, 46), mv(1, 'inaccuracy', 54, 46), mv(2, 'blunder', 50, 10), mv(3, 'best', 90, 90)];
    const km = findKeyMoments(moves);
    expect(km.map((k) => k.index)).toEqual([0, 1, 2]);
  });

  it('ignores tiny swings, book moves and unanalysed moves', () => {
    const moves = [mv(0, 'book', 50, 20), null, mv(2, 'best', 50, 50), mv(3, 'excellent', 50, 49)];
    expect(findKeyMoments(moves)).toEqual([]);
  });

  it('reports the swing from White’s point of view', () => {
    const [k] = findKeyMoments([mv(0, 'best', 50, 50), mv(1, 'blunder', 50, 10)]);
    expect(k.swing).toBeCloseTo(40); // Black blundered → good for White
  });
});
