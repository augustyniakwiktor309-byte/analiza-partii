/**
 * ⚙️  Move-classification thresholds. Tune freely, tests use these values.
 *
 * All "loss" values are drops in the MOVER's winning chances, in percentage points (0–100 scale),
 * computed with the Lichess win% formula from the engine evaluation before and after the move.
 * For reference: Lichess flags inaccuracy / mistake / blunder at 5 / 10 / 15 points of win% drop
 * (0.1 / 0.2 / 0.3 on its −1..1 "winning chances" scale).
 *
 * Order of checks: book → brilliant → great → best → excellent → good → inaccuracy → mistake → blunder.
 */
export const CLASSIFICATION = {
  /** A move counts as "best" if it is the engine's top move, or loses at most this much. */
  bestMaxLoss: 0.5,
  /** Upper bounds (exclusive) of each class. Anything ≥ mistakeMaxLoss is a blunder. */
  excellentMaxLoss: 2,
  goodMaxLoss: 5,
  inaccuracyMaxLoss: 10,
  mistakeMaxLoss: 15,

  /** "Świetny" (great): the only good move. */
  great: {
    /** The 2nd-best engine move must be worse than the played move by at least this much. */
    minGapToSecond: 10,
    /** Not "great" when the mover was already completely winning (e.g. mate in 1). */
    maxWinBefore: 95,
    /** Ignore obvious recaptures (taking back on the square the opponent just captured on). */
    excludeRecaptures: true,
    /** Ignore positions where only one legal move exists (forced). */
    excludeForced: true,
  },

  /** "Brilliant": a good material sacrifice. */
  brilliant: {
    /** The sacrifice must itself be (nearly) best. */
    maxLoss: 2,
    /** Net material given up, in pawns (P=1, N=B=3, R=5, Q=9). 3 = at least a minor piece net. Exchange sac = 2. */
    minSacrifice: 3,
    /** How many plies of the engine line after the move are checked; material must stay down for all of them. */
    pvPlies: 4,
    /** Mover's win% after the move: at least an equal position. */
    minWinAfter: 50,
    /** Mover's win% before the move must be below this (no brilliancies in totally won positions)… */
    maxWinBefore: 95,
    /** …unless the sacrifice leads to a forced mate. */
    allowIfForcedMate: true,
  },
} as const;

export const PIECE_VALUES: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };

export type ClassificationConfig = typeof CLASSIFICATION;
