import { useMemo, type ReactNode } from 'react';
import { PHASE_LABEL, THEMES, type Theme } from '../../coach/explain';
import { useTraining } from '../../state/training';
import type { GameRecord } from '../../training/extract';
import { LEARNED_BOX } from '../../training/schedule';
import { mainAdvice, MIN_GAMES_FOR_ADVICE, progressStats, TREND_WINDOW } from '../../training/stats';
import { AccuracyChart } from './AccuracyChart';

interface Props {
  onTrain: (theme: Theme | null) => void;
  onImport: () => void;
}

export function ProgressView({ onTrain, onImport }: Props) {
  const games = useTraining((s) => s.games);
  const cards = useTraining((s) => s.cards);
  const removeGame = useTraining((s) => s.removeGame);
  const s = useMemo(() => progressStats(Object.values(games)), [games]);

  if (s.games.length === 0) {
    return (
      <main className="min-w-0 mx-auto flex max-w-md flex-1 flex-col items-center justify-center gap-4 p-6 text-center">
        <h2 className="text-xl font-semibold">Tu zobaczysz swoje postępy</h2>
        <p className="text-muted">
          Najszybciej: wyszukaj swój nick z Lichess albo Chess.com i dodaj ostatnie partie do treningu. Wyniki zostają w tej przeglądarce.
        </p>
        <button onClick={onImport} className="btn-primary rounded-lg px-5 py-2.5 text-base">
          Wczytaj partie
        </button>
      </main>
    );
  }

  const all = Object.values(cards);
  const now = Date.now();
  const due = all.filter((c) => c.due <= now);
  const learned = all.filter((c) => c.box >= LEARNED_BOX).length;
  const advice = mainAdvice(s);
  const maxTheme = s.themes[0]?.count ?? 1;

  return (
    <main className="min-w-0 mx-auto w-full max-w-[1100px] flex-1 space-y-4 p-3 sm:p-4">
      <section className="flex flex-wrap items-center gap-4 rounded-xl bg-panel p-4">
        <div className="min-w-0 flex-1 basis-72 space-y-1">
          <h2 className="text-sm font-semibold text-muted">Nad czym teraz pracować</h2>
          {advice ? (
            <>
              <p className="text-lg font-semibold">{THEMES[advice.theme].label}</p>
              <p className="max-w-prose text-sm leading-relaxed">{advice.text}</p>
            </>
          ) : (
            <p className="text-sm leading-relaxed">
              {s.themes.length === 0 && s.games.length >= MIN_GAMES_FOR_ADVICE
                ? 'W zapisanych partiach nie ma błędów. Dodaj kolejne.'
                : `Zapisane partie: ${s.games.length}. Od ${MIN_GAMES_FOR_ADVICE} wskażę, jaki błąd powtarza się najczęściej.`}
            </p>
          )}
        </div>
        <button
          onClick={() => onTrain(null)}
          disabled={due.length === 0}
          className="btn-primary rounded-lg px-5 py-2.5 text-base disabled:opacity-40"
        >
          {due.length ? `Ćwicz pozycje na dziś: ${due.length}` : 'Na dziś wszystko zrobione'}
        </button>
      </section>

      <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-line bg-line lg:grid-cols-4">
        <Stat label={`Średnia celność (ostatnie partie: ${Math.min(TREND_WINDOW, s.games.length)})`} value={fmt(s.recentAccuracy)}>
          {s.accuracyTrend !== null && `${s.accuracyTrend >= 0 ? '▲ +' : '▼ −'}${fmt(Math.abs(s.accuracyTrend))} wobec wcześniejszych`}
        </Stat>
        <Stat label="Błędy na partię" value={fmt(s.errorsPerGame)}>
          błędy i poważne błędy
        </Stat>
        <Stat label="Zapisane partie" value={String(s.games.length)} />
        <Stat label="Opanowane pozycje" value={`${learned} z ${all.length}`}>
          rozwiązane {LEARNED_BOX} razy z rzędu
        </Stat>
      </dl>

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Celność w kolejnych partiach">
          {s.games.length >= 2 ? <AccuracyChart games={s.games} /> : <p className="text-sm text-muted">Wykres pojawi się od drugiej partii.</p>}
        </Panel>

        <Panel title="Najczęstsze rodzaje błędów">
          {s.themes.length === 0 && <p className="text-sm text-muted">Brak błędów do pokazania.</p>}
          <ul className="space-y-2.5">
            {s.themes.map(({ theme, count }) => {
              const n = due.filter((c) => c.explanation.theme === theme).length;
              return (
                <li key={theme} className="grid grid-cols-[1fr_auto] items-center gap-x-3 text-sm">
                  <div>
                    <div className="flex justify-between gap-2">
                      <span>{THEMES[theme].label}</span>
                      <span className="tabular-nums text-muted">{count}</span>
                    </div>
                    <div className="mt-1 h-2 rounded-r bg-accent" style={{ width: `${(100 * count) / maxTheme}%` }} aria-hidden />
                  </div>
                  <button
                    onClick={() => onTrain(theme)}
                    disabled={n === 0}
                    className="min-w-20 rounded-md bg-panel-2 px-2.5 py-1 text-xs hover:bg-line disabled:opacity-40"
                  >
                    {n > 0 ? `Ćwicz: ${n}` : 'Zrobione'}
                  </button>
                </li>
              );
            })}
          </ul>
        </Panel>

        <Panel title="Etapy partii">
          <Table head={['Etap', 'Ruchy', 'Błędy na 100 ruchów']}>
            {s.phases.map((p) => (
              <tr key={p.phase} className="border-t border-line">
                <td className="py-1.5">{PHASE_LABEL[p.phase]}</td>
                <Num>{p.moves}</Num>
                <Num>{p.moves ? fmt(p.errorsPer100) : '–'}</Num>
              </tr>
            ))}
          </Table>
        </Panel>

        <Panel title="Otwarcia">
          {s.openings.length === 0 ? (
            <p className="text-sm text-muted">Brak rozpoznanych otwarć.</p>
          ) : (
            <Table head={['Otwarcie', 'Partie', 'Punkty', 'Celność']}>
              {s.openings.slice(0, 6).map((o) => (
                <tr key={o.name} className="border-t border-line">
                  <td className="py-1.5 pr-2">{o.name}</td>
                  <Num>{o.games}</Num>
                  <Num>{o.rated ? `${String(o.points).replace('.', ',')}/${o.rated}` : '–'}</Num>
                  <Num>{fmt(o.accuracy)}</Num>
                </tr>
              ))}
            </Table>
          )}
        </Panel>
      </div>

      <Panel title="Lista partii">
        <div className="scroll-thin max-h-80 overflow-auto">
          <Table head={['Partia', 'Wynik', 'Celność', 'Błędy', 'Usuń']}>
            {[...s.games].reverse().map((g) => (
              <tr key={g.id} className="border-t border-line">
                <td className="py-1.5 pr-2">
                  {g.white} – {g.black}
                  <span className="block text-xs text-muted">{[g.date, g.side === 'w' ? 'białe' : 'czarne'].filter(Boolean).join(' · ')}</span>
                </td>
                <Num>{OUTCOME[g.outcome ?? 'none']}</Num>
                <Num>{fmt(g.accuracy)}</Num>
                <Num>{g.mistakes + g.blunders}</Num>
                <Num>
                  <button
                    onClick={() => {
                      if (window.confirm(`Usunąć partię ${g.white} – ${g.black} i jej pozycje z treningu?`)) removeGame(g.id);
                    }}
                    aria-label={`Usuń partię ${g.white} – ${g.black}`}
                    className="rounded px-1.5 py-1 text-muted hover:bg-panel-2 hover:text-fg"
                  >
                    ✕
                  </button>
                </Num>
              </tr>
            ))}
          </Table>
        </div>
      </Panel>
    </main>
  );
}

