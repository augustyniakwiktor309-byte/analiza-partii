import { useMemo } from 'react';
import { uciToSan } from '../../chess/san';
import type { GameReview } from '../../analysis/review';
import { CLASS_META, CLASS_ORDER } from '../../analysis/labels';
import { findKeyMoments, type KeyMoment } from '../../analysis/keyMoments';
import { ClassBadge } from '../moves/ClassBadge';
import { useGameStore } from '../../state/store';
import { useAnalysis } from '../../state/analysis';
import type { GameMove } from '../../chess/types';

/** Counts of each move class for both players + key moments of the game. */
export function Summary({ review }: { review: GameReview }) {
  const headers = useGameStore((s) => s.game.headers);
  const moves = useGameStore((s) => s.game.moves);
  const status = useAnalysis((s) => s.status);
  const keyMoments = useMemo(() => findKeyMoments(review.moves), [review.moves]);

  if (moves.length === 0) return <p className="p-4 text-sm text-muted">Wczytaj partię, żeby zobaczyć podsumowanie.</p>;

  const white = headers.White ?? 'Białe';
  const black = headers.Black ?? 'Czarne';
  const fmt = (v: number | null) => (v == null ? '–' : v.toFixed(1));

  return (
    <div className="scroll-thin h-full space-y-4 overflow-y-auto p-3 text-sm">
      {!review.complete && (
        <p className="rounded-md bg-panel-2 px-3 py-2 text-xs text-muted">
          {status === 'running' ? 'Analiza w toku: liczby uzupełniają się na bieżąco.' : 'Partia nie jest w pełni przeanalizowana.'}
        </p>
      )}

      <table className="w-full border-collapse">
        <caption className="sr-only">Podsumowanie ruchów obu graczy</caption>
        <thead>
          <tr className="text-xs text-muted">
            <th className="py-1 text-left font-normal" scope="col">
              <span className="sr-only">Klasa ruchu</span>
            </th>
            <th className="w-28 py-1 pl-2 text-right font-medium text-fg" scope="col" title={white}>
              <span className="flex items-center justify-end gap-1">
                <span className="inline-block size-2 shrink-0 rounded-full bg-white" aria-hidden />
                <span className="max-w-[6.5rem] truncate">{white}</span>
              </span>
            </th>
            <th className="w-28 py-1 pl-2 text-right font-medium text-fg" scope="col" title={black}>
              <span className="flex items-center justify-end gap-1">
                <span className="inline-block size-2 shrink-0 rounded-full border border-muted bg-black" aria-hidden />
                <span className="max-w-[6.5rem] truncate">{black}</span>
              </span>
            </th>
          </tr>
        </thead>
        <tbody>
          <tr className="border-y border-line">
            <th scope="row" className="py-2 text-left font-medium">
              Celność
            </th>
            <td className="py-2 text-right font-mono text-base font-semibold tabular-nums">{fmt(review.accuracy.w)}</td>
            <td className="py-2 text-right font-mono text-base font-semibold tabular-nums">{fmt(review.accuracy.b)}</td>
          </tr>
          {CLASS_ORDER.map((cls) => {
            const w = review.counts.w[cls];
            const b = review.counts.b[cls];
            const dim = (v: number) => (v === 0 ? 'text-muted/50' : '');
            return (
              <tr key={cls} className="hover:bg-panel-2/50">
                <th scope="row" className="py-1 text-left font-normal">
                  <span className="flex items-center gap-2">
                    <ClassBadge cls={cls} />
                    {CLASS_META[cls].label}
                  </span>
                </th>
                <td className={`py-1 text-right font-mono tabular-nums ${dim(w)}`}>{w}</td>
                <td className={`py-1 text-right font-mono tabular-nums ${dim(b)}`}>{b}</td>
              </tr>
            );
          })}
        </tbody>
      </table>

      <section>
        <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">Kluczowe momenty</h3>
        {keyMoments.length === 0 ? (
          <p className="text-xs text-muted">{review.complete ? 'Spokojna partia, bez wyraźnych zwrotów akcji.' : 'Pojawią się po analizie.'}</p>
        ) : (
          <ol className="space-y-1.5">
            {keyMoments.map((k) => (
              <KeyMomentItem key={k.index} moment={k} move={moves[k.index]} />
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}

function KeyMomentItem({ moment, move }: { moment: KeyMoment; move: GameMove }) {
  const goTo = useGameStore((s) => s.goTo);
  const cursor = useGameStore((s) => s.cursor);
  const r = moment.review;
  const meta = CLASS_META[r.classification];
  const who = move.color === 'w' ? 'białych' : 'czarnych';
  const bestSan = useMemo(() => uciToSan(move.fenBefore, r.bestMove), [move.fenBefore, r.bestMove]);
  const good = ['brilliant', 'great', 'best', 'excellent', 'good'].includes(r.classification);
  const active = cursor === moment.index + 1;

  return (
    <li>
      <button
        onClick={() => goTo(moment.index + 1)}
        className={
          'w-full rounded-lg border px-3 py-2 text-left transition-colors ' +
          (active ? 'border-accent/60 bg-panel-2' : 'border-line hover:bg-panel-2/60')
        }
      >
        <div className="flex items-center gap-2">
          <ClassBadge cls={r.classification} size="md" />
          <span className="font-mono">
            {move.moveNumber}
            {move.color === 'w' ? '.' : '…'} {move.san}
          </span>
          <span className="text-xs font-semibold" style={{ color: meta.color }}>
            {meta.label}
          </span>
        </div>
        <p className="mt-1 text-xs text-muted">
          Szanse {who}: <span className="tabular-nums text-fg">{r.winBefore.toFixed(0)}% → {r.winAfter.toFixed(0)}%</span>
          {!good && bestSan && (
            <>
              {' '}· lepsze było <span className="font-mono text-[#7fd17a]">{bestSan}</span>
            </>
          )}
          {r.classification === 'brilliant' && <> · poświęcenie {r.sacrifice} pkt</>}
        </p>
      </button>
    </li>
  );
}
