import type { CSSProperties, JSX } from 'react';
import type { PieceRenderObject } from 'react-chessboard';

/**
 * Piece set drawn for this app: chunky, flat shapes with a soft shade on the right side.
 * Every piece is a stack of parts on a 100×100 canvas; `shade` lies inside its part's outline.
 */
interface Part {
  d: string;
  shade?: string;
}

const BASE: Part = {
  d: 'M21 87C21 80 25 76 31 76H69C75 76 79 80 79 87C79 90 77 92 74 92H26C23 92 21 90 21 87Z',
  shade: 'M62 76H69C75 76 79 80 79 87C79 90 77 92 74 92H60C65 88 65 80 62 76Z',
};
const FOOT: Part = {
  d: 'M41 50H59C59 64 65 69 70 77H30C35 69 41 64 41 50Z',
  shade: 'M52 50H59C59 64 65 69 70 77H58C57 68 53 62 52 50Z',
};
const collar = (y: number, half: number): Part => ({
  d: `M${50 - half + 4} ${y}H${50 + half - 4}A4.5 4.5 0 0 1 ${50 + half - 4} ${y + 9}H${50 - half + 4}A4.5 4.5 0 0 1 ${50 - half + 4} ${y}Z`,
  shade: `M${50 + half - 12} ${y}H${50 + half - 4}A4.5 4.5 0 0 1 ${50 + half - 4} ${y + 9}H${50 + half - 14}Z`,
});
const ball = (x: number, y: number, r: number): Part => ({
  d: `M${x - r} ${y}A${r} ${r} 0 1 1 ${x + r} ${y}A${r} ${r} 0 1 1 ${x - r} ${y}Z`,
  shade: `M${x + r * 0.35} ${y - r * 0.93}A${r} ${r} 0 0 1 ${x + r * 0.1} ${y + r}A${r * 1.25} ${r * 1.25} 0 0 0 ${x + r * 0.35} ${y - r * 0.93}Z`,
});

const SHAPES: Record<string, { parts: Part[]; detail?: string; dots?: [number, number, number][] }> = {
  P: { parts: [FOOT, BASE, ball(50, 33, 15), collar(46, 18)] },
  R: {
    parts: [
      { d: 'M34 40H66L70 78H30Z', shade: 'M56 40H66L70 78H58Z' },
      BASE,
      {
        d: 'M26 19C26 17 27 16 29 16H36C38 16 39 17 39 19V24H45V19C45 17 46 16 48 16H52C54 16 55 17 55 19V24H61V19C61 17 62 16 64 16H71C73 16 74 17 74 19V36C74 41 71 44 66 44H34C29 44 26 41 26 36Z',
        shade: 'M64 16H71C73 16 74 17 74 19V36C74 41 71 44 66 44H56C62 40 64 34 64 28Z',
      },
    ],
  },
  N: {
    parts: [
      {
        d: 'M31 78C31 65 46 60 47 48C41 53 36 53 31 58C25 63 16 58 18 49C20 41 27 37 30 28C32 22 33 17 33 9C39 10 44 13 47 17C68 17 79 37 75 78Z',
        shade: 'M47 17C68 17 79 37 75 78H61C67 52 63 30 47 17Z',
      },
      BASE,
    ],
    dots: [
      [38, 31, 3.4],
      [24.5, 50.5, 1.9],
    ],
  },
  B: {
    parts: [
      FOOT,
      BASE,
      ball(50, 14, 6),
      {
        d: 'M50 19C64 27 72 41 64 54H36C28 41 36 27 50 19Z',
        shade: 'M50 19C64 27 72 41 64 54H54C61 42 58 29 50 19Z',
      },
      collar(52, 19),
    ],
    detail: 'M55 29L47 41',
  },
  Q: {
    parts: [
      { d: 'M33 66H67L70 78H30Z', shade: 'M57 66H67L70 78H58Z' },
      BASE,
      {
        d: 'M16 32L31 47L33 24L44 43L50 19L56 43L67 24L69 47L84 32L73 66H27Z',
        shade: 'M67 24L69 47L84 32L73 66H60Z',
      },
      ball(16, 30, 5),
      ball(33, 21, 5),
      ball(50, 15, 5.5),
      ball(67, 21, 5),
      ball(84, 30, 5),
      collar(62, 24),
    ],
  },
  K: {
    parts: [
      { d: 'M33 66H67L70 78H30Z', shade: 'M57 66H67L70 78H58Z' },
      BASE,
      { d: 'M46 5H54V12H61V20H54V32H46V20H39V12H46Z' },
      {
        d: 'M50 34C58 23 82 26 80 45C79 55 72 59 70 66H30C28 59 21 55 20 45C18 26 42 23 50 34Z',
        shade: 'M66 28C75 29 81 35 80 45C79 55 72 59 70 66H59C66 55 71 42 66 28Z',
      },
      collar(62, 23),
    ],
    detail: 'M50 36V56',
  },
};

const COLORS = {
  w: { fill: '#fbf9f4', shade: '#d9d4c9', line: '#57524a', detail: '#57524a' },
  b: { fill: '#5d5955', shade: '#46423f', line: '#24211f', detail: '#cfcac1' },
};

export function Piece({ color, type, style, className }: { color: 'w' | 'b'; type: string; style?: CSSProperties; className?: string }) {
  const { parts, detail, dots } = SHAPES[type];
  const c = COLORS[color];
  return (
    <svg viewBox="0 0 100 100" className={className} style={style} strokeLinejoin="round" strokeLinecap="round" aria-hidden>
      {parts.map((p, i) => (
        <g key={i}>
          <path d={p.d} fill={c.fill} />
          {p.shade && <path d={p.shade} fill={c.shade} />}
          <path d={p.d} fill="none" stroke={c.line} strokeWidth={3} />
        </g>
      ))}
      {detail && <path d={detail} fill="none" stroke={c.detail} strokeWidth={3.5} />}
      {dots?.map(([x, y, r]) => <circle key={x} cx={x} cy={y} r={r} fill={c.detail} />)}
    </svg>
  );
}

/** For react-chessboard: { wP: …, bK: … }. */
export const PIECES: PieceRenderObject = Object.fromEntries(
  (['w', 'b'] as const).flatMap((color) =>
    Object.keys(SHAPES).map((type) => [
      color + type,
      (props?: { svgStyle?: CSSProperties }): JSX.Element => <Piece color={color} type={type} style={{ width: '100%', height: '100%', ...props?.svgStyle }} />,
    ]),
  ),
);
