export const GRID_COLS = 12;
export const MAX_ROW = 1000;

export type Cell = { col: number; row: number };

export type BookLike = {
  id: string;
  col: number;
  row: number;
};

export type BookMove = { id: string; col: number; row: number };

export type MovePlan = {
  type: "noop" | "move" | "swap";
  moves: BookMove[];
};

export const cellKey = ({ col, row }: Cell): string => `${col},${row}`;

/**
 * First unoccupied cell, scanning row-major from (0, 0). Assumes the board
 * never fills up (MAX_ROW ceiling is enforced at the input boundary).
 */
export function firstFreeCell(occupied: ReadonlySet<string>): Cell {
  for (let row = 0; row <= MAX_ROW; row++) {
    for (let col = 0; col < GRID_COLS; col++) {
      const key = cellKey({ col, row });
      if (!occupied.has(key)) return { col, row };
    }
  }
  throw new Error("Board is full");
}

/**
 * Pure move computation shared by the server (source of truth) and the client
 * (optimistic preview). Dropping a book on an occupied cell swaps the two.
 */
export function computeMove(
  books: readonly BookLike[],
  target: { id: string; col: number; row: number },
): MovePlan {
  const mover = books.find((book) => book.id === target.id);
  if (!mover) return { type: "noop", moves: [] };
  if (mover.col === target.col && mover.row === target.row) {
    return { type: "noop", moves: [] };
  }

  const occupant = books.find(
    (book) =>
      book.id !== target.id &&
      book.col === target.col &&
      book.row === target.row,
  );
  if (!occupant) {
    return {
      type: "move",
      moves: [{ id: mover.id, col: target.col, row: target.row }],
    };
  }

  return {
    type: "swap",
    moves: [
      { id: mover.id, col: target.col, row: target.row },
      { id: occupant.id, col: mover.col, row: mover.row },
    ],
  };
}
