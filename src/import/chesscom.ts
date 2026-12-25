import { DEFAULT_MAX_GAMES, ImportError, validateUsername, type OnlineGame } from './types';

/** Subset of the Chess.com PubAPI monthly archive (https://www.chess.com/news/view/published-data-api). */
export interface ChessComGameJson {
  url: string;
  uuid?: string;
  pgn?: string;
  time_class: string;
  rated: boolean;
  rules: string;
  end_time: number; // seconds
  initial_setup?: string;
  white: { username: string; rating?: number; result: string };
  black: { username: string; rating?: number; result: string };
  eco?: string; // URL like https://www.chess.com/openings/Sicilian-Defense...
}

const API = 'https://api.chess.com/pub/player';

/** Result codes meaning a draw (both players get one of these). */
const DRAW_RESULTS = new Set(['agreed', 'repetition', 'stalemate', 'insufficient', '50move', 'timevsinsufficient']);

export function mapChessComGame(g: ChessComGameJson): OnlineGame | null {
  if (!g.pgn || g.rules !== 'chess') return null;
  const result =
    g.white.result === 'win' ? '1-0' : g.black.result === 'win' ? '0-1' : DRAW_RESULTS.has(g.white.result) ? '1/2-1/2' : '*';
  const opening = g.eco ? openingFromEcoUrl(g.eco) : undefined;
  return {
    id: g.uuid ?? g.url,
    source: 'chesscom',
    url: g.url,
    white: g.white.username,
    black: g.black.username,
    whiteRating: g.white.rating,
    blackRating: g.black.rating,
    result,
    date: g.end_time * 1000,
    speed: g.time_class,
    rated: g.rated,
    opening: opening || undefined,
    pgn: g.pgn,
  };
}

/**
 * ".../openings/Sicilian-Defense-Hyperaccelerated-Dragon-4.dxc5-Qa5" → "Sicilian Defense Hyperaccelerated Dragon"
 * (the slug ends with the moves that follow the named line; we drop them).
 */
export function openingFromEcoUrl(url: string): string | undefined {
  const slug = decodeURIComponent(url.split('/').pop() ?? '');
  const words = slug.split('-');
  const firstMove = words.findIndex((w) => /^\d+\./.test(w));
  const name = (firstMove === -1 ? words : words.slice(0, firstMove)).join(' ').trim();
  return name || undefined;
}

async function getJson<T>(url: string, signal?: AbortSignal, user?: string): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, { signal, headers: { Accept: 'application/json' } });
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') throw e;
    throw new ImportError('Nie udało się połączyć z Chess.com. Sprawdź połączenie z internetem.');
  }
  if (res.status === 404) throw new ImportError(`Nie ma użytkownika „${user}” na Chess.com.`);
  if (res.status === 429) throw new ImportError('Chess.com ogranicza liczbę zapytań. Spróbuj ponownie za minutę.');
  if (!res.ok) throw new ImportError(`Chess.com zwrócił błąd ${res.status}.`);
  return (await res.json()) as T;
}

/**
 * Latest games of a Chess.com user (newest first). Games are published in monthly archives,
 * so we walk back from the newest month until we have `max` games (at most `maxMonths` months).
 */
export async function fetchChessComGames(
  username: string,
  { max = DEFAULT_MAX_GAMES, maxMonths = 3, signal }: { max?: number; maxMonths?: number; signal?: AbortSignal } = {},
): Promise<OnlineGame[]> {
  const user = validateUsername(username).toLowerCase();
  const { archives } = await getJson<{ archives: string[] }>(`${API}/${encodeURIComponent(user)}/games/archives`, signal, user);
  const out: OnlineGame[] = [];
  for (const url of [...archives].reverse().slice(0, maxMonths)) {
    const { games } = await getJson<{ games: ChessComGameJson[] }>(url, signal, user);
    const mapped = games
      .map(mapChessComGame)
      .filter((g): g is OnlineGame => g !== null)
      .sort((a, b) => b.date - a.date);
    out.push(...mapped);
    if (out.length >= max) break;
  }
  return out.slice(0, max);
}
