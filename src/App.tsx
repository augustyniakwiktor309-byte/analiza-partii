import { useEffect, useMemo, useState } from 'react';
import type { Arrow } from 'react-chessboard';
import { Board } from './components/board/Board';
import { EvalBar } from './components/board/EvalBar';
import { NavControls } from './components/board/NavControls';
import { MoveList } from './components/moves/MoveList';
import { VariationLine } from './components/moves/VariationLine';
import { GameInfo } from './components/GameInfo';
import { ImportDialog } from './components/import/ImportDialog';
import { EngineLines } from './components/analysis/EngineLines';
import { AnalysisProgress } from './components/analysis/AnalysisProgress';
import { SettingsButton } from './components/settings/SettingsPanel';
import { CoachCard } from './components/coach/CoachCard';
import { betterMove } from './coach/comment';
import { BETTER_ARROW, playedArrowColor } from './analysis/labels';
import { Piece } from './components/board/pieces';
import { EvalGraph } from './components/analysis/EvalGraph';
import { Summary } from './components/analysis/Summary';
import { useKeyboardNav } from './hooks/useKeyboardNav';
import { useReview } from './hooks/useReview';
import { useTrainingRecorder } from './hooks/useTrainingRecorder';
import { ProgressView } from './components/training/ProgressView';
import { SidePicker } from './components/training/SidePicker';
import { TrainView } from './components/training/TrainView';
import type { GameReview } from './analysis/review';
import type { Theme } from './coach/explain';
import { useBulk } from './state/bulk';
import { useTraining } from './state/training';
import { useLiveEval } from './hooks/useLiveEval';
import { currentFen, useGameStore } from './state/store';
import { useAnalysis } from './state/analysis';
import { useSettings } from './state/settings';

/** Short desktop screens: leave the room to the move list. */
const HIDDEN_WHEN_SHORT = '[@media(min-width:1024px)_and_(max-height:900px)]:hidden';

type View = 'review' | 'train' | 'progress';

export default function App() {
  const [importOpen, setImportOpen] = useState(false);
  const [view, setView] = useState<View>('review');
  const [theme, setTheme] = useState<Theme | null>(null);
  const review = useReview();
  useKeyboardNav(view === 'review' && !importOpen);
  useGameAnalysisLifecycle();
  useTrainingRecorder(review);

  // Loading a game always leads to its analysis.
  const game = useGameStore((s) => s.game);
  useEffect(() => setView('review'), [game]);

  const train = (t: Theme | null) => {
    setTheme(t);
    setView('train');
  };
  const openImport = () => setImportOpen(true);

  return (
    <div className="flex min-h-full flex-col lg:flex-row">
      {/* Top bar on small screens, side bar on desktop (leaves the full height to the board). */}
      <header className="z-20 flex flex-wrap items-center gap-x-3 gap-y-2 bg-panel px-3 py-2 lg:sticky lg:top-0 lg:h-screen lg:w-44 lg:shrink-0 lg:flex-col lg:flex-nowrap lg:items-stretch lg:gap-3 lg:py-4">
        <h1 className="flex items-center gap-1.5 text-lg font-extrabold leading-tight lg:px-1">
          <Piece color="w" type="N" className="hidden size-9 shrink-0 sm:block" />
          <span className="sr-only lg:not-sr-only">Analiza partii</span>
        </h1>
        <MainNav view={view} onChange={(v) => (v === 'train' ? train(null) : setView(v))} />
        <button onClick={openImport} aria-label="Wczytaj partię" className="btn-primary order-last rounded-lg px-3 py-2 text-sm lg:order-none lg:py-3 lg:text-base">
          <span className="sm:hidden">+</span>
          <span className="hidden sm:inline">Wczytaj partię</span>
        </button>
        <div className="ml-auto flex items-center gap-1.5 lg:ml-0 lg:mt-auto lg:flex-col lg:items-start lg:gap-3">
          <BulkStatus />
          <SettingsButton />
        </div>
      </header>

      {view === 'review' && <ReviewView review={review} onTrain={() => train(null)} />}
      {view === 'train' && <TrainView key={theme ?? 'all'} theme={theme} onClearTheme={() => setTheme(null)} onImport={openImport} />}
      {view === 'progress' && <ProgressView onTrain={train} onImport={openImport} />}

      <ImportDialog
        open={importOpen}
        onClose={() => setImportOpen(false)}
        onBulk={() => {
          setImportOpen(false);
          setView('progress');
        }}
      />
    </div>
  );
}

