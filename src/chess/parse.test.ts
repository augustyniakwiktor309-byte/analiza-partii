import { describe, expect, it } from 'vitest';
import { parseInput, splitPgn, isFen, ParseError } from './parse';
import { detectOpening } from './openings';
import { OPERA_GAME } from './samples';

describe('parseInput', () => {
  it('parses a PGN game with headers and moves', () => {
    const g = parseInput(OPERA_GAME);
    expect(g.headers.White).toBe('Paul Morphy');
    expect(g.moves).toHaveLength(33);
    expect(g.fens).toHaveLength(34);
    expect(g.moves[0]).toMatchObject({ ply: 1, moveNumber: 1, color: 'w', san: 'e4', uci: 'e2e4' });
    expect(g.moves[1]).toMatchObject({ moveNumber: 1, color: 'b', san: 'e5' });
    expect(g.moves.at(-1)?.san).toBe('Rd8#');
  });

  it('parses a FEN as a game without moves', () => {
    const fen = 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3';
    expect(isFen(fen)).toBe(true);
    const g = parseInput(fen);
    expect(g.moves).toHaveLength(0);
    expect(g.startFen).toBe(fen);
  });

  it('handles PGN starting from a custom FEN', () => {
    const pgn = `[SetUp "1"]\n[FEN "4k3/8/8/8/8/8/4P3/4K3 w - - 0 1"]\n\n1. e4 Kd7 *`;
    const g = parseInput(pgn);
    expect(g.startFen).toBe('4k3/8/8/8/8/8/4P3/4K3 w - - 0 1');
    expect(g.moves).toHaveLength(2);
  });

  it('rejects garbage', () => {
    expect(() => parseInput('hello world')).toThrow(ParseError);
    expect(() => parseInput('1. e4 e5 2. Ke3 Qh4')).toThrow(ParseError);
  });
});

describe('splitPgn', () => {
  it('splits a multi-game file', () => {
    const two = `${OPERA_GAME}\n\n[Event "Second"]\n\n1. d4 d5 *`;
    expect(splitPgn(two)).toHaveLength(2);
  });
});

describe('detectOpening', () => {
  it('finds the deepest named position', async () => {
    const g = parseInput(OPERA_GAME);
    const o = await detectOpening(g.fens);
    expect(o?.eco).toBe('C41');
    expect(o?.name).toContain('Philidor');
  });
});
