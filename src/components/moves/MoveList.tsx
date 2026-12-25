import { useEffect, useRef } from 'react';
import { useGameStore } from '../../state/store';
import type { GameMove } from '../../chess/types';
import type { GameReview } from '../../analysis/review';
import { CLASS_META } from '../../analysis/labels';
import { ClassBadge } from './ClassBadge';

interface Row {
  number: number;
  white?: GameMove;
  black?: GameMove;
}

function toRows(moves: GameMove[]): Row[] {
  const rows: Row[] = [];
  for (const m of moves) {
    let row = rows.at(-1);
    if (!row || row.number !== m.moveNumber || m.color === 'w') {
      row = { number: m.moveNumber };
      rows.push(row);
    }
    if (m.color === 'w') row.white = m;
    else row.black = m;
  }
  return rows;
}

export function MoveList({ review }: { review: GameReview }) {
  const moves = useGameStore((s) => s.game.moves);
  const cursor = useGameStore((s) => s.cursor);
  const variation = useGameStore((s) => s.variation);
  const goTo = useGameStore((s) => s.goTo);
  const containerRef = useRef<HTMLDivElement>(null);

  // Ply that is "active" in the main line (in a variation: the branching point).
  const activePly = variation ? variation.baseIndex : cursor;

  const hasMoves = moves.length > 0;
  useEffect(() => {
    const box = containerRef.current;
    if (!box) return;
    // Scroll only the list container (scrollIntoView would also scroll the page on mobile).
    const reveal = () => {
      const el = box.querySelector<HTMLElement>('[data-active="true"]');
      if (!el) {
        if (activePly === 0) box.scrollTop = 0;
        return;
      }
      const top = el.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop;
      if (top < box.scrollTop) box.scrollTop = top - 8;
      else if (top + el.offsetHeight > box.scrollTop + box.clientHeight) box.scrollTop = top + el.offsetHeight - box.clientHeight + 8;
    };
    reveal();
    // The coach's comment above changes height from move to move, which resizes the list.
    const ro = new ResizeObserver(reveal);
    ro.observe(box);
    return () => ro.disconnect();
  }, [activePly, hasMoves]);

  if (moves.length === 0) {
    return <p className="p-4 text-sm text-muted">Brak ruchów. Wczytaj partię albo zagraj ruch na szachownicy.</p>;
  }

  const cell = (m?: GameMove) => {
    if (!m) return <span className="px-2 py-1 text-muted">…</span>;
    const cls = review.moves[m.ply - 1]?.classification;
    const meta = cls ? CLASS_META[cls] : null;
    return (
      <button
        data-active={m.ply === activePly}
        onClick={() => goTo(m.ply)}
        title={meta?.label}
        className={
          'flex w-full items-center justify-between gap-1 rounded px-2 py-1 text-left font-mono text-[0.9rem] transition-colors ' +
          (m.ply === activePly
            ? variation
              ? 'bg-panel-2 text-fg ring-1 ring-accent/50'
              : 'bg-line text-fg'
            : 'hover:bg-panel-2')
        }
      >
        <span style={meta?.inList && cls !== 'book' && m.ply !== activePly ? { color: meta.color } : undefined}>{m.san}</span>
        {cls && meta?.inList && <ClassBadge cls={cls} />}
      </button>
    );
  };

  return (
    <div ref={containerRef} className="scroll-thin overflow-y-auto">
      <ol className="grid grid-cols-[2.75rem_1fr_1fr] gap-x-1 gap-y-0.5 p-2 text-sm">
        {toRows(moves).map((r) => (
          <li key={`${r.number}-${r.white?.ply ?? r.black?.ply}`} className="contents">
            <span className="py-1 pr-1 text-right font-mono text-muted tabular-nums">{r.number}.</span>
            {cell(r.white)}
            {cell(r.black)}
          </li>
        ))}
      </ol>
    </div>
  );
}
