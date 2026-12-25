import { create } from 'zustand';
import { reviewGame } from '../analysis/review';
import { detectOpening, isBookPosition } from '../chess/openings';
import { parseInput } from '../chess/parse';
import { engine } from '../engine/EngineService';
import type { PositionEval } from '../engine/types';
import type { OnlineGame } from '../import/types';
import { extractTraining, gameId } from '../training/extract';
import { BATCH_MULTIPV, useSettings } from './settings';
import { useTraining } from './training';

/** How many recent games one click adds. */
export const BULK_GAMES = 10;

interface BulkState {
  running: boolean;
  /** Game being analysed (1-based) and how far into it we are (0..1). */
  current: number;
  progress: number;
  total: number;
  error: string | null;
  run: (games: OnlineGame[], username: string) => Promise<void>;
  cancel: () => void;
}

let controller: AbortController | null = null;

/** Analyses several games in the background and adds the user's mistakes to the training. */
export const useBulk = create<BulkState>((set, get) => ({
  running: false,
  current: 0,
  progress: 0,
  total: 0,
  error: null,

  run: async (games, username) => {
    if (get().running) return;
    controller = new AbortController();
    const { signal } = controller;
    set({ running: true, current: 0, progress: 0, total: games.length, error: null });
    useTraining.getState().addNick(username);
    const { depth } = useSettings.getState();
    let failed = 0;
    for (const [n, online] of games.entries()) {
      if (signal.aborted) break;
      set({ current: n + 1, progress: 0 });
      try {
        const game = parseInput(online.pgn);
        const id = gameId(game);
        const saved = useTraining.getState();
        if (saved.games[id] || saved.sides[id] === 'none' || game.moves.length === 0) continue;
        const opening = await detectOpening(game.fens);
        const evals: PositionEval[] = [];
        for (const fen of game.fens) {
          evals.push(await engine.analyze(fen, { depth, multiPv: BATCH_MULTIPV, priority: 'batch', signal }));
          set({ progress: evals.length / game.fens.length });
        }
        const side = online.black.toLowerCase() === username.toLowerCase() ? 'b' : 'w';
        const result = extractTraining(game, reviewGame(game, evals, isBookPosition), evals, side, opening);
        if (result) useTraining.getState().record(result.record, result.cards);
      } catch {
        if (!signal.aborted) failed++; // one bad game must not stop the rest
      }
    }
    set({ running: false, error: failed ? `Partie, których nie udało się przeanalizować: ${failed}.` : null });
  },

  /** Games finished so far stay saved. */
  cancel: () => controller?.abort(),
}));
