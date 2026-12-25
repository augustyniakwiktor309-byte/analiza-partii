import { describe, expect, it } from 'vitest';
import { parsePgn } from '../chess/parse';
import { cp, ev, mate } from '../analysis/testUtils';
import type { MoveReview } from '../analysis/review';
import type { Classification } from '../analysis/classify';
import type { GameMove } from '../chess/types';
import { betterMove, coachComment, settledGain } from './comment';
import { sanToSpeech } from './sanSpeech';
import { defaultVoice } from './voice';

describe('sanToSpeech', () => {
  it.each([
    ['e4', 'pion na e4'],
    ['exd5', 'pion bije na d5'],
    ['Nf3', 'skoczek na f3'],
    ['Nbd2', 'skoczek z b na d2'],
    ['R1xe5', 'wieża z 1 bije na e5'],
    ['Qh5+', 'hetman na h5 z szachem'],
    ['Rd8#', 'wieża na d8 i mat'],
    ['bxa8=Q+', 'pion bije na a8 z promocją na hetmana z szachem'],
    ['O-O', 'krótka roszada'],
    ['O-O-O+', 'długa roszada z szachem'],
  ])('%s → %s', (san, words) => expect(sanToSpeech(san)).toBe(words));
});

const rev = (move: GameMove, classification: Classification, bestMove: string): MoveReview => ({
  classification,
  bestMove,
  winBefore: 50,
  winAfter: 30,
  loss: 20,
  sacrifice: 0,
  ply: move.ply,
  color: move.color,
  accuracy: 50,
});

describe('coachComment', () => {
  it('names the better move and why, in notation on screen and in words aloud', () => {
    const g = parsePgn('1. e4 e5 2. Nf3 d6 *');
    const move = g.moves[3];
    const c = coachComment({
      move,
      prev: g.moves[2],
      review: rev(move, 'inaccuracy', 'b8c6'),
      before: ev(move.fenBefore, [[cp(30), ['b8c6', 'f1b5', 'a7a6']]]),
      after: ev(move.fenAfter, [[cp(80), ['d2d4', 'g8f6', 'b1c3']]]),
    });
    expect(c.text).toContain('Lepszy ruch to Nc6: rozwija skoczka.');
    expect(c.speech).toMatch(/^Pion na d6\. /);
    expect(c.speech).toContain('Lepszy ruch to skoczek na c6: rozwija skoczka.');
    expect(c.speech).not.toContain('Nc6');
    expect(c.isError).toBe(true);
  });

  it('says which piece the opponent can win', () => {
    const g = parsePgn('1. e4 e5 2. Qh5 Nc6 3. Qxe5+ *');
    const move = g.moves[4];
    const c = coachComment({
      move,
      prev: g.moves[3],
      review: rev(move, 'blunder', 'f1c4'),
      before: ev(move.fenBefore, [[cp(20), ['f1c4', 'g7g6', 'h5f3']]]),
      after: ev(move.fenAfter, [[cp(-900), ['c6e5', 'd2d4', 'e5c6']]]),
    });
    expect(c.text).toContain('Przeciwnik może zbić hetmana na e5 i zyskać materiał.');
  });

  it('warns about a forced mate and points out a missed one', () => {
    const g = parsePgn('1. f3 e5 2. g4 *');
    const move = g.moves[2];
    const c = coachComment({
      move,
      review: rev(move, 'blunder', 'e2e4'),
      before: ev(move.fenBefore, [[cp(-50), ['e2e4', 'b8c6']]]),
      after: ev(move.fenAfter, [[mate(-1), ['d8h4']]]),
    });
    expect(c.text).toContain('Teraz przeciwnik ma wymuszonego mata w 1 ruchu.');

    const g2 = parsePgn('1. f3 e5 2. g4 d5 *');
    const missed = g2.moves[3];
    const m = coachComment({
      move: missed,
      review: rev(missed, 'blunder', 'd8h4'),
      before: ev(missed.fenBefore, [[mate(-1), ['d8h4']]]),
      after: ev(missed.fenAfter, [[cp(-50), ['d2d4', 'b8c6']]]),
    });
    expect(m.text).toContain('Lepszy ruch to Qh4#: kończy partię matem.');
  });

  it('does not suggest an alternative to the best move', () => {
    const g = parsePgn('1. e4 *');
    const move = g.moves[0];
    const c = coachComment({
      move,
      review: rev(move, 'best', 'e2e4'),
      before: ev(move.fenBefore, [[cp(30), ['e2e4', 'e7e5']]]),
      after: ev(move.fenAfter, [[cp(30), ['e7e5', 'g1f3']]]),
    });
    expect(c.betterSan).toBeNull();
    expect(c.text).not.toContain('epszy ruch to');
  });
});

describe('defaultVoice', () => {
  const paulina = { name: 'Microsoft Paulina - Polish (Poland)' };
  const adam = { name: 'Microsoft Adam - Polish (Poland)' };
  it('gives the sage a male voice when there is one', () => {
    expect(defaultVoice([paulina, adam], true)).toBe(adam);
    expect(defaultVoice([paulina, adam], false)).toBe(paulina);
    expect(defaultVoice([paulina], true)).toBe(paulina);
    expect(defaultVoice([], true)).toBeUndefined();
  });
});

describe('betterMove', () => {
  const move = parsePgn('1. e4 *').moves[0];
  it('gives the move to draw next to the played one', () => {
    expect(betterMove(move, rev(move, 'mistake', 'd2d4'))).toBe('d2d4');
    expect(betterMove(move, rev(move, 'good', 'd2d4'))).toBe('d2d4');
  });
  it('gives nothing when the played move was good enough', () => {
    expect(betterMove(move, rev(move, 'best', 'e2e4'))).toBeNull();
    expect(betterMove(move, rev(move, 'excellent', 'd2d4'))).toBeNull();
    expect(betterMove(move, rev(move, 'book', 'd2d4'))).toBeNull();
  });
});

describe('settledGain', () => {
  it('does not count an exchange that the line cuts in the middle', () => {
    const fen = parsePgn('1. e4 d5 *').moves[1].fenAfter;
    expect(settledGain(fen, ['e4d5'], 'w')).toBeNull();
    expect(settledGain(fen, ['e4d5', 'd8d5', 'b1c3', 'd5a5'], 'w')).toBe(0);
  });
});
