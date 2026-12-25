import { useEffect, useRef, useState } from 'react';
import { fetchLichessGames } from '../../import/lichess';
import { fetchChessComGames } from '../../import/chesscom';
import { BULK_GAMES, useBulk } from '../../state/bulk';
import { outcomeFor, type OnlineGame, type Source } from '../../import/types';

const LABEL: Record<Source, string> = { lichess: 'Lichess', chesscom: 'Chess.com' };
const STORAGE_KEY = (s: Source) => `chess-review-nick-${s}`;

const SPEED_PL: Record<string, string> = {
  ultraBullet: 'ultrabullet',
  bullet: 'bullet',
  blitz: 'blitz',
  rapid: 'rapid',
  classical: 'klasyczna',
  correspondence: 'korespondencyjna',
  daily: 'dzienna',
};

const OUTCOME_STYLE = {
  win: { label: 'W', cls: 'bg-[#2f7a3a] text-white', title: 'Wygrana' },
  loss: { label: 'P', cls: 'bg-[#8f2f2a] text-white', title: 'Porażka' },
  draw: { label: 'R', cls: 'bg-panel-2 text-fg', title: 'Remis' },
};

interface Props {
  source: Source;
  /** Called with the chosen game and the searched user's nickname. */
  onPick: (g: OnlineGame, username: string) => void;
  /** Called when the background analysis for training has started. */
  onBulk: () => void;
}

export function OnlineImport({ source, onPick, onBulk }: Props) {
  const bulkRunning = useBulk((s) => s.running);
  const [nick, setNick] = useState(() => localStorage.getItem(STORAGE_KEY(source)) ?? '');
  const [games, setGames] = useState<OnlineGame[] | null>(null);
  const [searched, setSearched] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ctrl = useRef<AbortController | null>(null);

  useEffect(() => () => ctrl.current?.abort(), []);

  const search = async () => {
    ctrl.current?.abort();
    const c = new AbortController();
    ctrl.current = c;
    setLoading(true);
    setError(null);
    setGames(null);
    try {
      const fetcher = source === 'lichess' ? fetchLichessGames : fetchChessComGames;
      const result = await fetcher(nick, { signal: c.signal });
      if (c.signal.aborted) return;
      localStorage.setItem(STORAGE_KEY(source), nick.trim());
      setSearched(nick.trim());
      setGames(result);
    } catch (e) {
      if (c.signal.aborted) return;
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      if (!c.signal.aborted) setLoading(false);
    }
  };

  return (
    <div className="space-y-3">
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void search();
        }}
      >
        <label htmlFor={`nick-${source}`} className="sr-only">
          Nick na {LABEL[source]}
        </label>
        <input
          id={`nick-${source}`}
          value={nick}
          onChange={(e) => setNick(e.target.value)}
          placeholder={`Nick na ${LABEL[source]}`}
          autoComplete="off"
          spellCheck={false}
          className="min-w-0 flex-1 rounded-lg border border-line bg-bg px-3 py-2 text-sm placeholder:text-muted/60 focus:border-accent focus:outline-none"
        />
        <button
          type="submit"
          disabled={!nick.trim() || loading}
          className="btn-primary rounded-lg px-4 py-2 text-sm disabled:opacity-40"
        >
          {loading ? 'Szukam…' : 'Pokaż partie'}
        </button>
      </form>

      {error && (
        <p role="alert" className="rounded-md border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm text-red-300">
          {error}
        </p>
      )}

      {loading && (
        <ul className="space-y-1" aria-hidden>
          {Array.from({ length: 4 }, (_, i) => (
            <li key={i} className="h-12 animate-pulse rounded-lg bg-panel-2/60" />
          ))}
        </ul>
      )}

      {games && games.length === 0 && <p className="text-sm text-muted">Brak partii do analizy (szukam tylko w zwykłych szachach).</p>}

      {games && games.length > 0 && (
        <>
          <p className="text-xs text-muted">
            Ostatnie {games.length} partii gracza <span className="text-fg">{searched}</span>. Kliknij, żeby przeanalizować.
          </p>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg bg-panel-2/60 px-3 py-2 text-xs">
            <span className="min-w-0 flex-1 text-muted">To Twoje konto? Przeanalizuję ostatnie partie w tle i ułożę z Twoich błędów trening.</span>
            <button
              onClick={() => {
                void useBulk.getState().run(games.slice(0, BULK_GAMES), searched);
                onBulk();
              }}
              disabled={bulkRunning}
              className="rounded-md bg-panel-2 px-2.5 py-1.5 text-sm text-fg hover:bg-line disabled:opacity-40"
            >
              Dodaj {Math.min(BULK_GAMES, games.length)} do treningu
            </button>
          </div>
          <ul className="scroll-thin max-h-[min(50vh,420px)] space-y-1 overflow-y-auto pr-1">
            {games.map((g) => (
              <GameRow key={g.id} game={g} me={searched} onClick={() => onPick(g, searched)} />
            ))}
          </ul>
        </>
      )}

      <p className="text-xs text-muted">
        Dane z publicznego API {LABEL[source]}. Nick jest wysyłany tylko do {source === 'lichess' ? 'lichess.org' : 'api.chess.com'}.
      </p>
    </div>
  );
}

function GameRow({ game: g, me, onClick }: { game: OnlineGame; me: string; onClick: () => void }) {
  const out = outcomeFor(g, me);
  const style = out ? OUTCOME_STYLE[out] : null;
  const date = new Date(g.date).toLocaleDateString('pl-PL', { day: 'numeric', month: 'short', year: 'numeric' });
  const player = (name: string, rating?: number) => (
    <span className={name.toLowerCase() === me.toLowerCase() ? 'font-semibold text-fg' : ''}>
      {name}
      {rating ? <span className="text-muted"> ({rating})</span> : null}
    </span>
  );

  return (
    <li>
      <button onClick={onClick} className="flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left text-sm hover:bg-panel-2">
        <span
          title={style?.title ?? g.result}
          className={`grid size-7 shrink-0 place-items-center rounded-md font-mono text-xs font-bold ${style?.cls ?? 'bg-panel-2 text-muted'}`}
        >
          {style?.label ?? '–'}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate">
            <span className="mr-1 inline-block size-2 rounded-full bg-white align-middle" aria-hidden />
            {player(g.white, g.whiteRating)}
            <span className="mx-1.5 text-muted">vs</span>
            <span className="mr-1 inline-block size-2 rounded-full border border-muted bg-black align-middle" aria-hidden />
            {player(g.black, g.blackRating)}
          </span>
          <span className="block truncate text-xs text-muted">
            {SPEED_PL[g.speed] ?? g.speed}
            {!g.rated && ' · towarzyska'} · {date}
            {g.opening && ` · ${g.opening}`}
          </span>
        </span>
        <span className="shrink-0 font-mono text-xs text-muted">{g.result}</span>
      </button>
    </li>
  );
}
