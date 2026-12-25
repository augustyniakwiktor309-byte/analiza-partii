import type { Score } from '../engine/types';

/** Mate scores are mapped to a cp value this large (minus distance, so faster mates rank higher). */
const MATE_BASE_CP = 10_000;
/** Lichess clamps cp to ±1000 before converting to win%. */
const CP_CLAMP = 1000;
/** Lichess constant: https://github.com/lichess-org/scalachess (WinPercent.scala) */
const K = 0.00368208;

/** Score → centipawns from White's POV. Mates become ±(10000 − |n|). */
export function scoreToCp(s: Score): number {
  if (s.type === 'cp') return s.value;
  if (s.value === 0) return 0; // shouldn't happen (terminal positions use cp), be safe
  return Math.sign(s.value) * (MATE_BASE_CP - Math.abs(s.value));
}

/** Winning chances for White in percent (0..100), Lichess formula. */
export function winPercentFromCp(cp: number): number {
  const c = Math.max(-CP_CLAMP, Math.min(CP_CLAMP, cp));
  return 50 + 50 * (2 / (1 + Math.exp(-K * c)) - 1);
}

export function winPercent(s: Score): number {
  return winPercentFromCp(scoreToCp(s));
}

/** Human-readable score from White's POV: "+1.25", "-0.40", "M3", "-M2", "0.00". */
export function formatScore(s: Score): string {
  if (s.type === 'mate') return s.value >= 0 ? `M${s.value}` : `-M${-s.value}`;
  if (Math.abs(s.value) >= 50_000) return s.value > 0 ? '1-0' : '0-1';
  const v = s.value / 100;
  return (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(2);
}
