import { useGameStore } from '../../state/store';

/** Shows the user's own line (free mode) branching from the main game. */
export function VariationLine() {
  const variation = useGameStore((s) => s.variation);
  const game = useGameStore((s) => s.game);
  const goToVariation = useGameStore((s) => s.goToVariation);
  const exitVariation = useGameStore((s) => s.exitVariation);
  if (!variation) return null;

  const baseFen = game.fens[variation.baseIndex];
  const [, turn, , , , full] = baseFen.split(' ');
  let moveNo = Number(full) || 1;
  let white = turn === 'w';

  return (
    <div className="border-t border-line bg-panel-2/40 p-3">
      <div className="mb-2 flex items-center justify-between">
        <span className="text-xs font-semibold uppercase tracking-wide text-accent">Wariant</span>
        <button onClick={exitVariation} className="rounded px-2 py-1 text-xs text-muted hover:bg-line hover:text-fg" title="Esc">
          Wróć do partii ✕
        </button>
      </div>
      <div className="flex flex-wrap gap-x-1 gap-y-1 font-mono text-sm">
        {variation.moves.map((m, i) => {
          const label = white ? `${moveNo}.` : i === 0 ? `${moveNo}…` : '';
          const el = (
            <span key={i} className="inline-flex items-center">
              {label && <span className="mr-0.5 text-muted">{label}</span>}
              <button
                onClick={() => goToVariation(i + 1)}
                className={'rounded px-1.5 py-0.5 ' + (variation.cursor === i + 1 ? 'bg-line text-fg' : 'hover:bg-line')}
              >
                {m.san}
              </button>
            </span>
          );
          if (!white) moveNo++;
          white = !white;
          return el;
        })}
      </div>
    </div>
  );
}
