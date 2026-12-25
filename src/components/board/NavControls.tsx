import { useGameStore } from '../../state/store';

const btn =
  'flex-1 h-11 rounded-lg bg-panel-2 shadow-[inset_0_-2px_0_rgb(0_0_0/0.25)] text-fg hover:bg-line active:bg-line disabled:opacity-35 disabled:hover:bg-panel-2 ' +
  'focus-visible:outline-2 focus-visible:outline-accent grid place-items-center';

export function NavControls() {
  const { cursor, variation, game, step, goFirst, goLast, flip } = useGameStore();
  const atStart = !variation && cursor === 0;
  const atEnd = variation ? variation.cursor === variation.moves.length : cursor === game.moves.length;

  return (
    <div className="flex gap-1.5" role="toolbar" aria-label="Nawigacja po partii">
      <button className={btn} onClick={goFirst} disabled={atStart} title="Początek (↑ / Home)" aria-label="Początek">
        <Icon d="M6 5v14M18 5l-9 7 9 7z" />
      </button>
      <button className={btn} onClick={() => step(-1)} disabled={atStart} title="Wstecz (←)" aria-label="Wstecz">
        <Icon d="M15 5l-8 7 8 7z" />
      </button>
      <button className={btn} onClick={() => step(1)} disabled={atEnd} title="Dalej (→)" aria-label="Dalej">
        <Icon d="M9 5l8 7-8 7z" />
      </button>
      <button className={btn} onClick={goLast} disabled={atEnd} title="Koniec (↓ / End)" aria-label="Koniec">
        <Icon d="M18 5v14M6 5l9 7-9 7z" />
      </button>
      <button className={btn} onClick={flip} title="Obróć szachownicę (F)" aria-label="Obróć szachownicę">
        <Icon d="M7 4v13m0 0l-3-3m3 3l3-3M17 20V7m0 0l-3 3m3-3l3 3" stroke />
      </button>
    </div>
  );
}

function Icon({ d, stroke }: { d: string; stroke?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className="size-5" aria-hidden>
      <path
        d={d}
        fill={stroke ? 'none' : 'currentColor'}
        stroke="currentColor"
        strokeWidth={stroke ? 2 : 1.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
