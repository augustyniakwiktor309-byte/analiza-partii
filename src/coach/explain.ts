import { Chess, type Square } from 'chess.js';
import type { Color } from '../chess/types';
import { pvToSan } from '../chess/san';
import { ACCUSATIVE, capitalize, mateFor, movesText, reasonsFor, settledGain, type CoachInput } from './comment';
import { sanToSpeech } from './sanSpeech';

export type Phase = 'opening' | 'middlegame' | 'endgame';
export type Theme = 'allowed-mate' | 'missed-mate' | 'lost-material' | 'missed-material' | 'king-safety' | 'opening' | 'endgame' | 'positional';

export const PHASE_LABEL: Record<Phase, string> = { opening: 'Debiut', middlegame: 'Gra środkowa', endgame: 'Końcówka' };

/** What kind of mistake it was, and the habit that prevents it. */
export const THEMES: Record<Theme, { label: string; tip: string }> = {
  'allowed-mate': {
    label: 'Dopuszczony mat',
    tip: 'Zanim zagrasz, sprawdź każdy szach, który przeciwnik będzie mógł dać po Twoim ruchu.',
  },
  'missed-mate': {
    label: 'Przeoczony mat',
    tip: 'Gdy król przeciwnika jest odsłonięty, zacznij od policzenia wszystkich szachów.',
  },
  'lost-material': {
    label: 'Strata materiału',
    tip: 'Przed ruchem zapytaj: co przeciwnik może teraz zbić? Sprawdź każdą swoją figurę bez obrony.',
  },
  'missed-material': {
    label: 'Niewykorzystana okazja',
    tip: 'W każdej pozycji sprawdź po kolei: szachy, bicia, groźby. Dopiero potem szukaj spokojnych ruchów.',
  },
  'king-safety': {
    label: 'Bezpieczeństwo króla',
    tip: 'Zanim coś zbijesz albo otworzysz linie, sprawdź, jakie szachy dostanie przeciwnik. Król w centrum to powód, żeby najpierw roszować.',
  },
  opening: {
    label: 'Gra w debiucie',
    tip: 'W debiucie rozwijaj skoczki i gońce, walcz o centrum i szybko roszuj. Nie ruszaj tej samej figury dwa razy bez powodu.',
  },
  endgame: {
    label: 'Technika końcówki',
    tip: 'W końcówce król jest silną figurą. Aktywizuj go i licz wyścigi pionków do końca.',
  },
  positional: {
    label: 'Plan i ustawienie figur',
    tip: 'Gdy nie ma taktyki, znajdź swoją najgorzej stojącą figurę i popraw jej pozycję.',
  },
};

export interface Explanation {
  theme: Theme;
  phase: Phase;
  /** What is wrong with the played move. */
  problem: string;
  /** What the better move does; null if no simple fact applies. */
  gain: string | null;
  /** Engine lines (UCI): after the played move, and the better one from the position before. */
  replyLine: string[];
  bestLine: string[];
  /** The whole explanation in words, for the voice. */
  speech: string;
}

const LINE_PLIES = 6;

/** Opening = first 10 moves; endgame = few pieces left (the same idea as Lichess: ≤ 6 non-pawn, non-king pieces). */
export function phaseOf(fen: string, moveNumber: number): Phase {
  const pieces = fen.split(' ')[0].replace(/[^qrbn]/gi, '').length;
  if (pieces <= 6) return 'endgame';
  return moveNumber <= 10 ? 'opening' : 'middlegame';
}

