import { Chess, type Square } from 'chess.js';
import type { Color, GameMove } from '../chess/types';
import type { PositionEval, Score } from '../engine/types';
import type { MoveReview } from '../analysis/review';
import type { Classification } from '../analysis/classify';
import { PIECE_VALUES } from '../analysis/config';
import { uciToSan } from '../chess/san';
import { sanToSpeech } from './sanSpeech';

/** What the coach says about a move: `text` is shown (SAN), `speech` is read out (words). */
export interface CoachComment {
  text: string;
  speech: string;
  /** The better move, if there was one. */
  betterSan: string | null;
  /** True for inaccuracies, mistakes and blunders. */
  isError: boolean;
}

export const ACCUSATIVE: Record<string, string> = { p: 'pionka', n: 'skoczka', b: 'gońca', r: 'wieżę', q: 'hetmana' };

const VERDICT: Record<Classification, string[]> = {
  book: ['To ruch z teorii otwarć.'],
  brilliant: ['Brawo! Znakomite poświęcenie, które działa.'],
  great: ['Świetnie! To jedyny dobry ruch w tej pozycji.'],
  best: ['To najlepszy ruch.', 'Dokładnie tak, najlepszy ruch.', 'Najlepszy wybór w tej pozycji.'],
  excellent: ['Doskonały ruch.', 'Bardzo dobry ruch.'],
  good: ['Dobry ruch.', 'Solidny ruch.'],
  inaccuracy: ['To niedokładność.', 'Niezbyt dokładny ruch.'],
  mistake: ['To błąd.'],
  blunder: ['To poważny błąd!'],
};

const ERRORS: Classification[] = ['inaccuracy', 'mistake', 'blunder'];

export interface CoachInput {
  move: GameMove;
  /** Opponent's previous move; tells winning material apart from recapturing. */
  prev?: GameMove;
  review: MoveReview;
  before: PositionEval;
  after: PositionEval;
}

/** The better move the coach recommends (UCI), or null if the played one was good enough. */
export function betterMove(move: GameMove, review: MoveReview): string | null {
  const worthMentioning = ERRORS.includes(review.classification) || review.classification === 'good';
  return worthMentioning && review.bestMove && review.bestMove !== move.uci ? review.bestMove : null;
}

/** Builds the comment from engine data only (no language model, works offline). */
export function coachComment({ move, prev, review, before, after }: CoachInput): CoachComment {
  const cls = review.classification;
  const isError = ERRORS.includes(cls);
  const variants = VERDICT[cls];
  const verdict = move.san.endsWith('#') ? 'Koniec partii!' : variants[move.ply % variants.length];

  const better = betterMove(move, review);
  const betterSan = better ? uciToSan(move.fenBefore, better) : null;

  const render = (say: (san: string) => string): string => {
    const parts = [verdict];
    const problem = isError ? problemWith(move, after) : null;
    if (problem) parts.push(problem);
    if (betterSan) {
      const why = reasonFor(move, before, review.bestMove!, prev);
      parts.push(`${isError ? 'Lepszy ruch' : 'Jeszcze lepszy ruch'} to ${say(betterSan)}${why ? `: ${why}` : ''}.`);
    }
    return parts.join(' ');
  };

  return {
    text: render((s) => s),
    speech: `${capitalize(sanToSpeech(move.san))}. ${render(sanToSpeech)}`,
    betterSan,
    isError,
  };
}

/** What went wrong after the played move. */
function problemWith(move: GameMove, after: PositionEval): string | null {
  const opponent: Color = move.color === 'w' ? 'b' : 'w';
  const mateAgainst = mateFor(after.score, opponent);
  if (mateAgainst) return `Teraz przeciwnik ma wymuszonego mata w ${movesText(mateAgainst)}.`;
  const pv = after.lines[0]?.pv ?? [];
  const net = settledGain(move.fenBefore, [move.uci, ...pv], move.color);
  if (net !== null && net <= -1) {
    const target = new Chess(move.fenAfter).get(pv[0]?.slice(2, 4) as Square);
    return target && target.color === move.color
      ? `Przeciwnik może zbić ${ACCUSATIVE[target.type]} na ${pv[0].slice(2, 4)} i zyskać materiał.`
      : 'Przeciwnik może teraz zyskać materiał.';
  }
  return null;
}

/** Why the engine's move is good: the most important fact, or null if nothing simple applies. */
function reasonFor(move: GameMove, before: PositionEval, best: string, prev?: GameMove): string | null {
  return reasonsFor(move, before, best, prev)[0] ?? null;
}

/**
 * Concrete, checkable facts about the engine's move, most important first.
 * `threatened` = square of the piece lost after the played move (does the better move save it?).
 */
