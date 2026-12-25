import { useEffect } from 'react';
import type { GameReview } from '../analysis/review';
import { useAnalysis } from '../state/analysis';
import { useGameStore } from '../state/store';
import { sideOf, useTraining } from '../state/training';
import { extractTraining } from '../training/extract';

/** Saves the finished analysis of the user's own game: progress record + positions to practise. */
export function useTrainingRecorder(review: GameReview) {
  const game = useGameStore((s) => s.game);
  const opening = useGameStore((s) => s.opening);
  const evals = useAnalysis((s) => s.evals);
  const done = useAnalysis((s) => s.status === 'done');
  const side = useTraining((s) => sideOf(s, game));

  useEffect(() => {
    if (!done || !side || side === 'none' || game.moves.length === 0) return;
    // Right after loading another game the results may still belong to the previous one.
    if (evals.length !== game.fens.length || !evals.every((e, i) => e?.fen === game.fens[i])) return;
    const result = extractTraining(game, review, evals, side, opening);
    if (result) useTraining.getState().record(result.record, result.cards);
  }, [done, side, game, review, evals, opening]);
}
