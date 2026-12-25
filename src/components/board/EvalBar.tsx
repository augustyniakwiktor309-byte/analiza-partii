import type { PositionEval } from '../../engine/types';
import { formatScore, winPercent } from '../../analysis/winPercent';

interface Props {
  eval: PositionEval | null;
  orientation: 'white' | 'black';
}

/** Vertical bar: white share = White's winning chances (Lichess win%). */
export function EvalBar({ eval: ev, orientation }: Props) {
  const white = ev ? winPercent(ev.score) : 50;
  // Short form ("1.3", "M4"): the bar is narrow; the exact score is in the engine lines.
  const label = ev ? formatScore(ev.score).replace(/^[+−-]/, '').replace(/^\d+\.\d\d$/, (n) => Number(n).toFixed(1)) : '';
  const whiteAhead = white >= 50;
  // With White at the bottom, the white part grows from the bottom.
  const whiteAtBottom = orientation === 'white';

  return (
    <div
      className="relative w-full h-full overflow-hidden rounded-md bg-[#403c38] shadow-inner"
      role="meter"
      aria-label="Ocena pozycji"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(white)}
      aria-valuetext={ev ? formatScore(ev.score) : 'brak oceny'}
    >
      <div
        className="absolute inset-x-0 bg-[#f7f5f0] transition-[height] duration-300 ease-out"
        style={{ height: `${white}%`, [whiteAtBottom ? 'bottom' : 'top']: 0 }}
      />
      <div className="absolute inset-x-0 top-1/2 h-px bg-red-400/50" aria-hidden />
      {ev && (
        <span
          className={
            'absolute inset-x-0 text-center text-[10px] font-extrabold leading-none sm:text-[11px] ' +
            (whiteAhead ? 'text-[#333]' : 'text-[#eee]') +
            ' ' +
            (whiteAhead === whiteAtBottom ? 'bottom-1' : 'top-1')
          }
        >
          {label}
        </span>
      )}
    </div>
  );
}
