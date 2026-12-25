import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Chess } from 'chess.js';
import type { Arrow } from 'react-chessboard';
import { CLASSIFICATION } from '../../analysis/config';
import { BETTER_ARROW, CLASS_META } from '../../analysis/labels';
import { winPercent } from '../../analysis/winPercent';
import { uciToSan } from '../../chess/san';
import { THEMES, type Theme } from '../../coach/explain';
import { speak, stopSpeaking } from '../../coach/voice';
import { engine } from '../../engine/EngineService';
import { useSettings } from '../../state/settings';
import { useTraining } from '../../state/training';
import type { Card } from '../../training/extract';
import { dueCards } from '../../training/schedule';
import { PlayBoard } from '../board/Board';
import { WhyBetter } from '../coach/WhyBetter';

const SESSION_SIZE = 10;
/** Depth for judging a move other than the engine's favourite. */
const CHECK_DEPTH = 14;

interface Props {
  /** Practise only this kind of mistake. */
  theme: Theme | null;
  onClearTheme: () => void;
  onImport: () => void;
}

/** "Find the better move" in positions from the user's own games. Remount (key) to change the theme. */
export function TrainView({ theme, onClearTheme, onImport }: Props) {
  const cards = useTraining((s) => s.cards);
  const all = Object.values(cards).filter((c) => !theme || c.explanation.theme === theme);
  const due = dueCards(all, Date.now());
  // Fixed for the session: answering reschedules cards, which must not reorder the queue.
  const [session, setSession] = useState<Card[]>(() => due.slice(0, SESSION_SIZE));
  const [index, setIndex] = useState(0);
  const [score, setScore] = useState(0);
  const card = session[index];

  if (card) {
    return (
      <Exercise
        key={card.id}
        card={card}
        position={`${index + 1} z ${session.length}`}
        theme={theme}
        onClearTheme={onClearTheme}
        onAnswer={(firstTry) => firstTry && setScore((s) => s + 1)}
        onNext={() => setIndex((i) => i + 1)}
      />
    );
  }

  const next = all.length ? new Date(Math.min(...all.map((c) => c.due))) : null;
  return (
    <main className="min-w-0 mx-auto flex max-w-md flex-1 flex-col items-center justify-center gap-4 p-6 text-center">
      {session.length > 0 ? (
        <>
          <h2 className="text-xl font-semibold">Sesja skończona</h2>
          <p className="text-muted">
            Za pierwszym razem: <span className="tabular-nums text-fg">{score} z {session.length}</span>.
            {score < session.length && ' Pozycje, które nie wyszły, wrócą jutro.'}
          </p>
        </>
      ) : due.length > 0 ? (
        <h2 className="text-xl font-semibold">Są nowe pozycje do treningu</h2>
      ) : next ? (
        <>
          <h2 className="text-xl font-semibold">Na dziś wszystko zrobione</h2>
          <p className="text-muted">
            Następna powtórka: {next.toLocaleDateString('pl-PL', { weekday: 'long', day: 'numeric', month: 'long' })}.
          </p>
        </>
      ) : (
        <>
          <h2 className="text-xl font-semibold">Trening z Twoich błędów</h2>
          <p className="text-muted">Wczytaj swoją partię i zaznacz, którą stroną grasz. Każdy błąd zamieni się w zadanie: znajdź lepszy ruch.</p>
        </>
      )}
      <div className="flex flex-wrap justify-center gap-2">
        {due.length > 0 && (
          <button
            onClick={() => {
              setSession(due.slice(0, SESSION_SIZE));
              setIndex(0);
              setScore(0);
            }}
            className="btn-primary rounded-lg px-4 py-2.5 text-base"
          >
            Ćwicz dalej, zostało: {due.length}
          </button>
        )}
        {theme && <Secondary onClick={onClearTheme}>Wszystkie tematy</Secondary>}
        <Secondary onClick={onImport}>Wczytaj partię</Secondary>
      </div>
    </main>
  );
}

type Status =
  | { kind: 'solve' }
  | { kind: 'checking'; uci: string }
  | { kind: 'wrong'; san: string; reply: string | null }
  | { kind: 'error' }
  | { kind: 'solved'; uci: string }
  | { kind: 'revealed' };

