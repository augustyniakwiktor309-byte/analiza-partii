import { describe, expect, it } from 'vitest';
import { parseBestMove, parseInfo, toWhitePov } from './uci';

describe('parseInfo', () => {
  it('parses a cp line with multipv and pv', () => {
    const i = parseInfo(
      'info depth 18 seldepth 24 multipv 2 score cp -35 nodes 123456 nps 900000 hashfull 50 tbhits 0 time 140 pv e7e5 g1f3 b8c6',
    );
    expect(i).toEqual({
      depth: 18,
      multipv: 2,
      score: { type: 'cp', value: -35 },
      bound: undefined,
      pv: ['e7e5', 'g1f3', 'b8c6'],
      nodes: 123456,
      nps: 900000,
    });
  });

  it('parses mate scores and bounds', () => {
    const i = parseInfo('info depth 10 multipv 1 score mate -3 upperbound nodes 10 pv h7h8 a1a8');
    expect(i?.score).toEqual({ type: 'mate', value: -3 });
    expect(i?.bound).toBe('upper');
  });

  it('ignores lines without pv or score', () => {
    expect(parseInfo('info string NNUE evaluation using nn-xxx.nnue')).toBeNull();
    expect(parseInfo('info depth 3 currmove e2e4 currmovenumber 1')).toBeNull();
    expect(parseInfo('readyok')).toBeNull();
  });
});

describe('parseBestMove', () => {
  it('handles normal and terminal bestmove', () => {
    expect(parseBestMove('bestmove e2e4 ponder e7e5')).toBe('e2e4');
    expect(parseBestMove('bestmove (none)')).toBeNull();
    expect(parseBestMove('info depth 1')).toBeUndefined();
  });
});

describe('toWhitePov', () => {
  it('flips the sign when Black is to move', () => {
    expect(toWhitePov({ type: 'cp', value: 50 }, 'b')).toEqual({ type: 'cp', value: -50 });
    expect(toWhitePov({ type: 'mate', value: -2 }, 'b')).toEqual({ type: 'mate', value: 2 });
    expect(toWhitePov({ type: 'cp', value: 50 }, 'w')).toEqual({ type: 'cp', value: 50 });
  });
});