const OUTCOME: Record<NonNullable<GameRecord['outcome']> | 'none', string> = { win: 'Wygrana', draw: 'Remis', loss: 'Porażka', none: '–' };
const fmt = (n: number | null) => (n === null ? '–' : n.toFixed(1).replace('.', ','));

function Stat({ label, value, children }: { label: string; value: string; children?: ReactNode }) {
  return (
    <div className="bg-panel p-4">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="mt-1 text-2xl font-semibold">{value}</dd>
      {children && <dd className="text-xs text-muted">{children}</dd>}
    </div>
  );
}

function Panel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="min-w-0 rounded-xl bg-panel p-4">
      <h2 className="mb-3 text-sm font-semibold">{title}</h2>
      {children}
    </section>
  );
}

function Table({ head, children }: { head: string[]; children: ReactNode }) {
  return (
    <table className="w-full text-sm">
      <thead>
        <tr className="text-xs text-muted">
          {head.map((h, i) => (
            <th key={h} scope="col" className={'pb-1.5 font-normal ' + (i === 0 ? 'text-left' : 'pl-2 text-right')}>
              {h}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>{children}</tbody>
    </table>
  );
}

const Num = ({ children }: { children: ReactNode }) => <td className="pl-2 text-right tabular-nums">{children}</td>;
