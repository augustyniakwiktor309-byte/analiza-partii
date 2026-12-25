import { describe, expect, it } from 'vitest';
import { reviewGame } from '../analysis/review';
import { cp, ev, mate } from '../analysis/testUtils';
import { parsePgn } from '../chess/parse';
import { explain, phaseOf } from '../coach/explain';
import type { Score } from '../engine/types';
import { sideOf } from '../state/training';
import { extractTraining, gameId, type GameRecord } from './extract';
import { dueCards, INTERVALS_DAYS, newSchedule, reschedule } from './schedule';
import { mainAdvice, progressStats } from './stats';

const DAY = 86_400_000;

/** 1. e4 e5 2. Qh5 Nc6 3. Qxe5+ Nxe5: White gives the queen for a pawn. */
function queenBlunder() {
  const game = parsePgn('[White "Ja"]\n[Black "Rywal"]\n[Result "0-1"]\n[Date "2026.12.01"]\n\n1. e4 e5 2. Qh5 Nc6 3. Qxe5+ Nxe5 0-1');
  const lines: [Score, string[]][] = [
    [cp(30), ['e2e4', 'e7e5']],
    [cp(30), ['e7e5', 'g1f3']],
    [cp(30), ['d1h5', 'b8c6']],
    [cp(20), ['b8c6', 'f1c4']],
    [cp(20), ['f1c4', 'g7g6', 'h5f3', 'g8f6']],
    [cp(-900), ['c6e5', 'd2d4', 'e5c6']],
    [cp(-900), ['d2d4', 'e5c6']],
  ];
  const evals = game.fens.map((fen, i) => ev(fen, [lines[i]]));
  return { game, evals, review: reviewGame(game, evals, () => false) };
}

describe('explain', () => {
  it('names the lost piece, the better move and the kind of mistake', () => {
    const { game, evals, review } = queenBlunder();
    const x = explain({ move: game.moves[4], prev: game.moves[3], review: review.moves[4]!, before: evals[4], after: evals[5] });
    expect(x.theme).toBe('lost-material');
    expect(x.phase).toBe('opening');
    expect(x.problem).toContain('bije hetmana na e5');
    expect(x.gain).toContain('ozwija gońca');
    expect(x.bestLine[0]).toBe('f1c4');
    expect(x.speech).toContain('goniec na c4');
  });

  it('recognises an allowed mate before anything else', () => {
    const game = parsePgn('1. f3 e5 2. g4 *');
    const evals = game.fens.map((fen, i) => ev(fen, [i === 3 ? [mate(-1), ['d8h4']] : [cp(-50), ['e2e4', 'b8c6']]]));
    const review = reviewGame(game, evals, () => false);
    const x = explain({ move: game.moves[2], review: review.moves[2]!, before: evals[2], after: evals[3] });
    expect(x.theme).toBe('allowed-mate');
    expect(x.problem).toContain('mata w 1 ruchu');
  });

  it('does not call a trade with check an attack on the king', () => {
    const theme = (moves: string, reply: string[]) => {
      const game = parsePgn(moves);
      const last = game.moves.length;
      const evals = game.fens.map((fen, i) => ev(fen, [i === last ? [cp(-150), reply] : [cp(50), ['c2c3', 'a7a6']]]));
      const review = reviewGame(game, evals, () => false);
      return explain({ move: game.moves[last - 1], review: review.moves[last - 1]!, before: evals[last - 1], after: evals[last] }).theme;
    };
    expect(theme('1. e4 e5 2. d4 exd4 3. Bd2 Bb4 4. Bxb4 Nc6 5. Bd2 *', ['d8h4', 'g1f3'])).toBe('opening');
    expect(theme('1. e4 e5 2. f4 d6 3. h3 *', ['d8h4', 'g2g3'])).toBe('king-safety');
    expect(theme('1. e4 e6 2. d4 Bb4+ 3. Bd2 *', ['b4d2', 'd1d2'])).toBe('opening');
  });

  it('tells the phases apart', () => {
    expect(phaseOf('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', 1)).toBe('opening');
    expect(phaseOf('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', 20)).toBe('middlegame');
    expect(phaseOf('4k3/pp3r2/8/8/8/8/PP3R2/4K3 w - - 0 30', 30)).toBe('endgame');
  });
});

