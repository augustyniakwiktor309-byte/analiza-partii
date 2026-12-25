import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchLichessGames, mapLichessGame, type LichessGameJson } from './lichess';
import { fetchChessComGames, mapChessComGame, openingFromEcoUrl, type ChessComGameJson } from './chesscom';
import { ImportError, outcomeFor, validateUsername } from './types';
import { parseInput } from '../chess/parse';

const PGN = '[White "alice"]\n[Black "bob"]\n[Result "1-0"]\n\n1. e4 e5 2. Qh5 Nc6 3. Bc4 Nf6 4. Qxf7# 1-0';

const lichessGame = (over: Partial<LichessGameJson> = {}): LichessGameJson => ({
  id: 'abcd1234',
  rated: true,
  variant: 'standard',
  speed: 'blitz',
  createdAt: 1_700_000_000_000,
  lastMoveAt: 1_700_000_300_000,
  status: 'mate',
  winner: 'white',
  players: { white: { user: { name: 'alice' }, rating: 1500 }, black: { user: { name: 'bob' }, rating: 1480 } },
  opening: { eco: 'C20', name: "King's Pawn Game" },
  pgn: PGN,
  ...over,
});

const chessComGame = (over: Partial<ChessComGameJson> = {}): ChessComGameJson => ({
  url: 'https://www.chess.com/game/live/1',
  uuid: 'u1',
  pgn: PGN,
  time_class: 'rapid',
  rated: true,
  rules: 'chess',
  end_time: 1_700_000_000,
  white: { username: 'Alice', rating: 1200, result: 'win' },
  black: { username: 'Bob', rating: 1190, result: 'checkmated' },
  eco: 'https://www.chess.com/openings/Kings-Pawn-Opening-Wayward-Queen-Attack',
  ...over,
});

function mockFetch(routes: Record<string, { status?: number; body: string }>) {
  const fn = vi.fn(async (url: string) => {
    const key = Object.keys(routes).find((k) => url.startsWith(k));
    if (!key) return new Response('not found', { status: 404 });
    return new Response(routes[key].body, { status: routes[key].status ?? 200 });
  });
  vi.stubGlobal('fetch', fn);
  return fn;
}

afterEach(() => vi.unstubAllGlobals());

describe('Lichess', () => {
  it('maps a game', () => {
    const g = mapLichessGame(lichessGame())!;
    expect(g).toMatchObject({
      source: 'lichess',
      white: 'alice',
      black: 'bob',
      whiteRating: 1500,
      result: '1-0',
      speed: 'blitz',
      opening: "C20 King's Pawn Game",
      url: 'https://lichess.org/abcd1234',
    });
    expect(parseInput(g.pgn).moves).toHaveLength(7);
  });

  it('maps draws, AI opponents and skips variants', () => {
    expect(mapLichessGame(lichessGame({ winner: undefined, status: 'draw' }))!.result).toBe('1/2-1/2');
    expect(mapLichessGame(lichessGame({ winner: undefined, status: 'started' }))!.result).toBe('*');
    expect(mapLichessGame(lichessGame({ players: { white: { aiLevel: 3 }, black: { user: { name: 'bob' } } } }))!.white).toBe(
      'Stockfish poz. 3',
    );
    expect(mapLichessGame(lichessGame({ variant: 'atomic' }))).toBeNull();
  });

  it('fetches NDJSON with the right request', async () => {
    const body = [lichessGame(), lichessGame({ id: 'x2', variant: 'crazyhouse' }), lichessGame({ id: 'x3' })]
      .map((g) => JSON.stringify(g))
      .join('\n');
    const fetchMock = mockFetch({ 'https://lichess.org/api/games/user/alice': { body } });
    const games = await fetchLichessGames('alice', { max: 5 });
    expect(games.map((g) => g.id)).toEqual(['abcd1234', 'x3']);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toContain('max=5');
    expect(url).toContain('pgnInJson=true');
    expect((init.headers as Record<string, string>).Accept).toBe('application/x-ndjson');
  });

  it('reports unknown users and rate limits', async () => {
    mockFetch({});
    await expect(fetchLichessGames('nobody')).rejects.toThrow(/Nie ma użytkownika/);
    mockFetch({ 'https://lichess.org': { status: 429, body: '' } });
    await expect(fetchLichessGames('alice')).rejects.toThrow(/ogranicza/);
  });
});

describe('Chess.com', () => {
  it('maps a game', () => {
    const g = mapChessComGame(chessComGame())!;
    expect(g).toMatchObject({
      source: 'chesscom',
      white: 'Alice',
      result: '1-0',
      speed: 'rapid',
      date: 1_700_000_000_000,
      opening: 'Kings Pawn Opening Wayward Queen Attack',
    });
  });

  it('extracts the opening name from the URL slug without trailing moves', () => {
    expect(openingFromEcoUrl('https://www.chess.com/openings/Modern-Defense-Pterodactyl-Defense-4.d5-d6-5.e4')).toBe(
      'Modern Defense Pterodactyl Defense',
    );
    expect(openingFromEcoUrl('https://www.chess.com/openings/Sicilian-Defense-2...d6')).toBe('Sicilian Defense');
    expect(openingFromEcoUrl('https://www.chess.com/openings/Ruy-Lopez-Opening')).toBe('Ruy Lopez Opening');
  });

  it('maps draws and skips variants', () => {
    const draw = chessComGame({
      white: { username: 'a', result: 'repetition' },
      black: { username: 'b', result: 'repetition' },
    });
    expect(mapChessComGame(draw)!.result).toBe('1/2-1/2');
    expect(mapChessComGame(chessComGame({ black: { username: 'b', result: 'win' }, white: { username: 'a', result: 'resigned' } }))!.result).toBe('0-1');
    expect(mapChessComGame(chessComGame({ rules: 'chess960' }))).toBeNull();
  });

  it('walks monthly archives from the newest until it has enough games', async () => {
    const base = 'https://api.chess.com/pub/player/alice/games';
    const month = (n: number, t0: number) =>
      JSON.stringify({ games: Array.from({ length: n }, (_, i) => chessComGame({ uuid: `${t0}-${i}`, end_time: t0 + i })) });
    const fetchMock = mockFetch({
      [`${base}/archives`]: { body: JSON.stringify({ archives: [`${base}/2026/10`, `${base}/2026/11`, `${base}/2026/12`] }) },
      [`${base}/2026/12`]: { body: month(2, 3000) },
      [`${base}/2026/11`]: { body: month(3, 2000) },
      [`${base}/2026/10`]: { body: month(3, 1000) },
    });
    const games = await fetchChessComGames('Alice', { max: 4 });
    expect(games.map((g) => g.id)).toEqual(['3000-1', '3000-0', '2000-2', '2000-1']); // newest first
    expect(fetchMock).toHaveBeenCalledTimes(3); // archives + Dec + Nov, October not needed
  });

  it('reports unknown users', async () => {
    mockFetch({});
    await expect(fetchChessComGames('nobody')).rejects.toThrow(ImportError);
  });
});

describe('helpers', () => {
  it('validates usernames', () => {
    expect(validateUsername('  Magnus_C ')).toBe('Magnus_C');
    expect(() => validateUsername('a b')).toThrow(ImportError);
    expect(() => validateUsername('x')).toThrow(ImportError);
  });

  it('computes the outcome for the searched player (case-insensitive)', () => {
    const g = mapChessComGame(chessComGame())!;
    expect(outcomeFor(g, 'alice')).toBe('win');
    expect(outcomeFor(g, 'BOB')).toBe('loss');
    expect(outcomeFor(g, 'carol')).toBeNull();
  });
});
