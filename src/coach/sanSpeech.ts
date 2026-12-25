const PIECE: Record<string, string> = { K: 'król', Q: 'hetman', R: 'wieża', B: 'goniec', N: 'skoczek' };
const PROMOTION: Record<string, string> = { Q: 'hetmana', R: 'wieżę', B: 'gońca', N: 'skoczka' };

const SAN = /^([KQRBN])?([a-h])?([1-8])?(x)?([a-h][1-8])(?:=([QRBN]))?([+#])?$/;

/** SAN → words a Polish voice can read: "Nxe5+" → "skoczek bije na e5 z szachem". */
export function sanToSpeech(san: string): string {
  const castle = /^O-O(-O)?([+#])?$/.exec(san);
  if (castle) return (castle[1] ? 'długa roszada' : 'krótka roszada') + suffix(castle[2]);
  const m = SAN.exec(san);
  if (!m) return san;
  const [, piece, file, rank, takes, to, promo, check] = m;
  const name = piece ? PIECE[piece] : 'pion';
  // For a pawn the file is part of every capture ("exd5"), so it's not worth reading out.
  const from = piece && (file || rank) ? ` z ${file ?? ''}${rank ?? ''}` : '';
  return `${name}${from} ${takes ? 'bije na' : 'na'} ${to}${promo ? ` z promocją na ${PROMOTION[promo]}` : ''}${suffix(check)}`;
}

function suffix(check?: string): string {
  return check === '#' ? ' i mat' : check === '+' ? ' z szachem' : '';
}
