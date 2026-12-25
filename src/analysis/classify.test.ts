import { describe, expect, it } from 'vitest';
import { classifyMove, type ClassifyInput } from './classify';
import { sacrificeAmount, materialBalance } from './material';
import { CLASSIFICATION } from './config';
import { cp, cpForWin, ev, mate } from './testUtils';
import { parseInput } from '../chess/parse';
import { OPERA_GAME } from '../chess/samples';

// A quiet middlegame-ish position; the exact position does not matter for threshold tests.
const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const AFTER_E4 = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1';

const whiteMove = (over: Partial<ClassifyInput> = {}): ClassifyInput => ({
  uci: 'e2e4',
  color: 'w',
  fenBefore: START,
  fenAfter: AFTER_E4,
  to: 'e4',
  isBook: false,
  ...over,
});

/** White plays e2e4 (not the engine's choice d2d4) and ends up with `winAfter` percent. */
function lossCase(winAfter: number) {
  const before = ev(START, [[cp(0), ['d2d4']], [cp(0), ['e2e4']]]);
  const after = ev(AFTER_E4, [[cp(cpForWin(winAfter)), ['e7e5']]]);
  return classifyMove(whiteMove(), before, after);
}

describe('classifyMove: win% loss thresholds', () => {
  it.each([
    [50, 'best'], // no loss → best even if not the engine's top move
    [49.8, 'best'], // ≤ bestMaxLoss
    [49, 'excellent'],
    [47, 'good'],
    [43, 'inaccuracy'],
    [38, 'mistake'],
    [30, 'blunder'],
    [5, 'blunder'],
  ] as const)('winAfter %s%% → %s', (winAfter, expected) => {
    expect(lossCase(winAfter).classification).toBe(expected);
  });

  it('reports the loss in win% from the mover point of view', () => {
    const v = lossCase(40);
    expect(v.winBefore).toBeCloseTo(50, 5);
    expect(v.winAfter).toBeCloseTo(40, 0);
    expect(v.loss).toBeCloseTo(10, 0);
    expect(v.bestMove).toBe('d2d4');
  });

  it('uses the boundaries from config (exclusive upper bounds)', () => {
    expect(CLASSIFICATION.goodMaxLoss).toBe(5);
    expect(lossCase(50 - 4.9).classification).toBe('good');
    expect(lossCase(50 - 5.1).classification).toBe('inaccuracy');
  });

  it('works for Black (scores are White POV)', () => {
    const before = ev(AFTER_E4, [[cp(0), ['d7d5']], [cp(0), ['e7e5']]]);
    // After Black's move White is clearly better → Black lost ~25 win% → blunder.
    const after = ev('rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2', [[cp(cpForWin(75)), ['g1f3']]]);
    const v = classifyMove(
      { uci: 'e7e5', color: 'b', fenBefore: AFTER_E4, fenAfter: after.fen, to: 'e5', isBook: false },
      before,
      after,
    );
    expect(v.winBefore).toBeCloseTo(50, 5);
    expect(v.winAfter).toBeCloseTo(25, 0);
    expect(v.classification).toBe('blunder');
  });

  it('an improving move is never penalised', () => {
    const before = ev(START, [[cp(0), ['d2d4']]]);
    const after = ev(AFTER_E4, [[cp(200), ['e7e5']]]);
    expect(classifyMove(whiteMove(), before, after).loss).toBe(0);
  });
});

