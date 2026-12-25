import { useEffect, useRef, useState } from 'react';
import type { GameMove } from '../../chess/types';
import type { MoveReview } from '../../analysis/review';
import { useAnalysis } from '../../state/analysis';
import { useGameStore } from '../../state/store';
import { useLlmSettings } from '../../state/llmSettings';
import { buildExplainInput } from '../../llm/prompt';
import { explanationKey, getExplanation, getExplanationSync, putExplanation } from '../../llm/cache';
import { openSettings } from '../settings/SettingsPanel';

type State =
  | { kind: 'idle' }
  | { kind: 'loading'; text: string }
  | { kind: 'done'; text: string; cached: boolean }
  | { kind: 'error'; message: string };

/** "Wyjaśnij ruch": a short description of the move in words, written by Claude from the engine data. */
export function ExplainMove({ move, review, index }: { move: GameMove; review: MoveReview; index: number }) {
  const before = useAnalysis((s) => s.evals[index]);
  const after = useAnalysis((s) => s.evals[index + 1]);
  const opening = useGameStore((s) => s.opening);
  const player = useGameStore((s) => (move.color === 'w' ? s.game.headers.White : s.game.headers.Black));
  const { apiKey, model } = useLlmSettings();
  const key = explanationKey(model, move.fenBefore, move.uci);

  const [state, setState] = useState<State>(() => {
    const hit = getExplanationSync(key);
    return hit ? { kind: 'done', text: hit, cached: true } : { kind: 'idle' };
  });
  const abortRef = useRef<AbortController | null>(null);

  // New move or model: stop the request in flight and show a saved description if there is one.
  useEffect(() => {
    let alive = true;
    const hit = getExplanationSync(key);
    setState(hit ? { kind: 'done', text: hit, cached: true } : { kind: 'idle' });
    if (!hit) void getExplanation(key).then((t) => alive && t && setState({ kind: 'done', text: t, cached: true }));
    return () => {
      alive = false;
      abortRef.current?.abort();
      abortRef.current = null;
    };
  }, [key]);

  const ready = !!before && !!after;

  const run = async () => {
    if (!apiKey) return openSettings();
    if (!before || !after) return;
    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setState({ kind: 'loading', text: '' });
    try {
      const input = buildExplainInput(move, review, before, after, opening, player);
      const { explainMove } = await import('../../llm/client'); // SDK loaded on first use
      const text = await explainMove(input, {
        apiKey,
        model,
        signal: ctrl.signal,
        onText: (d) => setState((s) => (s.kind === 'loading' ? { kind: 'loading', text: s.text + d } : s)),
      });
      await putExplanation(key, text);
      if (!ctrl.signal.aborted) setState({ kind: 'done', text, cached: false });
    } catch (e) {
      if (ctrl.signal.aborted || (e instanceof DOMException && e.name === 'AbortError')) {
        setState({ kind: 'idle' });
        return;
      }
      setState({ kind: 'error', message: e instanceof Error ? e.message : String(e) });
    }
  };

  const stop = () => {
    abortRef.current?.abort();
    setState({ kind: 'idle' });
  };

  if (state.kind === 'idle') {
    return (
      <div>
        <button
          onClick={() => void run()}
          disabled={!ready}
          className="inline-flex items-center gap-1.5 rounded-md bg-panel-2 px-2 py-1 text-xs text-fg hover:bg-line disabled:cursor-not-allowed disabled:opacity-50"
          title={!ready ? 'Najpierw poczekaj na analizę silnika' : apiKey ? 'Dłuższy opis ruchu (Claude)' : 'Dłuższy opis ruchu (Claude); wymaga klucza API w ustawieniach'}
        >
          <Sparkle />
          Wyjaśnij ruch
        </button>
      </div>
    );
  }

  if (state.kind === 'error') {
    return (
      <div role="alert" className="w-full rounded-md border border-[#e06c5f]/40 bg-[#e06c5f]/10 px-2.5 py-1.5 text-xs">
        <p>{state.message}</p>
        <div className="mt-1 flex gap-3">
          <button onClick={() => void run()} className="underline hover:text-fg">
            Spróbuj ponownie
          </button>
          <button onClick={openSettings} className="text-muted underline hover:text-fg">
            Ustawienia
          </button>
        </div>
      </div>
    );
  }

  const loading = state.kind === 'loading';
  return (
    <div className="w-full rounded-md bg-panel-2/70 px-2.5 py-2 text-xs leading-relaxed" aria-live="polite" aria-busy={loading}>
      <div className="mb-1 flex items-center gap-1.5 text-[11px] text-muted">
        <Sparkle />
        <span>Opis od Claude</span>
        {loading ? (
          <button onClick={stop} className="ml-auto underline hover:text-fg">
            Zatrzymaj
          </button>
        ) : (
          <button onClick={() => void run()} className="ml-auto underline hover:text-fg" title="Wygeneruj opis jeszcze raz">
            Odśwież
          </button>
        )}
      </div>
      <p className="whitespace-pre-line text-fg">
        {state.text}
        {loading && <span className="ml-0.5 inline-block h-3 w-1.5 animate-pulse bg-muted align-middle" aria-hidden />}
      </p>
      {!loading && <p className="mt-1 text-[11px] text-muted">Opis modelu językowego na podstawie analizy silnika; może zawierać błędy.</p>}
    </div>
  );
}

function Sparkle() {
  return (
    <svg viewBox="0 0 16 16" className="size-3.5 text-accent" fill="currentColor" aria-hidden>
      <path d="M8 1l1.6 4.4L14 7l-4.4 1.6L8 13l-1.6-4.4L2 7l4.4-1.6z" />
    </svg>
  );
}
