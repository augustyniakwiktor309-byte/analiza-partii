/**
 * Accuracy, exactly as Lichess computes it.
 * Source: lichess-org/lila, modules/analyse/src/main/AccuracyPercent.scala
 */
import type { Color } from '../chess/types';

/** Accuracy of a single move (0–100) from the mover's win% before and after it. */
export function moveAccuracy(winBefore: number, winAfter: number): number {
  if (winAfter >= winBefore) return 100;
  const winDiff = winBefore - winAfter;
  const raw = 103.1668100711649 * Math.exp(-0.04354415386753951 * winDiff) - 3.166924740191411;
  // +1 "uncertainty bonus" (due to imperfect analysis), as in Lichess.
  return clamp(raw + 1, 0, 100);
}

/**
 * Game accuracy per player.
 * @param winPercents White's win% of every position: [start, after move 1, after move 2, …]
 * @param startColor  side that made the first move (Black if the game starts from such a FEN)
 *
 * Each move's accuracy is weighted by the volatility (std. deviation of win%) of a sliding window
 * around it, so mistakes in sharp positions count more. The final value is the average of the
 * volatility-weighted mean and the harmonic mean (which punishes single big blunders).
 */
export function gameAccuracy(winPercents: number[], startColor: Color = 'w'): Record<Color, number | null> {
  const n = winPercents.length - 1; // number of moves
  if (n < 1) return { w: null, b: null };

  const windowSize = clamp(Math.floor(n / 10), 2, 8);
  const ws = Math.min(windowSize, winPercents.length);
  const windows: number[][] = [];
  for (let i = 0; i < ws - 2; i++) windows.push(winPercents.slice(0, ws));
  for (let i = 0; i + ws <= winPercents.length; i++) windows.push(winPercents.slice(i, i + ws));
  const weights = windows.map((w) => clamp(stdDev(w), 0.5, 12));

  const per: Record<Color, { acc: number; weight: number }[]> = { w: [], b: [] };
  for (let i = 0; i < n; i++) {
    const prev = winPercents[i];
    const next = winPercents[i + 1];
    const color: Color = (i % 2 === 0) === (startColor === 'w') ? 'w' : 'b';
    const acc = color === 'w' ? moveAccuracy(prev, next) : moveAccuracy(next, prev);
    per[color].push({ acc, weight: weights[i] ?? 0.5 });
  }

  const forColor = (xs: { acc: number; weight: number }[]): number | null => {
    if (xs.length === 0) return null;
    const wSum = xs.reduce((s, x) => s + x.weight, 0);
    const weighted = xs.reduce((s, x) => s + x.acc * x.weight, 0) / wSum;
    const harmonic = xs.length / xs.reduce((s, x) => s + 1 / Math.max(1, x.acc), 0);
    return (weighted + harmonic) / 2;
  };

  return { w: forColor(per.w), b: forColor(per.b) };
}

function stdDev(xs: number[]): number {
  const mean = xs.reduce((s, x) => s + x, 0) / xs.length;
  const variance = xs.reduce((s, x) => s + (x - mean) ** 2, 0) / xs.length;
  return Math.sqrt(variance);
}

function clamp(n: number, lo: number, hi: number) {
  return Math.max(lo, Math.min(hi, n));
}
