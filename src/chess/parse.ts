import { Chess, DEFAULT_POSITION, validateFen } from 'chess.js';
import type { Color, GameMove, ParsedGame } from './types';

export class ParseError extends Error {}

/** Split a multi-game PGN file into separate games. */
export function splitPgn(text: string): string[] {
  const normalized = text.replace(/\r\n?/g, '\n').trim();
  if (!normalized) return [];
  // A new game starts at an [Event ...] tag that follows a blank line (or the file start).
  const parts = normalized.split(/\n\s*\n(?=\[Event\s)/);
  return parts.map((p) => p.trim()).filter(Boolean);
}

export function isFen(text: string): boolean {
  const t = text.trim();
  return !t.includes('\n') && t.split(/\s+/).length >= 4 && validateFen(t).ok;
}

/** Parse a single PGN game or a FEN string. Throws ParseError with a readable message. */
export function parseInput(text: string): ParsedGame {
  const t = text.trim();
  if (!t) throw new ParseError('Wklej PGN albo FEN.');
  if (isFen(t)) return fromFen(t);
  return parsePgn(t);
}

export function fromFen(fen: string): ParsedGame {
  const v = validateFen(fen.trim());
  if (!v.ok) throw new ParseError(`Niepoprawny FEN: ${v.error}`);
  const chess = new Chess(fen.trim());
  return { headers: { SetUp: '1', FEN: chess.fen() }, startFen: chess.fen(), moves: [], fens: [chess.fen()] };
}

export function parsePgn(pgn: string): ParsedGame {
  const chess = new Chess();
  try {
    chess.loadPgn(pgn);
  } catch (e) {
    throw new ParseError(`Nie udało się wczytać PGN: ${e instanceof Error ? e.message : String(e)}`);
  }
  const headers = Object.fromEntries(
    Object.entries(chess.getHeaders()).filter(([, v]) => v != null && v !== ''),
  ) as Record<string, string>;
  const history = chess.history({ verbose: true });
  const startFen = history.length > 0 ? history[0].before : headers.FEN ?? DEFAULT_POSITION;

  const moves: GameMove[] = history.map((m, i) => {
    const fullmove = Number(m.before.split(' ')[5]) || 1;
    return {
      ply: i + 1,
      moveNumber: fullmove,
      color: m.color as Color,
      san: m.san,
      uci: m.lan,
      from: m.from,
      to: m.to,
      piece: m.piece,
      captured: m.captured,
      promotion: m.promotion,
      fenBefore: m.before,
      fenAfter: m.after,
    };
  });

  if (moves.length === 0 && !headers.FEN && !/\d+\./.test(pgn)) {
    throw new ParseError('To nie wygląda na PGN ani FEN.');
  }

  return { headers, startFen, moves, fens: [startFen, ...moves.map((m) => m.fenAfter)] };
}

/** Short description used in game pickers: "White – Black (1-0)". */
export function gameLabel(g: ParsedGame): string {
  const w = g.headers.White ?? '?';
  const b = g.headers.Black ?? '?';
  const r = g.headers.Result ?? '*';
  return `${w} – ${b} (${r})`;
}
