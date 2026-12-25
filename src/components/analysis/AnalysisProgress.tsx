import { useAnalysis } from '../../state/analysis';
import { useGameStore } from '../../state/store';
import { useSettings } from '../../state/settings';

/** Whole-game analysis: start / progress bar / cancel. */
export function AnalysisProgress() {
  const { status, done, total, depth: runDepth, error, start, cancel } = useAnalysis();
  const fens = useGameStore((s) => s.game.fens);
  const hasMoves = useGameStore((s) => s.game.moves.length > 0);
  const depth = useSettings((s) => s.depth);
  if (!hasMoves) return null;

  const pct = total ? Math.round((done / total) * 100) : 0;
  const btn = 'rounded-md px-2.5 py-1 text-xs font-medium';

  return (
    <div className="border-b border-line px-3 py-2.5">
      {status === 'running' ? (
        <>
          <div className="mb-1.5 flex items-center justify-between text-xs">
            <span>
              Analiza partii… <span className="tabular-nums text-muted">{done}/{total} pozycji</span>
            </span>
            <button onClick={cancel} className={`${btn} bg-panel-2 hover:bg-line`}>
              Przerwij
            </button>
          </div>
          <div
            className="h-1.5 overflow-hidden rounded-full bg-panel-2"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={pct}
            aria-label="Postęp analizy"
          >
            <div className="h-full rounded-full bg-accent transition-[width] duration-300" style={{ width: `${pct}%` }} />
          </div>
        </>
      ) : (
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="text-muted">
            {status === 'done' && `Analiza zakończona · głębokość ${runDepth}`}
            {status === 'cancelled' && `Przerwano (${done}/${total})`}
            {status === 'idle' && 'Partia nie jest jeszcze przeanalizowana'}
            {status === 'error' && <span className="text-red-300">Błąd: {error}</span>}
          </span>
          {(status !== 'done' || runDepth !== depth) && (
            <button onClick={() => void start(fens, depth)} className={`${btn} shrink-0 btn-primary`}>
              {status === 'cancelled' ? 'Wznów' : status === 'done' ? `Przelicz (gł. ${depth})` : 'Analizuj partię'}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