/** Full comparison of the played move with the better one, built only from engine lines and the position. */
export function explain({ move, prev, review, before, after }: CoachInput): Explanation {
  const opponent: Color = move.color === 'w' ? 'b' : 'w';
  const phase = phaseOf(move.fenBefore, move.moveNumber);
  const replyLine = (after.lines[0]?.pv ?? []).slice(0, LINE_PLIES);
  const fullBest = before.lines[0]?.pv ?? [];
  const bestLine = (fullBest[0] === review.bestMove ? fullBest : review.bestMove ? [review.bestMove] : []).slice(0, LINE_PLIES);

  const playedNet = settledGain(move.fenBefore, [move.uci, ...(after.lines[0]?.pv ?? [])], move.color);
  const bestNet = settledGain(move.fenBefore, fullBest, move.color);
  const mateAgainst = mateFor(after.score, opponent);
  const missedMate = mateFor(before.score, move.color);
  // Losing material only counts as such if the better move would not have lost it as well.
  const losesMaterial = playedNet !== null && playedNet <= -1 && playedNet < (bestNet ?? 0);
  const missesMaterial = bestNet !== null && bestNet >= 1 && (playedNet ?? 0) < bestNet;

  const loss = losesMaterial ? lostPiece(move, replyLine) : null;
  const reply = replyLine.length ? pvToSan(move.fenAfter, replyLine)[0].san : null;
  const chances = `Szanse spadły z ${review.winBefore.toFixed(0)}% do ${review.winAfter.toFixed(0)}%.`;

  let theme: Theme;
  let problem: (say: (san: string) => string) => string;
  if (mateAgainst) {
    theme = 'allowed-mate';
    problem = (say) => `Po ruchu ${say(move.san)} przeciwnik ma wymuszonego mata w ${movesText(mateAgainst)}.`;
  } else if (missedMate) {
    theme = 'missed-mate';
    problem = (say) => `Był tu wymuszony mat w ${movesText(missedMate)}, a ${say(move.san)} go wypuszcza.`;
  } else if (losesMaterial) {
    theme = 'lost-material';
    problem = (say) => `${loss?.sentence(say) ?? 'Przeciwnik zyskuje materiał w najlepszym wariancie.'} ${chances}`;
  } else if (missesMaterial) {
    theme = 'missed-material';
    problem = (say) => `Przepadła okazja na zysk materiału, której ${say(move.san)} nie wykorzystuje. ${chances}`;
  } else if (reply?.includes('+') && replyLine[0].slice(2, 4) !== move.to) {
    // (a check that takes the piece just moved is a trade, not an attack)
    theme = 'king-safety';
    problem = (say) => `Przeciwnik zaczyna atak na króla ruchem ${say(reply)}. ${chances}`;
  } else {
    theme = phase === 'middlegame' ? 'positional' : phase;
    problem = (say) => `Pozycja się pogarsza.${reply ? ` Najlepsza odpowiedź przeciwnika to ${say(reply)}.` : ''} ${chances}`;
  }

  const facts = review.bestMove ? reasonsFor(move, before, review.bestMove, prev, loss?.square) : [];
  if (!facts.length && losesMaterial) facts.push('nie traci materiału');
  const gain = facts.length ? `${capitalize(joinPl(facts))}.` : null;

  const bestWords = bestLine.length ? sanToSpeech(pvToSan(move.fenBefore, bestLine)[0].san) : null;
  const speech = [
    problem(sanToSpeech),
    bestWords && `Lepiej było zagrać ${bestWords}.`,
    gain && `Ten ruch ${joinPl(facts)}.`,
    `Zapamiętaj. ${THEMES[theme].tip}`,
  ]
    .filter(Boolean)
    .join(' ');

  return { theme, phase, problem: problem((s) => s), gain, replyLine, bestLine, speech };
}

interface Loss {
  square: string;
  sentence: (say: (san: string) => string) => string;
}

/** The first piece the opponent wins in the line after the played move, and how it became takeable. */
function lostPiece(move: CoachInput['move'], replyLine: string[]): Loss | null {
  const chess = new Chess(move.fenAfter);
  const opponent: Color = move.color === 'w' ? 'b' : 'w';
  let first: string | null = null;
  for (const [i, uci] of replyLine.entries()) {
    const m = chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
    first ??= m.san;
    if (m.color !== opponent || !m.captured) continue;
    const square = m.to;
    const piece = `${ACCUSATIVE[m.captured]} na ${square}`;
    if (i > 0) return { square, sentence: (say) => `Po ${say(first!)} przeciwnik zbija w głównym wariancie ${piece} (${say(m.san)}).` };
    const taken = `Przeciwnik bije ${piece} i zyskuje materiał.`;
    if (square === move.to) return { square, sentence: () => `${taken} To bierka, którą właśnie zagrano.` };
    const already = new Chess(move.fenBefore).attackers(square as Square, opponent).length > 0;
    return {
      square,
      sentence: () => `${taken} ${already ? 'To pole było atakowane już wcześniej, a zagrany ruch na to nie reaguje.' : 'Przed tym ruchem to pole nie było atakowane.'}`,
    };
  }
  return null;
}

const joinPl = (xs: string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} i ${xs[xs.length - 1]}`);
