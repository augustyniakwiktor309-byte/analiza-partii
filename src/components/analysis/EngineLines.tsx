import { useMemo } from 'react';
import { pvToSan } from '../../chess/san';
import type { EngineLine } from '../../engine/types';
import type { LiveEval } from '../../hooks/useLiveEval';
import { formatScore } from '../../analysis/winPercent';
import { useSettings } from '../../state/settings';
import { useGameStore } from '../../state/store';

const MAX_PLIES = 12;

interface Props {
  fen: string;
  live: LiveEval;
}

/** Top engine lines for the position on screen; clicking a move plays the line up to it. */
export function EngineLines({ fen, live }: Props) {
  const { liveEngine, depth, multiPv, set } = useSettings();
  const ev = live.eval;

  return (
    <div className="border-b border-line">
      <div className="flex items-center gap-2 px-3 py-2 text-xs text-muted">
        <label className="flex cursor-pointer items-center gap-2">
          <input
            type="checkbox"
            checked={liveEngine}
            onChange={(e) => set({ liveEngine: e.target.checked })}
            className="peer sr-only"
          />
          <span className="relative h-4 w-7 rounded-full bg-line transition-colors peer-checked:bg-accent-strong after:absolute after:left-0.5 after:top-0.5 after:size-3 after:rounded-full after:bg-white after:transition-transform peer-checked:after:translate-x-3" />
          <span className="font-medium text-fg">Stockfish 19</span>
        </label>
        {liveEngine && ev && !ev.terminal && (
          <span className="ml-auto tabular-nums">
            głębokość {ev.depth}/{depth}
            {live.thinking && <span className="ml-1.5 inline-block size-1.5 animate-pulse rounded-full bg-accent align-middle" />}
          </span>
        )}
        {liveEngine && !ev && live.thinking && <span className="ml-auto">uruchamianie…</span>}
      </div>

      {live.error && <p className="px-3 pb-2 text-xs text-red-300">Błąd silnika: {live.error}</p>}

      {liveEngine && ev?.terminal && (
        <p className="px-3 pb-2 text-sm">{ev.terminal === 'checkmate' ? 'Mat.' : 'Remis (pat lub brak materiału).'}</p>
      )}

      {liveEngine && ev && !ev.terminal && (
        <ul className="space-y-px pb-1.5">
          {Array.from({ length: multiPv }, (_, i) => ev.lines[i]).map((line, i) =>
            line ? <Line key={i} fen={fen} line={line} /> : <li key={i} className="h-7" />,
          )}
        </ul>
      )}
    </div>
  );
}

function Line({ fen, line }: { fen: string; line: EngineLine }) {
  const playMove = useGameStore((s) => s.playMove);
  const moves = useMemo(() => pvToSan(fen, line.pv.slice(0, MAX_PLIES)), [fen, line.pv]);
  const positive = line.score.type === 'mate' ? line.score.value > 0 : line.score.value >= 0;

  const playUpTo = (k: number) => {
    for (const m of line.pv.slice(0, k + 1)) {
      if (!playMove(m.slice(0, 2), m.slice(2, 4), m[4])) break;
    }
  };

  return (
    <li className="flex items-baseline gap-2 px-3 py-1 text-sm hover:bg-panel-2/60">
      <span
        className={
          'w-14 shrink-0 rounded px-1 py-0.5 text-center font-mono text-xs font-semibold ' +
          (positive ? 'bg-[#e8e8e8] text-[#222]' : 'bg-[#2a2a2a] text-[#eee] ring-1 ring-line')
        }
      >
        {formatScore(line.score)}
      </span>
      <span className="min-w-0 truncate font-mono text-[0.82rem] leading-6">
        {moves.map((m, k) => (
          <span key={k}>
            {m.label && <span className="text-muted">{m.label}</span>}
            <button onClick={() => playUpTo(k)} className="rounded px-0.5 hover:bg-line hover:text-white">
              {m.san}
            </button>{' '}
          </span>
        ))}
      </span>
    </li>
  );
}