describe('extractTraining', () => {
  it('makes cards only from the chosen side', () => {
    const { game, evals, review } = queenBlunder();
    const mine = extractTraining(game, review, evals, 'w', null, 1000)!;
    expect(mine.cards).toHaveLength(1);
    expect(mine.cards[0]).toMatchObject({ playedSan: 'Qxe5+', bestUci: 'f1c4', color: 'w', box: 0, due: 1000 });
    expect(mine.record).toMatchObject({ outcome: 'loss', date: '2026-12-01', blunders: 1, themes: { 'lost-material': 1 } });
    expect(extractTraining(game, review, evals, 'b', null)!.cards).toHaveLength(0);
  });

  it('waits until the analysis is complete', () => {
    const { game, evals } = queenBlunder();
    const partial = [...evals.slice(0, 3), null, null, null, null];
    expect(extractTraining(game, reviewGame(game, partial, () => false), partial, 'w', null)).toBeNull();
  });
});

describe('sideOf', () => {
  const { game } = queenBlunder();
  it('uses the answer first, then known nicknames', () => {
    expect(sideOf({ nicks: [], sides: {} }, game)).toBeNull();
    expect(sideOf({ nicks: ['rywal'], sides: {} }, game)).toBe('b');
    expect(sideOf({ nicks: ['rywal'], sides: { [gameId(game)]: 'w' } }, game)).toBe('w');
  });
});

describe('schedule', () => {
  const now = new Date(2026, 11, 1, 20).getTime();
  const midnight = new Date(2026, 11, 1).getTime();

  it('spaces out solved cards and restarts failed ones', () => {
    const once = reschedule(newSchedule(now), true, now);
    expect(once.due).toBe(midnight + INTERVALS_DAYS[1] * DAY);
    const twice = reschedule(once, true, now);
    expect(twice.box).toBe(2);
    expect(reschedule(twice, false, now)).toMatchObject({ box: 0, due: midnight + DAY, attempts: 3, solved: 2 });
  });

  it('puts overdue repeats before new cards, and costly new cards first', () => {
    const card = (id: string, over: object) => ({ id, ...newSchedule(now), winBefore: 50, winAfter: 30, ...over });
    const cards = [
      card('small', {}),
      card('big', { winAfter: 5 }),
      card('repeat', { attempts: 1, due: now - DAY }),
      card('later', { attempts: 1, due: now + DAY }),
    ];
    expect(dueCards(cards, now).map((c) => c.id)).toEqual(['repeat', 'big', 'small']);
  });
});

describe('progressStats', () => {
  const { game, evals, review } = queenBlunder();
  const base = extractTraining(game, review, evals, 'w', null, 0)!.record;
  const rec = (i: number, over: Partial<GameRecord> = {}): GameRecord => ({ ...base, id: String(i), date: null, addedAt: i, accuracy: i < 10 ? 70 : 80, ...over });

  it('compares the last ten games with the ten before', () => {
    const s = progressStats(Array.from({ length: 20 }, (_, i) => rec(i)));
    expect(s.recentAccuracy).toBeCloseTo(80);
    expect(s.accuracyTrend).toBeCloseTo(10);
  });

  it('gives advice only with enough games', () => {
    expect(mainAdvice(progressStats([rec(0)]))).toBeNull();
    expect(mainAdvice(progressStats(Array.from({ length: 5 }, (_, i) => rec(i))))?.theme).toBe('lost-material');
  });

  it('counts opening points only from games with a result', () => {
    const s = progressStats([rec(0, { opening: 'Obrona', outcome: 'win' }), rec(1, { opening: 'Obrona', outcome: 'draw' }), rec(2, { opening: 'Obrona', outcome: null })]);
    expect(s.openings[0]).toMatchObject({ games: 3, points: 1.5, rated: 2 });
  });
});
