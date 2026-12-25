import { useMemo } from 'react';
import { reviewGame, type GameReview } from '../analysis/review';
import { isBookPosition } from '../chess/openings';
import { useAnalysis } from '../state/analysis';
import { useGameStore } from '../state/store';

/**
 * Move-by-move review of the loaded game, recomputed as engine results arrive.
 * Call it once (in App) and pass the result down.
 */
export function useReview(): GameReview {
  const game = useGameStore((s) => s.game);
  // `opening` is set once the opening book has loaded, so book detection becomes available.
  const opening = useGameStore((s) => s.opening);
  const evals = useAnalysis((s) => s.evals);
  return useMemo(
    () => {
      void opening;
      return reviewGame(game, evals.length === game.fens.length ? evals : [], isBookPosition);
    },
    [game, evals, opening],
  );
}
