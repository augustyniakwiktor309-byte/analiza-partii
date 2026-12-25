import { THEMES, type Phase, type Theme } from '../coach/explain';
import type { GameRecord } from './extract';

/** Games compared on each side of the trend ("last 10 vs the 10 before"). */
export const TREND_WINDOW = 10;
/** Fewer games than this say little about a habit. */
export const MIN_GAMES_FOR_ADVICE = 5;

export interface ProgressStats {
  /** Oldest first. */
  games: GameRecord[];
  recentAccuracy: number | null;
  /** Change against the previous window; null until both windows have at least 3 games. */
  accuracyTrend: number | null;
  errorsPerGame: number | null;
  themes: { theme: Theme; count: number; share: number }[];
  phases: { phase: Phase; moves: number; avgLoss: number; errorsPer100: number }[];
  openings: { name: string; games: number; accuracy: number; points: number; rated: number }[];
}

export function progressStats(records: GameRecord[]): ProgressStats {
  const games = [...records].sort((a, b) => (a.date ?? '').localeCompare(b.date ?? '') || a.addedAt - b.addedAt);
  const recent = games.slice(-TREND_WINDOW);
  const previous = games.slice(-2 * TREND_WINDOW, -TREND_WINDOW);
  const recentAccuracy = mean(recent.map((g) => g.accuracy));
  const previousAccuracy = previous.length >= 3 ? mean(previous.map((g) => g.accuracy)) : null;

  const counts = new Map<Theme, number>();
  for (const g of games) for (const [t, n] of Object.entries(g.themes)) counts.set(t as Theme, (counts.get(t as Theme) ?? 0) + n);
  const total = [...counts.values()].reduce((a, b) => a + b, 0);

  const phases = (['opening', 'middlegame', 'endgame'] as Phase[]).map((phase) => {
    const s = games.reduce(
      (a, g) => ({ moves: a.moves + g.phases[phase].moves, loss: a.loss + g.phases[phase].loss, errors: a.errors + g.phases[phase].errors }),
      { moves: 0, loss: 0, errors: 0 },
    );
    return { phase, moves: s.moves, avgLoss: s.moves ? s.loss / s.moves : 0, errorsPer100: s.moves ? (100 * s.errors) / s.moves : 0 };
  });

  const byOpening = new Map<string, GameRecord[]>();
  for (const g of games) if (g.opening) byOpening.set(g.opening, [...(byOpening.get(g.opening) ?? []), g]);

  return {
    games,
    recentAccuracy,
    accuracyTrend: recentAccuracy !== null && previousAccuracy !== null ? recentAccuracy - previousAccuracy : null,
    errorsPerGame: mean(recent.map((g) => g.mistakes + g.blunders)),
    themes: [...counts].map(([theme, count]) => ({ theme, count, share: count / total })).sort((a, b) => b.count - a.count),
    phases,
    openings: [...byOpening]
      .map(([name, gs]) => {
        const rated = gs.filter((g) => g.outcome);
        return {
          name,
          games: gs.length,
          accuracy: mean(gs.map((g) => g.accuracy))!,
          points: rated.reduce((a, g) => a + (g.outcome === 'win' ? 1 : g.outcome === 'draw' ? 0.5 : 0), 0),
          rated: rated.length,
        };
      })
      .sort((a, b) => b.games - a.games || a.accuracy - b.accuracy),
  };
}

/** One thing to work on now, or null while there is too little data. */
export function mainAdvice(s: ProgressStats): { theme: Theme; text: string } | null {
  const top = s.themes[0];
  if (!top || s.games.length < MIN_GAMES_FOR_ADVICE) return null;
  return { theme: top.theme, text: THEMES[top.theme].tip };
}

const mean = (xs: number[]): number | null => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
