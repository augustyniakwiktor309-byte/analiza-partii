import { useMemo } from 'react';
import { lineToText, uciToSan } from '../../chess/san';
import { THEMES, type Explanation } from '../../coach/explain';

interface Props {
  explanation: Explanation;
  fenBefore: string;
  fenAfter: string;
  playedSan: string;
  /** Show a line on the board: 'played' = what follows the played move, 'best' = the better line. */
  onShowLine?: (which: 'played' | 'best') => void;
}

/** The longer "why": what the played move allows, what the better one does, both lines, and a habit to take away. */
export function WhyBetter({ explanation: x, fenBefore, fenAfter, playedSan, onShowLine }: Props) {
  const reply = useMemo(() => lineToText(fenAfter, x.replyLine), [fenAfter, x]);
  const best = useMemo(() => lineToText(fenBefore, x.bestLine), [fenBefore, x]);

  return (
    <dl className="space-y-2 text-sm leading-relaxed">
      <div>
        <dt className="text-xs font-semibold text-muted">Co jest nie tak z {playedSan}</dt>
        <dd>{x.problem}</dd>
        {reply && <Line label="Dalej" line={reply} onClick={onShowLine && (() => onShowLine('played'))} />}
      </div>
      {best && (
        <div>
          <dt className="text-xs font-semibold text-muted">Dlaczego {uciToSan(fenBefore, x.bestLine[0])} jest lepsze</dt>
          <dd>{x.gain ?? 'Według silnika utrzymuje lepszą pozycję. Prześledź wariant, żeby zobaczyć plan.'}</dd>
          <Line label="Wariant" line={best} onClick={onShowLine && (() => onShowLine('best'))} />
        </div>
      )}
      <div>
        <dt className="text-xs font-semibold text-muted">Zapamiętaj ({THEMES[x.theme].label.toLowerCase()})</dt>
        <dd>{THEMES[x.theme].tip}</dd>
      </div>
    </dl>
  );
}

function Line({ label, line, onClick }: { label: string; line: string; onClick?: () => void }) {
  const content = (
    <>
      <span className="text-muted">{label}:</span> <span className="font-mono">{line}</span>
    </>
  );
  if (!onClick) return <dd className="mt-0.5 text-xs">{content}</dd>;
  return (
    <dd>
      <button onClick={onClick} title="Pokaż na szachownicy" className="mt-0.5 rounded-md bg-panel-2 px-2 py-1 text-left text-xs hover:bg-line">
        {content} <span className="text-accent">pokaż</span>
      </button>
    </dd>
  );
}
