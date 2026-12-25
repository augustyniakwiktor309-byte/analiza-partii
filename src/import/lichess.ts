import { DEFAULT_MAX_GAMES, ImportError, validateUsername, type OnlineGame } from './types';

/** Subset of the Lichess game export JSON (https://lichess.org/api#tag/Games/operation/apiGamesUser). */
export interface LichessGameJson {
  id: string;
  rated: boolean;
  variant: string;
  speed: string;
  createdAt: number;
  lastMoveAt?: number;
  status: string;
  winner?: 'white' | 'black';
  players: {
    white: { user?: { name: string }; rating?: number; aiLevel?: number };
    black: { user?: { name: string }; rating?: number; aiLevel?: number };
  };
  opening?: { eco: string; name: string };
  pgn?: string;
}

const API = 'https://lichess.org/api/games/user';

/** Variants that are ordinary chess (others can't be analysed by standard Stockfish/chess.js). */
const SUPPORTED_VARIANTS = new Set(['standard', 'fromPosition']);

export function mapLichessGame(g: LichessGameJson): OnlineGame | null {
  if (!g.pgn || !SUPPORTED_VARIANTS.has(g.variant)) return null;
  const name = (p: LichessGameJson['players']['white']) =>
    p.user?.name ?? (p.aiLevel ? `Stockfish poz. ${p.aiLevel}` : 'Anonim');
  const draw = !g.winner && !['started', 'created', 'aborted'].includes(g.status);
  return {
    id: g.id,
    source: 'lichess',
    url: `https://lichess.org/${g.id}`,
    white: name(g.players.white),
    black: name(g.players.black),
    whiteRating: g.players.white.rating,
    blackRating: g.players.black.rating,
    result: g.winner === 'white' ? '1-0' : g.winner === 'black' ? '0-1' : draw ? '1/2-1/2' : '*',
    date: g.lastMoveAt ?? g.createdAt,
    speed: g.speed,
    rated: g.rated,
    opening: g.opening ? `${g.opening.eco} ${g.opening.name}` : undefined,
    pgn: g.pgn,
  };
}

export function parseNdjson<T>(text: string): T[] {
  return text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => JSON.parse(l) as T);
}

/** Latest games of a Lichess user (newest first). Public API, no token needed. */
export async function fetchLichessGames(
  username: string,
  { max = DEFAULT_MAX_GAMES, signal }: { max?: number; signal?: AbortSignal } = {},
): Promise<OnlineGame[]> {
  const user = validateUsername(username);
  const params = new URLSearchParams({
    max: String(max),
    pgnInJson: 'true',
    opening: 'true',
    clocks: 'false',
    evals: 'false',
    moves: 'true',
    tags: 'true',
  });
  let res: Response;
  try {
    res = await fetch(`${API}/${encodeURIComponent(user)}?${params}`, {
      headers: { Accept: 'application/x-ndjson' },
      signal,
    });
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') throw e;
    throw new ImportError('Nie udało się połączyć z Lichess. Sprawdź połączenie z internetem.');
  }
  if (res.status === 404) throw new ImportError(`Nie ma użytkownika „${user}” na Lichess.`);
  if (res.status === 429) throw new ImportError('Lichess ogranicza liczbę zapytań. Spróbuj ponownie za minutę.');
  if (!res.ok) throw new ImportError(`Lichess zwrócił błąd ${res.status}.`);

  const games = parseNdjson<LichessGameJson>(await res.text());
  return games.map(mapLichessGame).filter((g): g is OnlineGame => g !== null);
}
