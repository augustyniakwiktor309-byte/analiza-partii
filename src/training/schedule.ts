/**
 * Spaced repetition (Leitner boxes). A position solved on the first try moves up a box and comes back
 * after a longer break; a failed one goes back to the first box and returns the next day.
 */
export const INTERVALS_DAYS = [1, 3, 7, 16, 35, 90];
/** From this box on (solved at least 3 times in a row) a position counts as learned. */
export const LEARNED_BOX = 3;
const DAY = 24 * 60 * 60 * 1000;

export interface Schedule {
  box: number;
  /** Timestamp from which the card is due. */
  due: number;
  attempts: number;
  solved: number;
}

export const newSchedule = (now: number): Schedule => ({ box: 0, due: now, attempts: 0, solved: 0 });

export function reschedule<T extends Schedule>(card: T, firstTry: boolean, now: number): T {
  const box = firstTry ? Math.min(card.box + 1, INTERVALS_DAYS.length - 1) : 0;
  return {
    ...card,
    box,
    due: startOfDay(now) + INTERVALS_DAYS[box] * DAY,
    attempts: card.attempts + 1,
    solved: card.solved + (firstTry ? 1 : 0),
  };
}

/** Due from midnight, so a card solved in the evening is ready the whole day it comes back. */
function startOfDay(t: number): number {
  const d = new Date(t);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

/** Due cards: most overdue first, new ones by how much they cost. */
export function dueCards<T extends Schedule & { winBefore: number; winAfter: number }>(cards: T[], now: number): T[] {
  return cards
    .filter((c) => c.due <= now)
    .sort((a, b) => Number(a.attempts === 0) - Number(b.attempts === 0) || (a.attempts ? a.due - b.due : b.winBefore - b.winAfter - (a.winBefore - a.winAfter)));
}
