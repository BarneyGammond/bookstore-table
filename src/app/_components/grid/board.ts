import {
  closestCenter,
  pointerWithin,
  rectIntersection,
  type CollisionDetection,
} from "@dnd-kit/core";

import type { RouterOutputs } from "~/trpc/react";

export type Book = RouterOutputs["table"]["get"]["books"][number];

// Fixed-size cells on a fixed-width logical grid: coordinates stay stable
// across breakpoints; small screens scroll the board instead of reflowing.
export const CELL_W = 96;
export const COVER_H = 136;
export const CELL_H = 184;
export const DROP_DURATION_MS = 200;
// Cell border (1px) + padding (4px): the inset where the in-grid tile sits.
export const CELL_INNER_INSET = 5;

export const CELL_ID_PREFIX = "cell-";
export const cellDroppableId = (col: number, row: number) =>
  `${CELL_ID_PREFIX}${col}-${row}`;
export const parseCellDroppableId = (id: string) => {
  const match = new RegExp(`^${CELL_ID_PREFIX}(\\d+)-(\\d+)$`).exec(id);
  return match ? { col: Number(match[1]), row: Number(match[2]) } : null;
};

// Cells are the only drop targets: whole-cell drops, never tile-vs-tile.
// Pointer hits win; keyboard and edge cases fall back to intersecting, then
// closest, cell.
export const cellCollisionDetection: CollisionDetection = (args) => {
  const cellContainers = args.droppableContainers.filter((container) =>
    String(container.id).startsWith(CELL_ID_PREFIX),
  );
  const pointerHits = pointerWithin(args).filter((collision) =>
    String(collision.id).startsWith(CELL_ID_PREFIX),
  );
  if (pointerHits.length > 0) return pointerHits;

  const intersections = rectIntersection({
    ...args,
    droppableContainers: cellContainers,
  });
  if (intersections.length > 0) return intersections;
  return closestCenter({ ...args, droppableContainers: cellContainers });
};
