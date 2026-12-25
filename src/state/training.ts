import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { Color, ParsedGame } from '../chess/types';
import { gameId, type Card, type GameRecord } from '../training/extract';
import { reschedule } from '../training/schedule';

export type Side = Color | 'none';

interface TrainingState {
  games: Record<string, GameRecord>;
  cards: Record<string, Card>;
  /** The user's own nicknames (lower case), so the side is recognised in later games. */
  nicks: string[];
  /** Explicit answers to "which side did you play?", by game id. */
  sides: Record<string, Side>;

  addNick: (nick: string) => void;
  setSide: (game: ParsedGame, side: Side) => void;
  record: (record: GameRecord, cards: Card[]) => void;
  answer: (cardId: string, firstTry: boolean) => void;
  removeGame: (id: string) => void;
  clear: () => void;
}

const STORAGE_KEY = 'chess-review-training';

/** Saved in localStorage: stays on this computer. */
export const useTraining = create<TrainingState>()(
  persist(
    (set) => ({
      games: {},
      cards: {},
      nicks: [],
      sides: {},

      addNick: (nick) => set((s) => ({ nicks: addTo(s.nicks, nick) })),

      setSide: (game, side) =>
        set((s) => {
          const id = gameId(game);
          const { White, Black } = game.headers;
          const mine = side === 'w' ? White : side === 'b' ? Black : undefined;
          const others = [side === 'w' ? undefined : White, side === 'b' ? undefined : Black].map((n) => n?.toLowerCase());
          let nicks = s.nicks.filter((n) => !others.includes(n));
          if (isNick(mine)) nicks = addTo(nicks, mine);
          return { nicks, sides: { ...s.sides, [id]: side }, ...without(s, id) };
        }),

      record: (record, cards) =>
        set((s) => {
          const rest = without(s, record.id);
          const next = { ...rest.cards };
          for (const c of cards) {
            const old = s.cards[c.id]; // analysed again: keep what has been learned
            next[c.id] = old ? { ...c, box: old.box, due: old.due, attempts: old.attempts, solved: old.solved } : c;
          }
          return { games: { ...rest.games, [record.id]: { ...record, addedAt: s.games[record.id]?.addedAt ?? record.addedAt } }, cards: next };
        }),

      answer: (cardId, firstTry) =>
        set((s) => (s.cards[cardId] ? { cards: { ...s.cards, [cardId]: reschedule(s.cards[cardId], firstTry, Date.now()) } } : s)),

      removeGame: (id) => set((s) => ({ ...without(s, id), sides: { ...s.sides, [id]: 'none' } })),

      clear: () => set({ games: {}, cards: {}, sides: {}, nicks: [] }),
    }),
    { name: STORAGE_KEY, version: 1 },
  ),
);

// Another tab saved something: take it over, so that this tab doesn't later overwrite it with old data.
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key === STORAGE_KEY && e.newValue) void useTraining.persist.rehydrate();
  });
}

/** Which side the user played: their answer, else a known nickname, else null (not known yet). */
export function sideOf(s: Pick<TrainingState, 'nicks' | 'sides'>, game: ParsedGame): Side | null {
  const answer = s.sides[gameId(game)];
  if (answer) return answer;
  if (s.nicks.includes(game.headers.White?.toLowerCase() ?? '')) return 'w';
  if (s.nicks.includes(game.headers.Black?.toLowerCase() ?? '')) return 'b';
  return null;
}

function without(s: Pick<TrainingState, 'games' | 'cards'>, id: string) {
  const games = { ...s.games };
  delete games[id];
  return { games, cards: Object.fromEntries(Object.entries(s.cards).filter(([, c]) => c.gameId !== id)) };
}

const isNick = (n?: string): n is string => !!n && n !== '?' && !/^(white|black|białe|czarne)$/i.test(n);
const addTo = (nicks: string[], nick: string) => (nicks.includes(nick.toLowerCase()) ? nicks : [...nicks, nick.toLowerCase()]);
