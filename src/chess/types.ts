export type Color = 'w' | 'b';

/** One half-move (ply) of a game, with the positions before and after it. */
export interface GameMove {
  /** 1-based ply index: fens[ply] is the position after this move. */
  ply: number;
  /** Full-move number as shown in notation (1. e4 e5 → both are 1). */
  moveNumber: number;
  color: Color;
  san: string;
  /** Long algebraic notation, e.g. "e2e4", "e7e8q" (UCI format). */
  uci: string;
  from: string;
  to: string;
  piece: string;
  captured?: string;
  promotion?: string;
  fenBefore: string;
  fenAfter: string;
}

export interface ParsedGame {
  headers: Record<string, string>;
  startFen: string;
  moves: GameMove[];
  /** fens[0] = start position, fens[i] = position after move i (length = moves.length + 1). */
  fens: string[];
}

export interface Opening {
  eco: string;
  name: string;
  /** Last ply that matched a book position (0 = start position). */
  ply: number;
}
