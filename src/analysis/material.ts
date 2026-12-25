import { Chess } from 'chess.js';
import { PIECE_VALUES } from './config';

/** Material balance in pawns, White minus Black. */
export function materialBalance(fen: string): number {
  const board = fen.split(' ')[0];
  let sum = 0;
  for (const ch of board) {
    const v = PIECE_VALUES[ch.toLowerCase()];
    if (v === undefined) continue;
    sum += ch === ch.toUpperCase() ? v : -v;
  }
  return sum;
}

/**
 * How much material the mover gives up with a move, judged by the engine's best line after it.
 * Plays up to `plies` moves of `pvAfter` (the line starting with the opponent's reply) and returns
 * the SMALLEST material deficit (vs. before the move) seen after any of those plies,
 * i.e. material that stays down for the whole horizon. 0 if no sacrifice.
 *
 * Example: Nxb5 cxb5 Bxb5+ → deficits 2, 1 → returns 1 (knight for two pawns, not a real sac).
 *          Qb8+ Nxb8 Rd8#  → deficits 9, 9 → returns 9.
 */
export function sacrificeAmount(fenBefore: string, fenAfter: string, pvAfter: string[], plies: number): number {
  const mover = fenBefore.split(' ')[1] === 'b' ? -1 : 1;
  const start = materialBalance(fenBefore) * mover;
  const line = pvAfter.slice(0, plies);
  if (line.length === 0) return 0;

  const chess = new Chess(fenAfter);
  let minDeficit = Infinity;
  for (const uci of line) {
    try {
      chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
    } catch {
      break;
    }
    const deficit = start - materialBalance(chess.fen()) * mover;
    minDeficit = Math.min(minDeficit, deficit);
  }
  return Number.isFinite(minDeficit) ? Math.max(0, minDeficit) : 0;
}
