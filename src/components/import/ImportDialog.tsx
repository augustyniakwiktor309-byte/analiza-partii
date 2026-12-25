import { useEffect, useRef, useState } from 'react';
import { gameLabel, ParseError, parseInput, splitPgn } from '../../chess/parse';
import type { ParsedGame } from '../../chess/types';
import { OPERA_GAME } from '../../chess/samples';
import { useGameStore } from '../../state/store';
import { OnlineImport } from './OnlineImport';
import type { OnlineGame } from '../../import/types';

type Tab = 'pgn' | 'lichess' | 'chesscom';
const TABS: [Tab, string][] = [
  ['pgn', 'PGN / FEN / plik'],
  ['lichess', 'Lichess'],
  ['chesscom', 'Chess.com'],
];

interface Props {
  open: boolean;
  onClose: () => void;
  onBulk: () => void;
}

export function ImportDialog({ open, onClose, onBulk }: Props) {
  const loadGame = useGameStore((s) => s.loadGame);
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [candidates, setCandidates] = useState<ParsedGame[]>([]);
  const [tab, setTab] = useState<Tab>('pgn');
  const dialogRef = useRef<HTMLDialogElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const d = dialogRef.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  const finish = (g: ParsedGame, orientation?: 'white' | 'black') => {
    loadGame(g, { orientation });
    setText('');
    setError(null);
    setCandidates([]);
    onClose();
  };

  const importText = (raw: string) => {
    setError(null);
    setCandidates([]);
    const games = splitPgn(raw);
    try {
      if (games.length <= 1) return finish(parseInput(raw));
      const parsed: ParsedGame[] = [];
      for (const g of games) {
        try {
          parsed.push(parseInput(g));
        } catch {
          /* skip broken games in multi-game files */
        }
      }
      if (parsed.length === 0) throw new ParseError('Żadna partia w pliku nie dała się wczytać.');
      if (parsed.length === 1) return finish(parsed[0]);
      setCandidates(parsed);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  /** Online game: show it from the searched player's side. */
  const pickOnline = (g: OnlineGame, username: string) => {
    setError(null);
    try {
      const parsed = parseInput(g.pgn);
      if (!parsed.headers.Site && g.url) parsed.headers.Site = g.url;
      finish(parsed, g.black.toLowerCase() === username.toLowerCase() ? 'black' : 'white');
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  const onFile = async (file: File) => {
    const content = await file.text();
    setText(content.length > 20000 ? content.slice(0, 20000) + '\n…' : content);
    importText(content);
  };

  return (
    <dialog
      ref={dialogRef}
      onClose={onClose}
      onClick={(e) => e.target === dialogRef.current && onClose()}
      className="m-auto w-[min(640px,calc(100vw-1.5rem))] rounded-xl border border-line bg-panel p-0 text-fg shadow-2xl backdrop:bg-black/60"
    >
      <div className="flex items-center justify-between border-b border-line px-5 py-3">
        <h2 className="text-lg font-semibold">Wczytaj partię</h2>
        <button onClick={onClose} className="rounded p-1 text-muted hover:bg-panel-2 hover:text-fg" aria-label="Zamknij">
          ✕
        </button>
      </div>

      <div role="tablist" aria-label="Źródło partii" className="flex gap-1 border-b border-line px-4 pt-2">
        {TABS.map(([id, label]) => (
          <button
            key={id}
            role="tab"
            aria-selected={tab === id}
            onClick={() => setTab(id)}
            className={
              '-mb-px border-b-2 px-3 py-2 text-sm transition-colors ' +
              (tab === id ? 'border-accent text-fg' : 'border-transparent text-muted hover:text-fg')
            }
          >
            {label}
          </button>
        ))}
      </div>

      {tab !== 'pgn' ? (
        <div className="p-5" role="tabpanel">
          <OnlineImport key={tab} source={tab} onPick={pickOnline} onBulk={onBulk} />
          {error && (
            <p role="alert" className="mt-3 rounded-md border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm text-red-300">
              {error}
            </p>
          )}
        </div>
      ) : (
      <div className="space-y-3 p-5" role="tabpanel">
        <label className="block text-sm text-muted" htmlFor="pgn-input">
          Wklej PGN albo FEN
        </label>
        <textarea
          id="pgn-input"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) importText(text);
          }}
          rows={9}
          spellCheck={false}
          placeholder={'[Event "..."]\n\n1. e4 e5 2. Nf3 Nc6 ...\n\nalbo FEN, np.\nrnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1'}
          className="w-full resize-y rounded-lg border border-line bg-bg p-3 font-code text-sm placeholder:text-muted/60 focus:border-accent focus:outline-none"
        />

        {error && (
          <p role="alert" className="rounded-md border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm text-red-300">
            {error}
          </p>
        )}

        {candidates.length > 0 && (
          <div className="space-y-1">
            <p className="text-sm text-muted">W pliku jest {candidates.length} partii. Wybierz jedną:</p>
            <ul className="scroll-thin max-h-48 overflow-y-auto rounded-lg border border-line">
              {candidates.map((g, i) => (
                <li key={i}>
                  <button onClick={() => finish(g)} className="w-full px-3 py-2 text-left text-sm hover:bg-panel-2">
                    <span className="mr-2 text-muted">{i + 1}.</span>
                    {gameLabel(g)}
                    {g.headers.Date && <span className="ml-2 text-xs text-muted">{g.headers.Date}</span>}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2 pt-1">
          <button
            onClick={() => importText(text)}
            disabled={!text.trim()}
            className="btn-primary rounded-lg px-4 py-2 text-sm disabled:opacity-40"
          >
            Wczytaj
          </button>
          <button onClick={() => fileRef.current?.click()} className="rounded-lg bg-panel-2 px-4 py-2 text-sm hover:bg-line">
            Wgraj plik .pgn
          </button>
          <input
            ref={fileRef}
            type="file"
            accept=".pgn,application/x-chess-pgn,text/plain"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void onFile(f);
              e.target.value = '';
            }}
          />
          <button onClick={() => importText(OPERA_GAME)} className="ml-auto rounded-lg px-3 py-2 text-sm text-muted hover:bg-panel-2 hover:text-fg">
            Przykładowa partia
          </button>
        </div>
        <p className="text-xs text-muted">Ctrl+Enter wczytuje wklejony tekst.</p>
      </div>
      )}
    </dialog>
  );
}