function MainNav({ view, onChange }: { view: View; onChange: (v: View) => void }) {
  const cards = useTraining((s) => s.cards);
  const due = Object.values(cards).filter((c) => c.due <= Date.now()).length;
  const items: [View, string, string][] = [
    ['review', 'Analiza', 'M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zM15.5 15.5 20 20'],
    ['train', 'Trening', 'M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17zM12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 12h.01'],
    ['progress', 'Postępy', 'M4 20h16M6.5 16v-4M12 16V5M17.5 16V9'],
  ];
  return (
    <nav aria-label="Widoki" className="flex gap-1 lg:flex-col">
      {items.map(([id, label, icon]) => (
        <button
          key={id}
          onClick={() => onChange(id)}
          aria-current={view === id ? 'page' : undefined}
          className={'flex items-center gap-2.5 rounded-lg px-2 py-1.5 text-sm font-bold lg:py-2.5 lg:text-base ' + (view === id ? 'bg-panel-2 text-fg' : 'text-muted hover:bg-panel-2/60 hover:text-fg')}
        >
          <svg viewBox="0 0 24 24" className="hidden size-5 shrink-0 sm:block" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d={icon} />
          </svg>
          {label}
          {id === 'train' && due > 0 && (
            <span className="rounded-full bg-accent-strong px-1.5 py-0.5 text-xs leading-none tabular-nums text-white lg:ml-auto" title="Pozycje na dziś">
              {due}
            </span>
          )}
        </button>
      ))}
    </nav>
  );
}

/** Progress of the background analysis of several games. */
function BulkStatus() {
  const { running, current, total, progress, error, cancel } = useBulk();
  if (!running) return error ? <span role="alert" className="text-xs text-[#e3b341]">{error}</span> : null;
  return (
    <span className="flex items-center gap-2 text-xs text-muted lg:flex-col lg:items-start lg:gap-0.5 lg:px-1">
      <span className="tabular-nums">
        Partia {current} z {total}: {Math.round(progress * 100)}%
      </span>
      <button onClick={cancel} className="rounded px-1.5 py-1 hover:bg-panel-2 hover:text-fg">
        Zatrzymaj
      </button>
    </span>
  );
}

