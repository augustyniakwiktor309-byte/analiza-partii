import type { EngineLine, PositionEval, Score } from '../engine/types';

const K = 0.00368208;

/** Inverse of the Lichess win% formula: the cp (White POV) that gives White `win` percent. */
export function cpForWin(win: number): number {
  return Math.round(-Math.log(100 / win - 1) / K);
}

export const cp = (value: number): Score => ({ type: 'cp', value });
export const mate = (value: number): Score => ({ type: 'mate', value });

/** Builds a PositionEval; lines are [score, pv] pairs, the first one is the best. */
export function ev(fen: string, lines: [Score, string[]][], depth = 18): PositionEval {
  const engineLines: EngineLine[] = lines.map(([score, pv], i) => ({ multipv: i + 1, depth, score, pv }));
  return { fen, depth, lines: engineLines, score: engineLines[0]?.score ?? cp(0), multiPv: Math.max(2, lines.length) };
}
