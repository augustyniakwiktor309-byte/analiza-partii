import type { Classification } from './classify';

export interface ClassMeta {
  label: string;
  symbol: string;
  color: string;
  /** Show the icon in the move list (quiet classes are only shown on the board / in the comment). */
  inList: boolean;
}

export const CLASS_META: Record<Classification, ClassMeta> = {
  book: { label: 'Teoria', symbol: 'T', color: '#a88b6a', inList: true },
  brilliant: { label: 'Brilliant', symbol: '!!', color: '#1fb5ad', inList: true },
  great: { label: 'Świetny', symbol: '!', color: '#5b8fd9', inList: true },
  best: { label: 'Najlepszy', symbol: '★', color: '#62b35a', inList: false },
  excellent: { label: 'Doskonały', symbol: '✓', color: '#7fbf6a', inList: false },
  good: { label: 'Dobry', symbol: '✓', color: '#8fa38a', inList: false },
  inaccuracy: { label: 'Niedokładność', symbol: '?!', color: '#e3b341', inList: true },
  mistake: { label: 'Błąd', symbol: '?', color: '#e8893a', inList: true },
  blunder: { label: 'Poważny błąd', symbol: '??', color: '#dc4a40', inList: true },
};

/** The better move, drawn in green: on the board, in the legend and in the training. */
export const BETTER_ARROW = '#17803d';

/** Arrow of the played move when a better one is drawn in green: "good" is greenish itself, so it gets blue. */
export const playedArrowColor = (cls: Classification) => (cls === 'good' ? '#3f7fe0' : CLASS_META[cls].color);

/** Display order (best → worst) for summaries. */
export const CLASS_ORDER: Classification[] = [
  'brilliant',
  'great',
  'best',
  'excellent',
  'good',
  'book',
  'inaccuracy',
  'mistake',
  'blunder',
];
