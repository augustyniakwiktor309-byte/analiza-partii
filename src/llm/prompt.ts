import { Chess } from 'chess.js';
import type { Color, GameMove, Opening } from '../chess/types';
import type { PositionEval } from '../engine/types';
import type { MoveReview } from '../analysis/review';
import { CLASS_META } from '../analysis/labels';
import { formatScore } from '../analysis/winPercent';
import { lineToText, uciToSan } from '../chess/san';

/** Everything the model needs to explain one move. Built only from engine output, never guessed. */
export interface ExplainInput {
  fenBefore: string;
  moveLabel: string; // "17…Qxe4"
  uci: string;
  color: Color;
  classification: string; // Polish label
  winBefore: number;
  winAfter: number;
  evalBefore: string; // "+0.35", "M3" (White's point of view)
  evalAfter: string;
  bestSan: string | null; // null if the played move was the best one
  bestLine: string | null; // engine line from the position before the move
  replyLine: string | null; // engine line after the played move
  sacrifice: number;
  opening: string | null;
  playerName: string | null;
}

const PV_PLIES = 8;

export function buildExplainInput(
  move: GameMove,
  review: MoveReview,
  before: PositionEval,
  after: PositionEval,
  opening: Opening | null,
  playerName?: string,
): ExplainInput {
  const best = before.lines[0];
  const playedIsBest = !review.bestMove || review.bestMove === move.uci;
  const reply = after.lines[0];
  return {
    fenBefore: move.fenBefore,
    moveLabel: `${move.moveNumber}${move.color === 'w' ? '.' : '…'}${move.san}`,
    uci: move.uci,
    color: move.color,
    classification: CLASS_META[review.classification].label,
    winBefore: review.winBefore,
    winAfter: review.winAfter,
    evalBefore: formatScore(before.score),
    evalAfter: formatScore(after.score),
    bestSan: playedIsBest ? null : uciToSan(move.fenBefore, review.bestMove),
    bestLine: best?.pv.length ? lineToText(move.fenBefore, best.pv.slice(0, PV_PLIES)) : null,
    replyLine: reply?.pv.length ? lineToText(move.fenAfter, reply.pv.slice(0, PV_PLIES)) : null,
    sacrifice: review.sacrifice,
    opening: opening ? `${opening.eco} ${opening.name}` : null,
    playerName: playerName ?? null,
  };
}

export const SYSTEM_PROMPT = `Jesteś trenerem szachowym, który komentuje ruchy z przeanalizowanej partii dla gracza amatora.
Dostajesz pozycję, wykonany ruch i wyniki silnika Stockfish. Ocena silnika jest rozstrzygająca: nie podważaj jej i nie wymyślaj własnych wariantów, opieraj się tylko na podanych liniach.
Wyjaśnij po polsku, prostym językiem, dlaczego ruch dostał taką ocenę: jaki był jego pomysł, co przeoczył albo co osiągnął, i (jeśli był lepszy ruch) na czym polegała jego idea.
Odpowiedz w 2–4 zdaniach zwykłym tekstem, bez nagłówków i list. Ruchy zapisuj w notacji algebraicznej (SAN), tak jak w danych.`;

/** User message: the position as a diagram + FEN, the move and the engine facts. */
export function buildUserPrompt(i: ExplainInput): string {
  const board = new Chess(i.fenBefore).ascii();
  const side = i.color === 'w' ? 'białe' : 'czarne';
  const lines = [
    `Pozycja przed ruchem (ruch mają ${side}):`,
    board,
    `FEN: ${i.fenBefore}`,
    i.opening ? `Otwarcie: ${i.opening}` : null,
    '',
    `Wykonany ruch: ${i.moveLabel}${i.playerName ? ` (${i.playerName})` : ''}`,
    `Klasyfikacja: ${i.classification}`,
    `Szanse na wygraną ${i.color === 'w' ? 'białych' : 'czarnych'}: ${i.winBefore.toFixed(0)}% przed ruchem → ${i.winAfter.toFixed(0)}% po ruchu`,
    `Ocena silnika (z perspektywy białych): ${i.evalBefore} → ${i.evalAfter}`,
    i.sacrifice > 0 ? `Ruch poświęca materiał: ok. ${i.sacrifice} pkt.` : null,
    i.bestSan ? `Najlepszy ruch według silnika: ${i.bestSan}` : 'To był najlepszy ruch według silnika.',
    i.bestLine ? `Najlepsza linia silnika z pozycji przed ruchem: ${i.bestLine}` : null,
    i.replyLine ? `Najlepsza kontynuacja po wykonanym ruchu: ${i.replyLine}` : null,
  ];
  return lines.filter((l) => l !== null).join('\n');
}
