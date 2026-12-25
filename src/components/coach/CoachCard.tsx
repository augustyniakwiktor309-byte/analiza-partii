import { useEffect, useMemo } from 'react';
import type { GameReview } from '../../analysis/review';
import { BETTER_ARROW, CLASS_META, playedArrowColor } from '../../analysis/labels';
import { coachComment } from '../../coach/comment';
import { explain } from '../../coach/explain';
import { speak, stopSpeaking, useSpeaking, useVoiceSilent, voiceSupported } from '../../coach/voice';
import { useAnalysis } from '../../state/analysis';
import { useSettings } from '../../state/settings';
import { useGameStore } from '../../state/store';
import { ExplainMove } from '../analysis/ExplainMove';
import { ClassBadge } from '../moves/ClassBadge';
import { CoachAvatar } from './CoachAvatar';
import { WhyBetter } from './WhyBetter';

/** Wait a moment before speaking, so flicking through moves doesn't start a sentence for each one. */
const SPEAK_DELAY_MS = 300;

/** The coach: comments on the move that led to the position on screen and reads it aloud. */
export function CoachCard({ review }: { review: GameReview }) {
  const game = useGameStore((s) => s.game);
  const cursor = useGameStore((s) => s.cursor);
  const inVariation = useGameStore((s) => s.variation !== null);
  const goTo = useGameStore((s) => s.goTo);
  const playMove = useGameStore((s) => s.playMove);
  const showLine = useGameStore((s) => s.showLine);
  const running = useAnalysis((s) => s.status === 'running');
  const before = useAnalysis((s) => (cursor > 0 ? s.evals[cursor - 1] : null));
  const after = useAnalysis((s) => (cursor > 0 ? s.evals[cursor] : null));
  const { coachVoice, coachErrorsOnly, coachDetails, set } = useSettings();
  const speaking = useSpeaking();
  const silent = useVoiceSilent();

  const move = cursor > 0 ? game.moves[cursor - 1] : null;
  const r = cursor > 0 ? review.moves[cursor - 1] : null;

  const comment = useMemo(
    () => (move && r && before && after ? coachComment({ move, prev: game.moves[cursor - 2], review: r, before, after }) : null),
    [game, cursor, move, r, before, after],
  );

  const why = useMemo(
    () =>
      move && r && before && after && comment?.isError && comment.betterSan
        ? explain({ move, prev: game.moves[cursor - 2], review: r, before, after })
        : null,
    [game, cursor, move, r, before, after, comment],
  );

  const autoSpeech = !inVariation && comment && coachVoice && (comment.isError || !coachErrorsOnly) ? comment.speech : null;
  useEffect(() => {
    if (!autoSpeech) return;
    const t = setTimeout(() => speak(autoSpeech), SPEAK_DELAY_MS);
    return () => {
      clearTimeout(t);
      stopSpeaking();
    };
  }, [autoSpeech, cursor, game]);

  if (game.moves.length === 0) return null;

  const showBetter = () => {
    const best = r!.bestMove!;
    goTo(cursor - 1);
    playMove(best.slice(0, 2), best.slice(2, 4), best[4]);
  };

  const showComment = !inVariation && move && r && comment;

  return (
    <section aria-label="Trener" className="flex shrink-0 gap-3 rounded-xl bg-panel p-3">
      <CoachAvatar speaking={speaking} mood={showComment ? (comment.isError ? 'worried' : 'happy') : 'neutral'} />
      <div className="min-h-[84px] min-w-0 flex-1 space-y-1.5 text-sm">
        <div className="flex min-h-7 items-center gap-2">
          {showComment ? (
            <>
              <ClassBadge cls={r.classification} size="md" />
              <span className="font-mono">
                {move.moveNumber}
                {move.color === 'w' ? '.' : '…'} {move.san}
              </span>
              <span className="truncate font-semibold" style={{ color: CLASS_META[r.classification].color }}>
                {CLASS_META[r.classification].label}
              </span>
            </>
          ) : (
            <span className="font-semibold">Trener</span>
          )}
          {voiceSupported && (
            <button
              onClick={() => {
                if (coachVoice) stopSpeaking();
                set({ coachVoice: !coachVoice });
              }}
              aria-pressed={coachVoice}
              aria-label="Głos trenera"
              title={coachVoice ? 'Wycisz trenera' : 'Włącz głos trenera'}
              className="ml-auto grid size-7 shrink-0 place-items-center rounded-md text-muted hover:bg-panel-2 hover:text-fg"
            >
              <SpeakerIcon on={coachVoice} />
            </button>
          )}
        </div>

        {showComment ? (
          <>
            <p className="relative rounded-lg bg-[#fbf9f4] px-3 py-2 font-semibold leading-snug text-[#2b2926] before:absolute before:-left-1.5 before:top-3 before:size-3 before:rotate-45 before:rounded-[2px] before:bg-[#fbf9f4]">
              {comment.text}
            </p>
            {comment.betterSan && (
              <p className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
                <ArrowKey color={playedArrowColor(r.classification)} label="zagrany" san={move.san} />
                <ArrowKey color={BETTER_ARROW} label="lepszy" san={comment.betterSan} />
                <span className="tabular-nums">
                  szanse {r.winBefore.toFixed(0)}% → {r.winAfter.toFixed(0)}%
                </span>
              </p>
            )}
            {r.classification !== 'book' && !comment.betterSan && (
              <p className="text-xs text-muted">
                Szanse {move.color === 'w' ? 'białych' : 'czarnych'}:{' '}
                <span className="tabular-nums text-fg">
                  {r.winBefore.toFixed(0)}% → {r.winAfter.toFixed(0)}%
                </span>
              </p>
            )}
            <div className="flex flex-wrap items-center gap-2 pt-0.5 text-xs">
              {comment.betterSan && (
                <button onClick={showBetter} className="btn-primary rounded-md px-2.5 py-1">
                  Pokaż {comment.betterSan}
                </button>
              )}
              {why && (
                <button
                  onClick={() => set({ coachDetails: !coachDetails })}
                  aria-expanded={coachDetails}
                  className="rounded-md bg-panel-2 px-2.5 py-1 hover:bg-line"
                >
                  {coachDetails ? 'Zwiń' : 'Dlaczego?'}
                </button>
              )}
              {voiceSupported && (
                <button
                  onClick={() => speak(why && coachDetails ? why.speech : comment.speech)}
                  className="rounded-md bg-panel-2 px-2.5 py-1 hover:bg-line"
                >
                  {why && coachDetails ? 'Przeczytaj' : 'Powtórz'}
                </button>
              )}
              {r.classification !== 'book' && <ExplainMove key={cursor} move={move} review={r} index={cursor - 1} />}
            </div>
            {why && coachDetails && (
              <div className="scroll-thin max-h-[min(24vh,320px)] overflow-y-auto border-t border-line pt-2">
                <WhyBetter
                  explanation={why}
                  fenBefore={move.fenBefore}
                  fenAfter={move.fenAfter}
                  playedSan={move.san}
                  onShowLine={(which) => (which === 'best' ? showLine(cursor - 1, why.bestLine) : showLine(cursor, why.replyLine))}
                />
              </div>
            )}
            {coachVoice && silent && (
              <p role="status" className="text-xs text-[#e3b341]">
                {window.location.protocol === 'app:'
                  ? 'Windows nie odtworzył głosu. Sprawdź głośność i wyjście dźwięku.'
                  : navigator.maxTouchPoints > 1 && window.innerWidth < 1024
                    ? 'Telefon nie odtworzył głosu. Sprawdź głośność i tryb cichy, potem stuknij „Przeczytaj”.'
                    : `Ta przeglądarka nie odtworzyła głosu. Otwórz aplikację w Chrome lub Edge: ${window.location.href}`}
              </p>
            )}
          </>
        ) : (
          <p className="leading-relaxed text-muted">
            {inVariation
              ? 'Sprawdzasz własny wariant. Wróć do partii, a skomentuję następny ruch.'
              : cursor === 0
                ? 'Przejdź do pierwszego ruchu, a powiem, co o nim sądzę.'
                : running
                  ? 'Zastanawiam się nad tym ruchem…'
                  : 'Uruchom analizę partii, żebym mógł skomentować ten ruch.'}
          </p>
        )}
      </div>
    </section>
  );
}

/** Legend entry for an arrow on the board. */
function ArrowKey({ color, label, san }: { color: string; label: string; san: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <svg viewBox="0 0 20 10" className="h-2.5 w-5" aria-hidden>
        <path d="M0 3.5h11V0l9 5-9 5V6.5H0z" fill={color} />
      </svg>
      {label} <span className="font-mono text-fg">{san}</span>
    </span>
  );
}

function SpeakerIcon({ on }: { on: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z" fill="currentColor" />
      {on ? <path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11" /> : <path d="M16 9.5l5 5M21 9.5l-5 5" />}
    </svg>
  );
}
