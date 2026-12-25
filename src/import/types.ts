export type Source = 'lichess' | 'chesscom';

/** A game from an online platform, normalised for the game picker. */
export interface OnlineGame {
  id: string;
  source: Source;
  url?: string;
  white: string;
  black: string;
  whiteRating?: number;
  blackRating?: number;
  /** "1-0" | "0-1" | "1/2-1/2" | "*" */
  result: string;
  /** Unix time in ms (game end, or start if end is unknown). */
  date: number;
  /** bullet / blitz / rapid / classical / daily / correspondence … */
  speed: string;
  rated: boolean;
  opening?: string;
  pgn: string;
}

export class ImportError extends Error {}

export const DEFAULT_MAX_GAMES = 20;

/** "1-0" etc. from the point of view of `username`: win / loss / draw. */
export function outcomeFor(g: OnlineGame, username: string): 'win' | 'loss' | 'draw' | null {
  const me = username.toLowerCase();
  const isWhite = g.white.toLowerCase() === me;
  const isBlack = g.black.toLowerCase() === me;
  if (!isWhite && !isBlack) return null;
  if (g.result === '1/2-1/2') return 'draw';
  if (g.result === '1-0') return isWhite ? 'win' : 'loss';
  if (g.result === '0-1') return isBlack ? 'win' : 'loss';
  return null;
}

export function validateUsername(name: string): string {
  const n = name.trim();
  if (!/^[A-Za-z0-9_-]{2,30}$/.test(n)) throw new ImportError('Nieprawidłowy nick (litery, cyfry, _ i -, 2–30 znaków).');
  return n;
}