interface ExerciseProps {
  card: Card;
  position: string;
  theme: Theme | null;
  onClearTheme: () => void;
  onAnswer: (firstTry: boolean) => void;
  onNext: () => void;
}

function Exercise({ card, position, theme, onClearTheme, onAnswer, onNext }: ExerciseProps) {
  const answer = useTraining((s) => s.answer);
  const [status, setStatus] = useState<Status>({ kind: 'solve' });
  const [hint, setHint] = useState(false);
  const answered = useRef(false);
  const ctrl = useRef<AbortController | null>(null);
  const nextRef = useRef<HTMLButtonElement>(null);

  const finished = status.kind === 'solved' || status.kind === 'revealed';
  const bestSan = uciToSan(card.fen, card.bestUci) ?? card.bestUci;
  const fenAfterPlayed = useMemo(() => fenAfter(card.fen, card.playedUci), [card]);

  useEffect(
    () => () => {
      ctrl.current?.abort();
      stopSpeaking();
    },
    [],
  );
  useEffect(() => {
    if (finished) nextRef.current?.focus();
  }, [finished]);

  /** Only the first result counts for the schedule. */
  const settle = (firstTry: boolean) => {
    if (answered.current) return;
    answered.current = true;
    answer(card.id, firstTry);
    onAnswer(firstTry);
  };

  const say = (text: string) => {
    if (useSettings.getState().coachVoice) speak(text);
  };

  const solve = (uci: string) => {
    settle(!hint);
    setStatus({ kind: 'solved', uci });
    say(uci === card.bestUci ? `Świetnie, dokładnie ten ruch. ${card.explanation.gain ?? ''}` : 'Dobrze, to też jest dobry ruch.');
  };

  const onMove = (from: string, to: string, promotion = 'q'): boolean => {
    if (finished || status.kind === 'checking') return false;
    const m = new Chess(card.fen).move({ from, to, promotion });
    if (m.lan === card.bestUci || m.san.endsWith('#')) {
      solve(m.lan);
      return true;
    }
    setStatus({ kind: 'checking', uci: m.lan });
    const c = new AbortController();
    ctrl.current = c;
    engine.analyze(m.after, { depth: CHECK_DEPTH, multiPv: 1, priority: 'interactive', signal: c.signal }).then(
      (e) => {
        if (c.signal.aborted) return;
        const white = winPercent(e.score);
        const loss = card.winBefore - (card.color === 'w' ? white : 100 - white);
        if (m.lan !== card.playedUci && loss < CLASSIFICATION.goodMaxLoss) {
          solve(m.lan);
          return;
        }
        settle(false);
        setStatus({ kind: 'wrong', san: m.san, reply: uciToSan(m.after, e.lines[0]?.pv[0]) });
      },
      () => {
        if (!c.signal.aborted) setStatus({ kind: 'error' });
      },
    );
    return true;
  };

  const reveal = () => {
    ctrl.current?.abort();
    settle(false);
    setStatus({ kind: 'revealed' });
    say(card.explanation.speech);
  };

  const tried = status.kind === 'checking' ? status.uci : null;
  const arrows = useMemo<Arrow[]>(
    () =>
      finished
        ? [
            { startSquare: card.playedUci.slice(0, 2), endSquare: card.playedUci.slice(2, 4), color: CLASS_META.blunder.color },
            { startSquare: card.bestUci.slice(0, 2), endSquare: card.bestUci.slice(2, 4), color: BETTER_ARROW },
          ]
        : [],
    [finished, card],
  );

  return (
    <main className="min-w-0 mx-auto grid w-full max-w-[1320px] flex-1 grid-cols-1 content-start gap-4 p-3 sm:p-4 lg:grid-cols-[minmax(0,1fr)_400px]">
      <section className="mx-auto w-full max-w-[min(100%,calc(100vh-110px))] lg:max-w-[min(100%,calc(100vh-32px))]">
        <PlayBoard
          id="training-board"
          fen={tried ? fenAfter(card.fen, tried) : card.fen}
          last={tried ? { from: tried.slice(0, 2), to: tried.slice(2, 4) } : card.prevMove}
          orientation={card.color === 'w' ? 'white' : 'black'}
          onMove={onMove}
          hint={hint && !finished ? card.bestUci.slice(0, 2) : null}
          arrows={arrows}
        />
      </section>

      <aside className="scroll-thin min-w-0 space-y-4 self-start overflow-y-auto rounded-xl bg-panel p-4 lg:max-h-[calc(100vh-32px)]">
        <div className="flex items-baseline justify-between gap-3 text-xs text-muted">
          <span className="tabular-nums">Pozycja {position}</span>
          {theme && (
            <button onClick={onClearTheme} className="hover:text-fg" title="Ćwicz wszystkie tematy">
              {THEMES[theme].label} ✕
            </button>
          )}
        </div>

        <div className="space-y-1">
          <h2 className="text-lg font-semibold">Znajdź lepszy ruch {card.color === 'w' ? 'białych' : 'czarnych'}</h2>
          <p className="text-sm text-muted">
            W partii {card.gameLabel} padło{' '}
            <span className="font-mono text-fg">
              {card.moveNumber}
              {card.color === 'w' ? '.' : '…'} {card.playedSan}
            </span>
          </p>
        </div>

        <div aria-live="polite" className="text-sm leading-relaxed">
          {status.kind === 'solve' && <p>Sprawdź po kolei szachy, bicia i groźby. Potem zagraj ruch na szachownicy.</p>}
          {status.kind === 'checking' && <p className="text-muted">Sprawdzam ten ruch…</p>}
          {status.kind === 'error' && <p>Nie udało się sprawdzić ruchu. Spróbuj jeszcze raz.</p>}
          {status.kind === 'wrong' && (
            <p>
              <strong className="text-[#e8893a]">Jeszcze nie.</strong> Po <span className="font-mono">{status.san}</span>{' '}
              {status.reply ? (
                <>
                  przeciwnik odpowiada <span className="font-mono">{status.reply}</span>. Poszukaj dalej.
                </>
              ) : (
                'pozycja jest gorsza. Poszukaj dalej.'
              )}
            </p>
          )}
          {status.kind === 'solved' && (
            <p>
              <strong className="text-[#62b35a]">Dobrze!</strong>{' '}
              {status.uci === card.bestUci ? (
                <>
                  <span className="font-mono">{bestSan}</span> to najlepszy ruch.
                </>
              ) : (
                <>
                  <span className="font-mono">{uciToSan(card.fen, status.uci)}</span> też jest dobre. Silnik wybiera{' '}
                  <span className="font-mono">{bestSan}</span>.
                </>
              )}
            </p>
          )}
          {status.kind === 'revealed' && (
            <p>
              Najlepszy ruch to <span className="font-mono font-semibold">{bestSan}</span>. Ta pozycja wróci jutro.
            </p>
          )}
        </div>

        {finished ? (
          <>
            <WhyBetter explanation={card.explanation} fenBefore={card.fen} fenAfter={fenAfterPlayed} playedSan={card.playedSan} />
            <button
              ref={nextRef}
              onClick={onNext}
              className="w-full btn-primary rounded-lg px-4 py-2.5 text-base focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              Dalej
            </button>
          </>
        ) : (
          <div className="flex flex-wrap gap-2">
            <Secondary onClick={() => setHint(true)} disabled={hint}>
              Podpowiedź
            </Secondary>
            <Secondary onClick={reveal}>Pokaż rozwiązanie</Secondary>
          </div>
        )}
      </aside>
    </main>
  );
}

function fenAfter(fen: string, uci: string): string {
  const chess = new Chess(fen);
  chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
  return chess.fen();
}

function Secondary({ onClick, disabled, children }: { onClick: () => void; disabled?: boolean; children: ReactNode }) {
  return (
    <button onClick={onClick} disabled={disabled} className="rounded-lg bg-panel-2 px-4 py-2 text-sm hover:bg-line disabled:opacity-40">
      {children}
    </button>
  );
}
