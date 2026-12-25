import type { Classification } from './classify';
import type { MoveReview } from './review';

export const KEY_MOMENTS = {
  min: 3,
  max: 5,
  /** Classes that are always worth showing (if enough of them). */
  notable: ['blunder', 'mistake', 'brilliant', 'great'] as Classification[],
  /** Extra importance for good moves, so a brilliancy is not crowded out by small mistakes. */
  bonus: { brilliant: 25, great: 8 } as Partial<Record<Classification, number>>,
  /** Moves below this swing (win% points) are never "key", even to reach `min`. */
  minSwing: 3,
};

export interface KeyMoment {
  /** Index into game.moves (ply − 1). */
  index: number;
  review: MoveReview;
  /** Change of White's win% caused by the move (+ = good for White). */
  swing: number;
  importance: number;
}

/**
 * Picks the 3–5 most important moments of a game:
 *  1. notable moves (blunders, mistakes, brilliancies, great moves), ranked by how much they
 *     changed the game (win% swing) plus a bonus for brilliant/great;
 *  2. if fewer than `min`, topped up with the biggest remaining swings (e.g. inaccuracies);
 *  3. returned in game order.
 */
export function findKeyMoments(moves: (MoveReview | null)[], cfg = KEY_MOMENTS): KeyMoment[] {
  const all: KeyMoment[] = [];
  moves.forEach((r, index) => {
    if (!r || r.classification === 'book') return;
    const whiteBefore = r.color === 'w' ? r.winBefore : 100 - r.winBefore;
    const whiteAfter = r.color === 'w' ? r.winAfter : 100 - r.winAfter;
    const swing = whiteAfter - whiteBefore;
    // For good moves the "swing" is often ~0 (they keep the advantage); use the gap they avoided instead.
    const magnitude = Math.max(Math.abs(swing), r.loss);
    const importance = magnitude + (cfg.bonus[r.classification] ?? 0);
    all.push({ index, review: r, swing, importance });
  });

  const byImportance = (a: KeyMoment, b: KeyMoment) => b.importance - a.importance;
  const notable = all.filter((m) => cfg.notable.includes(m.review.classification)).sort(byImportance);
  const picked = notable.slice(0, cfg.max);

  if (picked.length < cfg.min) {
    const rest = all
      .filter((m) => !picked.includes(m) && Math.abs(m.swing) >= cfg.minSwing)
      .sort((a, b) => Math.abs(b.swing) - Math.abs(a.swing));
    picked.push(...rest.slice(0, cfg.min - picked.length));
  }

  return picked.sort((a, b) => a.index - b.index);
}
