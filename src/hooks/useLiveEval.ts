import { useEffect, useState } from 'react';
import { AbortError, engine } from '../engine/EngineService';
import { getAnyCachedSync, getCachedSync } from '../engine/cache';
import type { PositionEval } from '../engine/types';
import { useSettings } from '../state/settings';

/** Small delay so holding an arrow key doesn't start (and stop) a search on every position. */
const DEBOUNCE_MS = 90;

export interface LiveEval {
  eval: PositionEval | null;
  /** True while the engine is still deepening this position. */
  thinking: boolean;
  error?: string;
}

/** Continuous MultiPV analysis of the position on screen (interactive priority). */
export function useLiveEval(fen: string): LiveEval {
  const depth = useSettings((s) => s.depth);
  const multiPv = useSettings((s) => s.multiPv);
  const enabled = useSettings((s) => s.liveEngine);
  const [state, setState] = useState<LiveEval>({ eval: null, thinking: false });

  useEffect(() => {
    if (!enabled) {
      setState({ eval: null, thinking: false });
      return;
    }
    const cached = getCachedSync(fen, depth, multiPv);
    if (cached) {
      setState({ eval: cached, thinking: false });
      return;
    }
    // Show whatever we already know (e.g. the batch result with 2 lines) while deepening.
    setState({ eval: getAnyCachedSync(fen), thinking: true });

    const ctrl = new AbortController();
    const timer = setTimeout(() => {
      engine
        .analyze(fen, {
          depth,
          multiPv,
          priority: 'interactive',
          signal: ctrl.signal,
          onInfo: (e) => {
            if (!ctrl.signal.aborted) setState((prev) => ({ eval: pickBetter(prev.eval, e), thinking: true }));
          },
        })
        .then((e) => {
          if (!ctrl.signal.aborted) setState({ eval: e, thinking: false });
        })
        .catch((err) => {
          if (err instanceof AbortError || ctrl.signal.aborted) return;
          setState({ eval: null, thinking: false, error: err instanceof Error ? err.message : String(err) });
        });
    }, DEBOUNCE_MS);

    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [fen, depth, multiPv, enabled]);

  return state.eval && state.eval.fen !== fen ? { ...state, eval: null } : state;
}

/** While streaming, don't replace a deeper cached result with a shallow early-depth one. */
function pickBetter(prev: PositionEval | null, next: PositionEval): PositionEval {
  if (prev && prev.fen === next.fen && prev.depth > next.depth && prev.lines.length >= next.lines.length) return prev;
  return next;
}
