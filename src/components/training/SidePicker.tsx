import { useAnalysis } from '../../state/analysis';
import { useGameStore } from '../../state/store';
import { sideOf, useTraining, type Side } from '../../state/training';
import { gameId } from '../../training/extract';

const OPTIONS: [Side, string][] = [
  ['w', 'Białe'],
  ['b', 'Czarne'],
  ['none', 'Cudza partia'],
];

/** One line under the game info: whose mistakes go to the training. */
export function SidePicker({ onTrain }: { onTrain: () => void }) {
  const game = useGameStore((s) => s.game);
  const done = useAnalysis((s) => s.status === 'done');
  const side = useTraining((s) => sideOf(s, game));
  const setSide = useTraining((s) => s.setSide);
  const cards = useTraining((s) => s.cards);
  if (game.moves.length === 0) return null;

  const id = gameId(game);
  const count = Object.values(cards).filter((c) => c.gameId === id).length;

  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 border-b border-line px-3 py-1.5 text-xs">
      <span className={side ? 'text-muted' : 'text-fg'} id="side-label">
        {side ? 'Grasz:' : 'Którą stroną grasz?'}
      </span>
      <div role="group" aria-labelledby="side-label" className="flex gap-1">
        {OPTIONS.map(([value, label]) => (
          <button
            key={value}
            aria-pressed={side === value}
            onClick={() => setSide(game, value)}
            className={'rounded-md px-2 py-0.5 ' + (side === value ? 'bg-line text-fg' : 'text-muted hover:bg-panel-2 hover:text-fg')}
          >
            {label}
          </button>
        ))}
      </div>
      {done && side && side !== 'none' && (
        <span className="ml-auto text-muted">
          {count > 0 ? (
            <button onClick={onTrain} className="text-accent hover:underline">
              Do treningu: {count}
            </button>
          ) : (
            'Brak pozycji do treningu'
          )}
        </span>
      )}
    </div>
  );
}
