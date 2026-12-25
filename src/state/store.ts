import { create } from 'zustand';
import { Chess } from 'chess.js';
import type { Opening, ParsedGame } from '../chess/types';
import { detectOpening } from '../chess/openings';
import { parseInput } from '../chess/parse';

export interface VariationMove {
  san: string;
  uci: string;
  from: string;
  to: string;
  fenBefore: string;
  fenAfter: string;
}

/** A user-played line branching off the main game after `baseIndex` plies. */
export interface Variation {
  baseIndex: number;
  moves: VariationMove[];
  /** 0 = base position, k = after moves[k-1]. */
  cursor: number;
  /** Main-line position to return to on exit, if other than baseIndex. */
  returnTo?: number;
}

interface GameState {
  game: ParsedGame;
  opening: Opening | null;
  /** Position index in the main line: 0..moves.length. */
  cursor: number;
  variation: Variation | null;
  orientation: 'white' | 'black';

  loadGame: (game: ParsedGame, opts?: { orientation?: 'white' | 'black' }) => void;
  goTo: (index: number) => void;
  step: (delta: number) => void;
  goFirst: () => void;
  goLast: () => void;
  flip: () => void;
  /** Play a move from the current position. Returns false if illegal. */
  playMove: (from: string, to: string, promotion?: string) => boolean;
  /** Put an engine line on the board as a variation, at its first move. */
  showLine: (baseIndex: number, line: string[]) => void;
  goToVariation: (cursor: number) => void;
  exitVariation: () => void;
}

const EMPTY_GAME = parseInput('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1');

export const useGameStore = create<GameState>((set, get) => ({
  game: EMPTY_GAME,
  opening: null,
  cursor: 0,
  variation: null,
  orientation: 'white',

  loadGame: (game, opts) => {
    set({ game, opening: null, cursor: 0, variation: null, orientation: opts?.orientation ?? 'white' });
    void detectOpening(game.fens).then((opening) => {
      if (get().game === game) set({ opening });
    });
  },

  goTo: (index) => {
    const max = get().game.moves.length;
    set({ cursor: clamp(index, 0, max), variation: null });
  },

  step: (delta) => {
    const { variation, cursor, game } = get();
    if (variation) {
      const next = variation.cursor + delta;
      if (next < 0) set({ variation: null, cursor: clamp(variation.baseIndex - 1, 0, game.moves.length) });
      else set({ variation: { ...variation, cursor: Math.min(next, variation.moves.length) } });
      return;
    }
    set({ cursor: clamp(cursor + delta, 0, game.moves.length) });
  },

  goFirst: () => {
    const { variation } = get();
    if (variation && variation.cursor > 0) set({ variation: { ...variation, cursor: 0 } });
    else set({ cursor: 0, variation: null });
  },

  goLast: () => {
    const { variation, game } = get();
    if (variation && variation.cursor < variation.moves.length)
      set({ variation: { ...variation, cursor: variation.moves.length } });
    else set({ cursor: game.moves.length, variation: null });
  },

  flip: () => set((s) => ({ orientation: s.orientation === 'white' ? 'black' : 'white' })),

  playMove: (from, to, promotion = 'q') => {
    const state = get();
    const fen = currentFen(state);
    const chess = new Chess(fen);
    let move;
    try {
      move = chess.move({ from, to, promotion });
    } catch {
      return false;
    }

    // Playing the game's own next move just advances along the main line.
    const nextMain = state.game.moves[state.cursor];
    if (!state.variation && nextMain && nextMain.uci === move.lan) {
      set({ cursor: state.cursor + 1 });
      return true;
    }

    const vm: VariationMove = {
      san: move.san,
      uci: move.lan,
      from: move.from,
      to: move.to,
      fenBefore: move.before,
      fenAfter: move.after,
    };

    if (state.variation) {
      const v = state.variation;
      const existing = v.moves[v.cursor];
      if (existing && existing.uci === vm.uci) {
        set({ variation: { ...v, cursor: v.cursor + 1 } });
      } else {
        const moves = [...v.moves.slice(0, v.cursor), vm];
        set({ variation: { ...v, moves, cursor: moves.length } });
      }
    } else {
      set({ variation: { baseIndex: state.cursor, moves: [vm], cursor: 1 } });
    }
    return true;
  },

  showLine: (baseIndex, line) => {
    const { game, cursor, variation } = get();
    const chess = new Chess(game.fens[baseIndex]);
    const moves: VariationMove[] = [];
    for (const uci of line) {
      try {
        const m = chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
        moves.push({ san: m.san, uci: m.lan, from: m.from, to: m.to, fenBefore: m.before, fenAfter: m.after });
      } catch {
        break;
      }
    }
    if (moves.length) set({ cursor: baseIndex, variation: { baseIndex, moves, cursor: 1, returnTo: variation?.returnTo ?? cursor } });
  },

  goToVariation: (cursor) => {
    const v = get().variation;
    if (v) set({ variation: { ...v, cursor: clamp(cursor, 0, v.moves.length) } });
  },

  exitVariation: () => {
    const v = get().variation;
    if (v) set({ variation: null, cursor: v.returnTo ?? v.baseIndex });
  },
}));

function clamp(n: number, lo: number, hi: number) {
  return Math.max(lo, Math.min(hi, n));
}

/** FEN of the position currently shown on the board. */
export function currentFen(s: Pick<GameState, 'game' | 'cursor' | 'variation'>): string {
  if (s.variation) {
    const v = s.variation;
    return v.cursor === 0 ? s.game.fens[v.baseIndex] : v.moves[v.cursor - 1].fenAfter;
  }
  return s.game.fens[s.cursor];
}

/** The move that led to the shown position (for last-move highlighting). */
export function lastMove(s: Pick<GameState, 'game' | 'cursor' | 'variation'>): { from: string; to: string } | null {
  if (s.variation && s.variation.cursor > 0) return s.variation.moves[s.variation.cursor - 1];
  const idx = s.variation ? s.variation.baseIndex : s.cursor;
  return idx > 0 ? s.game.moves[idx - 1] : null;
}
