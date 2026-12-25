import { useLayoutEffect, useRef, useState } from 'react';
import type { GameRecord } from '../../training/extract';

const HEIGHT = 170;
const PAD = { top: 12, right: 12, bottom: 8, left: 32 };

/** Accuracy per game, oldest to newest. The table of saved games holds the same numbers. */
export function AccuracyChart({ games }: { games: GameRecord[] }) {
  const boxRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [hover, setHover] = useState<number | null>(null);

  useLayoutEffect(() => {
    const ro = new ResizeObserver(([e]) => setWidth(Math.floor(e.contentRect.width)));
    ro.observe(boxRef.current!);
    return () => ro.disconnect();
  }, []);

  const n = games.length;
  const lo = Math.min(80, Math.floor(Math.min(...games.map((g) => g.accuracy)) / 10) * 10);
  const x = (i: number) => PAD.left + (i / (n - 1)) * (width - PAD.left - PAD.right);
  const y = (v: number) => PAD.top + ((100 - v) / (100 - lo)) * (HEIGHT - PAD.top - PAD.bottom);
  const shown = Math.min(hover ?? n - 1, n - 1);
  const g = games[shown];

  return (
    <div ref={boxRef}>
      {width > 0 && (
        <svg
          width={width}
          height={HEIGHT}
          role="img"
          aria-label={`Celność w kolejnych partiach (${n}), ostatnia: ${games[n - 1].accuracy.toFixed(1)}`}
          className="block touch-pan-y"
          onPointerMove={(e) => {
            const px = e.clientX - e.currentTarget.getBoundingClientRect().left;
            const i = Math.round(((px - PAD.left) / (width - PAD.left - PAD.right)) * (n - 1));
            setHover(Math.min(Math.max(i, 0), n - 1));
          }}
          onPointerLeave={() => setHover(null)}
        >
          {[lo, (lo + 100) / 2, 100].map((t) => (
            <g key={t}>
              <line x1={PAD.left} x2={width - PAD.right} y1={y(t)} y2={y(t)} stroke="var(--color-line)" />
              <text x={PAD.left - 6} y={y(t) + 4} textAnchor="end" fontSize={11} fill="var(--color-muted)">
                {t}
              </text>
            </g>
          ))}
          {hover !== null && <line x1={x(shown)} x2={x(shown)} y1={PAD.top} y2={HEIGHT - PAD.bottom} stroke="var(--color-muted)" />}
          <polyline
            points={games.map((r, i) => `${x(i)},${y(r.accuracy)}`).join(' ')}
            fill="none"
            stroke="var(--color-accent)"
            strokeWidth={2}
            strokeLinejoin="round"
          />
          <circle cx={x(shown)} cy={y(g.accuracy)} r={5} fill="var(--color-accent)" stroke="var(--color-panel)" strokeWidth={2} />
        </svg>
      )}
      <p className="mt-1 truncate text-xs text-muted">
        <span className="tabular-nums text-fg">{g.accuracy.toFixed(1).replace('.', ',')}</span> · {g.white} – {g.black}
        {g.date && ` · ${g.date}`}
      </p>
    </div>
  );
}
