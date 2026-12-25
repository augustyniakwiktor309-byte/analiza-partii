import { useLayoutEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import type { GameReview } from '../../analysis/review';
import { CLASS_META } from '../../analysis/labels';
import { formatScore, winPercent } from '../../analysis/winPercent';
import type { Classification } from '../../analysis/classify';
import { useAnalysis } from '../../state/analysis';
import { useGameStore } from '../../state/store';

const HEIGHT = 100;
const PAD_Y = 6;
/** Classes marked on the curve. */
const MARKED: Classification[] = ['brilliant', 'great', 'inaccuracy', 'mistake', 'blunder'];
const SURFACE = '#262421'; // --color-panel, used for marker rings

/**
 * White's win% over the whole game (Lichess-style area chart).
 * Light area = White's share, dark = Black's. Click or drag to jump to a move.
 */
export function EvalGraph({ review }: { review: GameReview }) {
  const evals = useAnalysis((s) => s.evals);
  const game = useGameStore((s) => s.game);
  const cursor = useGameStore((s) => s.cursor);
  const inVariation = useGameStore((s) => s.variation !== null);
  const goTo = useGameStore((s) => s.goTo);

  const boxRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [hover, setHover] = useState<number | null>(null);
  const dragging = useRef(false);

  const n = game.fens.length - 1; // number of moves

  useLayoutEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setWidth(Math.floor(e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, [n > 0]);
  const x = (i: number) => (n === 0 ? 0 : (i / n) * width);
  const y = (win: number) => PAD_Y + ((100 - win) / 100) * (HEIGHT - 2 * PAD_Y);

  const wins = useMemo(() => evals.map((e) => (e ? winPercent(e.score) : null)), [evals]);

  const { area, line } = useMemo(() => {
    if (!width) return { area: '', line: '' };
    let area = '';
    let line = '';
    let segStart = -1;
    const close = (end: number) => {
      if (segStart < 0) return;
      area += `L${x(end)},${HEIGHT}L${x(segStart)},${HEIGHT}Z`;
      segStart = -1;
    };
    wins.forEach((w, i) => {
      if (w == null) return close(i - 1);
      const cmd = segStart < 0 ? 'M' : 'L';
      if (segStart < 0) segStart = i;
      area += `${cmd}${x(i)},${y(w)}`;
      line += `${cmd}${x(i)},${y(w)}`;
    });
    close(wins.length - 1);
    return { area, line };
  }, [wins, width, n]); // x/y depend only on width and n

  if (n === 0) return null;

  const indexAt = (e: PointerEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const rel = Math.min(Math.max(e.clientX - rect.left, 0), rect.width);
    return Math.round((rel / rect.width) * n);
  };

  const shown = hover ?? (inVariation ? null : cursor);
  const tip = hover != null ? tooltip(hover) : null;

  function tooltip(i: number) {
    const m = game.moves[i - 1];
    const e = evals[i];
    const cls = review.moves[i - 1]?.classification;
    return {
      title: m ? `${m.moveNumber}${m.color === 'w' ? '.' : '…'} ${m.san}` : 'Pozycja początkowa',
      score: e ? formatScore(e.score) : '…',
      win: e ? Math.round(winPercent(e.score)) : null,
      cls,
    };
  }

  const summary = (() => {
    const last = wins.at(-1);
    return last == null ? 'Wykres oceny partii (analiza w toku)' : `Wykres oceny partii, szansa białych na końcu ${Math.round(last)}%`;
  })();

  return (
    <div className="border-b border-line px-3 py-2.5">
      <div ref={boxRef} className="relative">
        {width > 0 && (
          <svg
            width={width}
            height={HEIGHT}
            role="img"
            aria-label={summary}
            className="block cursor-crosshair touch-none select-none rounded-md"
            onPointerDown={(e) => {
              dragging.current = true;
              e.currentTarget.setPointerCapture(e.pointerId);
              goTo(indexAt(e));
            }}
            onPointerMove={(e) => {
              const i = indexAt(e);
              setHover(i);
              if (dragging.current) goTo(i);
            }}
            onPointerUp={() => (dragging.current = false)}
            onPointerLeave={() => setHover(null)}
          >
            <rect width={width} height={HEIGHT} fill="#403c38" />
            <path d={area} fill="#f3f1ed" />
            <path d={line} fill="none" stroke="#c4beb5" strokeWidth={2} strokeLinejoin="round" />
            <line x1={0} x2={width} y1={y(50)} y2={y(50)} stroke="#8b857c" strokeWidth={1} strokeDasharray="3 4" opacity={0.7} />

            {shown != null && (
              <line x1={x(shown)} x2={x(shown)} y1={0} y2={HEIGHT} stroke="var(--color-accent)" strokeWidth={hover != null ? 1 : 2} />
            )}

            {review.moves.map((r, k) => {
              if (!r || !MARKED.includes(r.classification)) return null;
              const w = wins[k + 1];
              if (w == null) return null;
              return (
                <circle
                  key={k}
                  cx={x(k + 1)}
                  cy={y(w)}
                  r={4.5}
                  fill={CLASS_META[r.classification].color}
                  stroke={SURFACE}
                  strokeWidth={2}
                />
              );
            })}
          </svg>
        )}

        {tip && hover != null && (
          <div
            className="pointer-events-none absolute top-1 z-10 whitespace-nowrap rounded-md border border-line bg-panel px-2 py-1 text-xs shadow-lg"
            style={{
              left: Math.min(Math.max(x(hover) - 70, 0), Math.max(width - 140, 0)),
            }}
          >
            <div className="flex items-center gap-1.5">
              <span className="font-mono text-fg">{tip.title}</span>
              {tip.cls && (
                <span className="font-semibold" style={{ color: CLASS_META[tip.cls].color }}>
                  {CLASS_META[tip.cls].symbol}
                </span>
              )}
            </div>
            <div className="text-muted">
              <span className="font-mono text-fg">{tip.score}</span>
              {tip.win != null && <> · białe {tip.win}%</>}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