function ReviewView({ review, onTrain }: { review: GameReview; onTrain: () => void }) {
  const [tab, setTab] = useState<'analysis' | 'summary'>('analysis');
  const hasMoves = useGameStore((s) => s.game.moves.length > 0);

  const fen = useGameStore(currentFen);
  const orientation = useGameStore((s) => s.orientation);
  const inVariation = useGameStore((s) => s.variation !== null);
  const cursor = useGameStore((s) => s.cursor);
  const batchEval = useAnalysis((s) => (inVariation ? null : s.evals[cursor] ?? null));
  const showArrow = useSettings((s) => s.showBestArrow);
  const live = useLiveEval(fen);
  const lastMoveReview = inVariation || cursor === 0 ? null : review.moves[cursor - 1];
  const game = useGameStore((s) => s.game);
  const badge = lastMoveReview ? { square: game.moves[cursor - 1].to, cls: lastMoveReview.classification } : null;

  // Live analysis wins; otherwise fall back to the whole-game result for this position.
  const shownEval = live.eval ?? (batchEval?.fen === fen ? batchEval : null);

  // When the coach recommends another move: the played move and the better one, side by side.
  // The arrow for the best reply is left out then, so the green arrow always means "this was better".
  const playedMove = lastMoveReview ? game.moves[cursor - 1] : null;
  const better = playedMove && lastMoveReview ? betterMove(playedMove, lastMoveReview) : null;
  const playedColor = lastMoveReview ? playedArrowColor(lastMoveReview.classification) : '';

  const explained = useSettings((s) => s.coachDetails) && !!better && lastMoveReview?.classification !== 'good';

  const arrows = useMemo<Arrow[]>(() => {
    if (playedMove && better) {
      return [
        { startSquare: playedMove.from, endSquare: playedMove.to, color: playedColor },
        { startSquare: better.slice(0, 2), endSquare: better.slice(2, 4), color: BETTER_ARROW },
      ];
    }
    const best = shownEval?.lines[0]?.pv[0];
    if (!showArrow || !best) return [];
    return [{ startSquare: best.slice(0, 2), endSquare: best.slice(2, 4), color: BETTER_ARROW }];
  }, [shownEval, showArrow, playedMove, better, playedColor]);

  return (
      <main className="min-w-0 mx-auto grid w-full max-w-[1320px] flex-1 grid-cols-1 gap-4 p-3 sm:p-4 lg:grid-cols-[minmax(0,1fr)_400px]">
        {/* Board column. Width is capped by viewport height so the whole board fits on screen. */}
        <section className="mx-auto w-full max-w-[min(100%,calc(100vh-150px))] space-y-3 lg:max-w-[min(100%,100vh)]">
          <div className="flex gap-2">
            <div className="w-4 shrink-0 sm:w-6">
              <EvalBar eval={shownEval} orientation={orientation} />
            </div>
            <div className="min-w-0 flex-1">
              <Board arrows={arrows} badge={badge} />
            </div>
          </div>
          <div className="lg:hidden">
            <NavControls />
          </div>
        </section>

        <div className="flex min-h-0 min-w-0 flex-col gap-3 lg:max-h-[calc(100vh-32px)]">
        <CoachCard review={review} />
        <aside className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl bg-panel">
          <div className={explained && tab === 'analysis' ? HIDDEN_WHEN_SHORT : undefined}>
            <GameInfo review={review} />
          </div>
          <SidePicker onTrain={onTrain} />
          <AnalysisProgress />
          {/* On short desktop screens the graph moves to the summary tab, so the move list keeps enough room. */}
          <div className={tab === 'analysis' && hasMoves ? HIDDEN_WHEN_SHORT : undefined}>
            <EvalGraph review={review} />
          </div>
          {hasMoves && (
            <div role="tablist" aria-label="Widok panelu" className="flex gap-1 border-b border-line px-2 pt-1.5">
              {(
                [
                  ['analysis', 'Analiza'],
                  ['summary', 'Podsumowanie'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  role="tab"
                  aria-selected={tab === id}
                  onClick={() => setTab(id)}
                  className={
                    '-mb-px rounded-t-md border-b-2 px-3 py-1.5 text-sm transition-colors ' +
                    (tab === id ? 'border-accent text-fg' : 'border-transparent text-muted hover:text-fg')
                  }
                >
                  {label}
                </button>
              ))}
            </div>
          )}
          {tab === 'summary' && hasMoves ? (
            <div className="min-h-[240px] flex-1 overflow-hidden lg:min-h-0" role="tabpanel">
              <Summary review={review} />
            </div>
          ) : (
            <>
              {/* The coach's longer explanation already shows both lines; on short screens the move list needs the room. */}
              <div className={explained ? HIDDEN_WHEN_SHORT : undefined}>
                <EngineLines fen={fen} live={live} />
              </div>
              <div className="min-h-[180px] flex-1 overflow-hidden lg:min-h-0 [&>div]:h-full" role="tabpanel">
                <MoveList review={review} />
              </div>
              <VariationLine />
            </>
          )}
          <div className="hidden border-t border-line p-2 lg:block">
            <NavControls />
          </div>
        </aside>
        </div>
      </main>
  );
}

/** New game → reset whole-game analysis and (optionally) start it. */
function useGameAnalysisLifecycle() {
  const game = useGameStore((s) => s.game);
  useEffect(() => {
    const { reset, start } = useAnalysis.getState();
    reset(game.fens.length);
    const { autoAnalyze, depth } = useSettings.getState();
    if (autoAnalyze && game.moves.length > 0) void start(game.fens, depth);
  }, [game]);
}
