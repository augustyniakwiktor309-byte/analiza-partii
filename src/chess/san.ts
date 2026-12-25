import { Chess } from 'chess.js';

/** Converts a UCI line into SAN with move-number labels ("12.", "12…"). Stops at the first illegal move. */
export function pvToSan(fen: string, pv: string[]): { san: string; label: string }[] {
  const chess = new Chess(fen);
  const out: { san: string; label: string }[] = [];
  for (const [i, uci] of pv.entries()) {
    const turn = chess.turn();
    const num = chess.moveNumber();
    try {
      const m = chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
      out.push({ san: m.san, label: turn === 'w' ? `${num}.` : i === 0 ? `${num}…` : '' });
    } catch {
      break;
    }
  }
  return out;
}

/** "12…Nxe4 13.Qd5 Nf6" */
export function lineToText(fen: string, pv: string[]): string {
  return pvToSan(fen, pv)
    .map((m) => `${m.label}${m.san}`)
    .join(' ');
}

export function uciToSan(fen: string, uci?: string): string | null {
  if (!uci) return null;
  try {
    return new Chess(fen).move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }).san;
  } catch {
    return null;
  }
}