export function reasonsFor(move: GameMove, before: PositionEval, best: string, prev?: GameMove, threatened?: string): string[] {
  const { color } = move;
  const start = new Chess(move.fenBefore);
  const chess = new Chess(move.fenBefore);
  const m = chess.move({ from: best.slice(0, 2), to: best.slice(2, 4), promotion: best[4] });
  if (chess.isCheckmate()) return ['kończy partię matem'];
  const mate = mateFor(before.score, color);
  if (mate) return [`prowadzi do mata w ${movesText(mate)}`];

  const out: string[] = [];
  const line = before.lines[0]?.pv ?? [];
  const net = line[0] === best ? settledGain(move.fenBefore, line, color) : null;
  if (m.captured && prev?.captured && prev.to === m.to) out.push('odzyskuje materiał');
  else if (net !== null && net >= 1) out.push('zyskuje materiał');

  if (threatened && threatened !== move.to) {
    const piece = start.get(threatened as Square);
    if (piece?.color === color && piece.type !== 'k') {
      if (m.from === threatened) out.push(`zabiera zagrożoną bierkę z ${threatened}`);
      else if (defends(chess, m.to, threatened as Square, color) && !defends(start, m.from, threatened as Square, color))
        out.push(`broni ${ACCUSATIVE[piece.type]} na ${threatened}`);
    }
  }

  const targets = attackedPieces(chess, m.to, color);
  if (targets.length >= 2) out.push(`atakuje naraz ${targets.slice(0, 2).map((t) => `${ACCUSATIVE[t.type]} na ${t.square}`).join(' i ')}`);
  else if (targets.length === 1) out.push(`atakuje ${ACCUSATIVE[targets[0].type]} na ${targets[0].square}`);

  if (tradesQueens(move.fenBefore, line[0] === best ? line : [])) out.push('prowadzi do wymiany hetmanów');
  else if (m.san.includes('+')) out.push('daje szacha');
  if (m.san.startsWith('O-O')) out.push('zabezpiecza króla');
  const homeRank = color === 'w' ? '1' : '8';
  if ((m.piece === 'n' || m.piece === 'b') && m.from[1] === homeRank && move.moveNumber <= 15) out.push(`rozwija ${ACCUSATIVE[m.piece]}`);
  if (m.piece === 'p' && ['d4', 'e4', 'd5', 'e5'].includes(m.to) && move.moveNumber <= 12) out.push('zajmuje centrum');
  if (m.piece === 'r' && m.from[0] !== m.to[0] && !hasPawnOnFile(chess, m.to[0])) out.push('ustawia wieżę na otwartej linii');
  return out;
}

/** Both queens leave the board within the first moves of the line. */
function tradesQueens(fen: string, line: string[]): boolean {
  const chess = new Chess(fen);
  const taken = new Set<string>();
  for (const uci of line.slice(0, 5)) {
    try {
      const m = chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
      if (m.captured === 'q') taken.add(m.color);
    } catch {
      break;
    }
  }
  return taken.size === 2;
}

const defends = (chess: Chess, from: Square, target: Square, color: Color) => chess.attackers(target, color).includes(from);

function hasPawnOnFile(chess: Chess, file: string): boolean {
  return chess.board().flat().some((p) => p?.type === 'p' && p.square[0] === file);
}

/** Enemy pieces the moved piece really threatens (worth more than it, or undefended), most valuable first. Pawns are skipped. */
function attackedPieces(chess: Chess, from: Square, color: Color): { type: string; square: Square }[] {
  const own = PIECE_VALUES[chess.get(from)!.type];
  const enemy: Color = color === 'w' ? 'b' : 'w';
  return chess
    .board()
    .flat()
    .filter((p) => p !== null)
    .filter((p) => p.color === enemy && p.type !== 'k' && p.type !== 'p' && chess.attackers(p.square, color).includes(from))
    .filter((p) => PIECE_VALUES[p.type] > own || chess.attackers(p.square, enemy).length === 0)
    .sort((a, b) => PIECE_VALUES[b.type] - PIECE_VALUES[a.type]);
}
/**
 * Material change (pawns, `color`'s point of view) along a line, measured at the last quiet point
 * so that a line cut in the middle of an exchange isn't reported as a win or a loss.
 */
export function settledGain(fen: string, pv: string[], color: Color, maxPlies = 8): number | null {
  const chess = new Chess(fen);
  let balance = 0;
  let settled: number | null = null;
  for (const [i, uci] of pv.slice(0, maxPlies + 1).entries()) {
    let m;
    try {
      m = chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
    } catch {
      break;
    }
    const quiet = !m.captured && !m.promotion;
    if (quiet && i > 0) settled = balance; // nothing was taken here, so the exchange before it is over
    const sign = m.color === color ? 1 : -1;
    if (m.captured) balance += sign * PIECE_VALUES[m.captured as keyof typeof PIECE_VALUES];
    if (m.promotion) balance += sign * (PIECE_VALUES[m.promotion as keyof typeof PIECE_VALUES] - PIECE_VALUES.p);
  }
  return settled;
}

/** Moves to mate if `color` is the one mating. */
export function mateFor(score: Score, color: Color): number | null {
  if (score.type !== 'mate' || score.value === 0) return null;
  return score.value > 0 === (color === 'w') ? Math.abs(score.value) : null;
}

export const movesText = (n: number) => `${n} ${n === 1 ? 'ruchu' : 'ruchach'}`;
export const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