describe('classifyMove: book, great, brilliant', () => {
  it('book moves stay book regardless of the evaluation', () => {
    const before = ev(START, [[cp(0), ['d2d4']]]);
    const after = ev(AFTER_E4, [[cp(-300), ['e7e5']]]);
    expect(classifyMove(whiteMove({ isBook: true }), before, after).classification).toBe('book');
  });

  it('great = the only good move (alternative is much worse)', () => {
    const before = ev(START, [[cp(0), ['e2e4']], [cp(-400), ['d2d4']]]);
    const after = ev(AFTER_E4, [[cp(0), ['e7e5']]]);
    expect(classifyMove(whiteMove(), before, after).classification).toBe('great');
  });

  it('best (not great) when the alternative is about as good', () => {
    const before = ev(START, [[cp(0), ['e2e4']], [cp(-30), ['d2d4']]]);
    const after = ev(AFTER_E4, [[cp(0), ['e7e5']]]);
    expect(classifyMove(whiteMove(), before, after).classification).toBe('best');
  });

  it('mate in 1 in a won position is "best", not "great"', () => {
    const before = ev(START, [[mate(1), ['e2e4']], [cp(200), ['d2d4']]]);
    const after = ev(AFTER_E4, [[cp(100_000), []]]);
    expect(classifyMove(whiteMove(), before, after).classification).toBe('best');
  });

  it('a recapture is not "great", even if it is the only good move', () => {
    const before = ev(START, [[cp(0), ['e2e4']], [cp(-400), ['d2d4']]]);
    const after = ev(AFTER_E4, [[cp(0), ['e7e5']]]);
    const v = classifyMove(whiteMove({ captured: 'n', prevMove: { to: 'e4', captured: 'n' } }), before, after);
    expect(v.classification).toBe('best');
  });

  const opera = parseInput(OPERA_GAME);
  const qb8 = opera.moves.find((m) => m.san === 'Qb8+')!;

  it('brilliant: 16.Qb8+!! (queen sacrifice leading to mate)', () => {
    const before = ev(qb8.fenBefore, [[mate(2), ['b3b8', 'd7b8', 'd1d8']], [cp(900), ['d7c6']]]);
    const after = ev(qb8.fenAfter, [[mate(1), ['d7b8', 'd1d8']]]);
    const v = classifyMove({ ...qb8, isBook: false }, before, after);
    expect(v.sacrifice).toBe(9);
    expect(v.classification).toBe('brilliant');
  });

  it('not brilliant when the sacrifice does not work', () => {
    const before = ev(qb8.fenBefore, [[cp(300), ['d7c6']]]);
    const after = ev(qb8.fenAfter, [[cp(-500), ['d7b8', 'c1d2']]]);
    const v = classifyMove({ ...qb8, isBook: false }, before, after);
    expect(v.classification).toBe('blunder');
  });

  it('not brilliant in an already totally won position without forced mate', () => {
    const before = ev(qb8.fenBefore, [[cp(1500), ['b3b8']]]); // ~99.6% → above maxWinBefore
    const after = ev(qb8.fenAfter, [[cp(1500), ['d7b8', 'd1d8']]]);
    expect(classifyMove({ ...qb8, isBook: false }, before, after).classification).not.toBe('brilliant');
  });
});

describe('sacrificeAmount', () => {
  const opera = parseInput(OPERA_GAME);

  it('counts material that stays down over the engine line', () => {
    const qb8 = opera.moves.find((m) => m.san === 'Qb8+')!;
    expect(sacrificeAmount(qb8.fenBefore, qb8.fenAfter, ['d7b8', 'd1d8'], 4)).toBe(9);
  });

  it('knight for two pawns is a small sacrifice (below the brilliant threshold)', () => {
    const nxb5 = opera.moves.find((m) => m.san === 'Nxb5')!;
    // 10.Nxb5 cxb5 11.Bxb5+ → down 2 after cxb5, down 1 after Bxb5+
    expect(sacrificeAmount(nxb5.fenBefore, nxb5.fenAfter, ['c6b5', 'c4b5'], 4)).toBe(1);
  });

  it('is 0 for normal moves and empty lines', () => {
    expect(sacrificeAmount(START, AFTER_E4, ['e7e5', 'g1f3'], 4)).toBe(0);
    expect(sacrificeAmount(START, AFTER_E4, [], 4)).toBe(0);
  });

  it('materialBalance counts White minus Black', () => {
    expect(materialBalance(START)).toBe(0);
    expect(materialBalance('4k3/8/8/8/8/8/8/3QK3 w - - 0 1')).toBe(9);
  });
});
