import { useMemo, useState, type CSSProperties } from 'react';
import { Chessboard, defaultAlphaNotationStyle, defaultArrowOptions, defaultNumericNotationStyle, type Arrow } from 'react-chessboard';
import { Chess, type Square } from 'chess.js';
import { currentFen, lastMove, useGameStore } from '../../state/store';
import { PIECES } from './pieces';
import { PromotionPicker } from './PromotionPicker';
import { ClassBadge } from '../moves/ClassBadge';
import type { Classification } from '../../analysis/classify';

const NOTATION_SIZE = 'clamp(8px, 1.1vw, 14px)';
const ARROWS = { ...defaultArrowOptions, opacity: 0.88 };
const DARK = '#6f9553';
const LIGHT = '#edeed5';
const LAST_MOVE = 'rgba(250, 222, 60, 0.5)';
const HINT = 'rgba(70, 150, 240, 0.6)';
const SELECTED = 'rgba(250, 222, 60, 0.62)';

interface Props {
  arrows?: Arrow[];
  /** Classification icon drawn in the corner of a square (the last move's destination). */
  badge?: { square: string; cls: Classification } | null;
}

/** The analysis board: shows the position from the game store. */
export function Board(props: Props) {
  const fen = useGameStore(currentFen);
  const last = useGameStore(lastMove);
  const orientation = useGameStore((s) => s.orientation);
  const playMove = useGameStore((s) => s.playMove);
  return <PlayBoard id="analysis-board" fen={fen} last={last} orientation={orientation} onMove={playMove} {...props} />;
}

interface PlayBoardProps extends Props {
  id: string;
  fen: string;
  last: { from: string; to: string } | null;
  orientation: 'white' | 'black';
  /** Called with a legal move; returns false to refuse it. */
  onMove: (from: string, to: string, promotion?: string) => boolean;
  /** Square to point out (a hint). */
  hint?: string | null;
}

/** Board with legal-move input (drag or click) and promotion choice, for any position. */
export function PlayBoard({ id, fen, last, orientation, onMove: playMove, hint, arrows = [], badge }: PlayBoardProps) {
  const [selected, setSelected] = useState<string | null>(null);
  const [pendingPromo, setPendingPromo] = useState<{ from: string; to: string; color: 'w' | 'b' } | null>(null);

  const chess = useMemo(() => new Chess(fen), [fen]);
  const targets = useMemo(
    () => (selected ? chess.moves({ square: selected as Square, verbose: true }).map((m) => m.to) : []),
    [chess, selected],
  );

  const tryMove = (from: string, to: string): boolean => {
    const legal = chess.moves({ square: from as Square, verbose: true }).filter((m) => m.to === to);
    if (legal.length === 0) return false;
    setSelected(null);
    if (legal.some((m) => m.promotion)) {
      setPendingPromo({ from, to, color: chess.turn() });
      return false; // piece snaps back until a promotion piece is chosen
    }
    return playMove(from, to);
  };

  const squareStyles: Record<string, CSSProperties> = {};
  if (last) {
    squareStyles[last.from] = { background: LAST_MOVE };
    squareStyles[last.to] = { background: LAST_MOVE };
  }
  if (hint) squareStyles[hint] = { background: HINT };
  if (selected) squareStyles[selected] = { background: SELECTED };
  for (const t of targets) {
    const occupied = chess.get(t as Square);
    squareStyles[t] = {
      ...squareStyles[t],
      backgroundImage: occupied
        ? 'radial-gradient(circle, transparent 62%, rgba(0,0,0,0.28) 64%)'
        : 'radial-gradient(circle, rgba(0,0,0,0.25) 22%, transparent 24%)',
    };
  }

  const onSquareClick = ({ square, piece }: { square: string; piece: { pieceType: string } | null }) => {
    if (selected && selected !== square && tryMove(selected, square)) return;
    const own = piece && piece.pieceType[0] === chess.turn();
    setSelected(own && selected !== square ? square : null);
  };

  return (
    <div className="relative isolate w-full">
      <Chessboard
        options={{
          id,
          position: fen,
          boardOrientation: orientation,
          squareStyles,
          arrows,
          alphaNotationStyle: { ...defaultAlphaNotationStyle, fontSize: NOTATION_SIZE },
          numericNotationStyle: { ...defaultNumericNotationStyle, fontSize: NOTATION_SIZE },
          arrowOptions: ARROWS,
          allowDrawingArrows: true,
          clearArrowsOnPositionChange: true,
          animationDurationInMs: 150,
          pieces: PIECES,
          darkSquareStyle: { backgroundColor: DARK },
          lightSquareStyle: { backgroundColor: LIGHT },
          darkSquareNotationStyle: { color: LIGHT, fontWeight: 800 },
          lightSquareNotationStyle: { color: DARK, fontWeight: 800 },
          boardStyle: { borderRadius: '6px', overflow: 'hidden', boxShadow: '0 2px 10px rgba(0,0,0,0.3)' },
          canDragPiece: ({ piece }) => piece.pieceType[0] === chess.turn(),
          onPieceDrop: ({ sourceSquare, targetSquare }) =>
            targetSquare ? tryMove(sourceSquare, targetSquare) : false,
          onPieceDrag: ({ square }) => setSelected(square),
          onSquareClick,
        }}
      />
      {badge && (
        <div className="pointer-events-none absolute inset-0 z-[5]" aria-hidden>
          <ClassBadge cls={badge.cls} size="lg" className="absolute -translate-x-[70%] -translate-y-[30%]" {...squareCorner(badge.square, orientation)} />
        </div>
      )}
      {pendingPromo && (
        <PromotionPicker
          color={pendingPromo.color}
          onPick={(p) => {
            playMove(pendingPromo.from, pendingPromo.to, p);
            setPendingPromo(null);
          }}
          onCancel={() => setPendingPromo(null)}
        />
      )}
    </div>
  );
}

/** Top-right corner of a square, as CSS percentages of the board. */
function squareCorner(square: string, orientation: 'white' | 'black'): { style: CSSProperties } {
  const file = square.charCodeAt(0) - 97;
  const rank = Number(square[1]);
  const col = orientation === 'white' ? file : 7 - file;
  const row = orientation === 'white' ? 8 - rank : rank - 1;
  return { style: { left: `${((col + 1) / 8) * 100}%`, top: `${(row / 8) * 100}%` } };
}
