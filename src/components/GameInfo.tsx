import { useGameStore } from '../state/store';
import type { GameReview } from '../analysis/review';
import type { Color } from '../chess/types';

export function GameInfo({ review }: { review: GameReview }) {
  const headers = useGameStore((s) => s.game.headers);
  const opening = useGameStore((s) => s.opening);
  const hasMoves = useGameStore((s) => s.game.moves.length > 0);
  const hasPlayers = !!(headers.White || headers.Black);
  const elo = (e?: string) => (e && e !== '?' ? ` (${e})` : '');
  const date = headers.Date?.replace(/\?\?/g, '').replace(/\.+$/, '');

  const player = (color: Color) => {
    const name = color === 'w' ? headers.White ?? 'Białe' : headers.Black ?? 'Czarne';
    const rating = elo(color === 'w' ? headers.WhiteElo : headers.BlackElo);
    const acc = review.accuracy[color];
    return (
      <div className="flex items-center gap-2">
        <span
          className={'inline-block size-2.5 shrink-0 rounded-full ' + (color === 'w' ? 'bg-white' : 'border border-muted bg-black')}
          aria-hidden
        />
        <span className="min-w-0 flex-1 truncate">
          {name}
          <span className="text-muted">{rating}</span>
        </span>
        {acc != null && (
          <span className="shrink-0 text-xs text-muted" title="Celność (formuła Lichess)">
            celność <span className="font-mono text-sm font-semibold tabular-nums text-fg">{acc.toFixed(1)}</span>
          </span>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-1.5 border-b border-line p-3">
      {(hasPlayers || hasMoves) && (
        <div className="flex items-start gap-3 text-sm">
          <div className="min-w-0 flex-1 space-y-0.5">
            {player('w')}
            {player('b')}
          </div>
          {headers.Result && headers.Result !== '*' && (
            <span className="shrink-0 font-mono text-base font-semibold">{headers.Result}</span>
          )}
        </div>
      )}
      {(headers.Event || date) && (
        <p className="truncate text-xs text-muted">{[headers.Event, headers.Site, date].filter((x) => x && x !== '?').join(' · ')}</p>
      )}
      {(opening || hasMoves) && (
        <p className="text-sm">
          {opening ? (
            <>
              <span className="mr-1.5 rounded bg-panel-2 px-1.5 py-0.5 font-mono text-xs text-accent">{opening.eco}</span>
              {opening.name}
            </>
          ) : (
            <span className="text-muted">Otwarcie nierozpoznane</span>
          )}
        </p>
      )}
      {!hasPlayers && !hasMoves && <p className="text-sm text-muted">Pozycja początkowa. Wczytaj partię, żeby zacząć.</p>}
    </div>
  );
}
