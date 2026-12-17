"use client";

import { useCallback, useRef, useState } from "react";

import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
  type DropAnimationFunction,
} from "@dnd-kit/core";

import { AddBookForm } from "~/app/_components/add-book-form";
import { BookDialog } from "~/app/_components/book-dialog";
import {
  CELL_H,
  CELL_INNER_INSET,
  CELL_W,
  DROP_DURATION_MS,
  cellCollisionDetection,
  cellDroppableId,
  parseCellDroppableId,
} from "~/app/_components/grid/board";
import { BoardCell } from "~/app/_components/grid/board-cell";
import { TileFace } from "~/app/_components/grid/tile-face";
import { api } from "~/trpc/react";
import { cellKey, computeMove } from "~/server/api/routers/grid";

export function BookGrid({ tableId }: { tableId: string }) {
  const utils = api.useUtils();
  const [table] = api.table.get.useSuspenseQuery({ id: tableId });
  const removeBook = api.book.removeBook.useMutation({
    onSuccess: async () => {
      await utils.table.get.invalidate({ id: tableId });
    },
  });

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(KeyboardSensor),
  );

  const moveBook = api.book.moveBook.useMutation();

  // Details dialog: the selected book is derived from the table.get cache,
  // so it stays fresh without a second query.
  const [selectedBookId, setSelectedBookId] = useState<string | null>(null);
  const selectedBook = selectedBookId
    ? (table.books.find((book) => book.id === selectedBookId) ?? null)
    : null;
  const removeFromDialog = (bookId: string) => {
    setSelectedBookId(null);
    removeBook.mutate({ id: bookId });
  };

  // The floating drag preview is our state, not dnd-kit's isDragging: it is
  // cleared in the same synchronous block as the optimistic cache write, so
  // the grid never depends on when dnd-kit commits its drag cleanup.
  const [activeDragId, setActiveDragId] = useState<string | null>(null);
  // A drop waiting to land: set at drag end, committed once the overlay has
  // flown onto the destination cell. Keeping it in a ref (not state) means
  // the drop animation function and the race guards below always read the
  // latest value without re-render churn.
  const pendingDropRef = useRef<{
    id: string;
    col: number;
    row: number;
  } | null>(null);
  const activeBook = activeDragId
    ? (table.books.find((book) => book.id === activeDragId) ?? null)
    : null;

  const finishDrop = useCallback(() => {
    const target = pendingDropRef.current;
    pendingDropRef.current = null;
    setActiveDragId(null);
    if (!target) return;

    const current = utils.table.get.getData({ id: tableId });
    if (!current) return;

    // Same computation the server runs, so the optimistic state matches what
    // it will persist (occupied target = swap). Computed against the latest
    // cache, not a render snapshot.
    const plan = computeMove(current.books, target);
    if (plan.type === "noop") return;

    const movedById = new Map(plan.moves.map((move) => [move.id, move]));
    const books = current.books.map((book) => {
      const move = movedById.get(book.id);
      return move ? { ...book, col: move.col, row: move.row } : book;
    });

    // Optimistic: write the cache first, then persist. On error, roll back
    // to the pre-drop snapshot and invalidate to catch any concurrent change.
    const previous = current;
    utils.table.get.setData({ id: tableId }, { ...current, books });
    moveBook.mutate(
      { id: target.id, col: target.col, row: target.row },
      {
        onError: () => {
          utils.table.get.setData({ id: tableId }, previous);
          void utils.table.get.invalidate({ id: tableId });
        },
      },
    );
  }, [tableId, utils, moveBook]);

  const onDragStart = (event: DragStartEvent) => {
    // A previous drop may still be mid-flight; land it instantly.
    if (pendingDropRef.current) finishDrop();
    setActiveDragId(String(event.active.id));
  };

  const onDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over) {
      setActiveDragId(null);
      return;
    }
    const cell = parseCellDroppableId(String(over.id));
    if (!cell) {
      setActiveDragId(null);
      return;
    }

    const plan = computeMove(table.books, {
      id: String(active.id),
      col: cell.col,
      row: cell.row,
    });
    if (plan.type === "noop") {
      setActiveDragId(null);
      return;
    }

    // Keep the tile "in the air": the optimistic write happens in finishDrop,
    // after the overlay's fly-to-cell animation (see dropAnimation below).
    pendingDropRef.current = {
      id: String(active.id),
      col: cell.col,
      row: cell.row,
    };
  };

  const onDragCancel = () => {
    pendingDropRef.current = null;
    setActiveDragId(null);
  };

  // Flies the overlay from its drop position onto the destination cell, then
  // commits the move. dnd-kit keeps the overlay mounted until this promise
  // resolves, and the real tile renders at exactly the overlay's final
  // position, so the handoff is seamless. The built-in animation is unusable
  // here: it always flies back to the source cell.
  const dropAnimation: DropAnimationFunction = useCallback(
    async ({ dragOverlay, transform }) => {
      const target = pendingDropRef.current;
      if (!target) return;

      const destination = document.querySelector<HTMLElement>(
        `[data-cell="${cellDroppableId(target.col, target.row)}"]`,
      );
      if (!destination) {
        finishDrop();
        return;
      }

      // The overlay is anchored at the source tile and offset by its current
      // transform; convert the cell's landing point into that transform space.
      // visual_new = (visual_now - t_now) + t_final
      const cellRect = destination.getBoundingClientRect();
      const finalX =
        cellRect.left +
        CELL_INNER_INSET -
        (dragOverlay.rect.left - transform.x);
      const finalY =
        cellRect.top + CELL_INNER_INSET - (dragOverlay.rect.top - transform.y);

      const animation = dragOverlay.node.animate(
        [
          { transform: `translate3d(${transform.x}px, ${transform.y}px, 0)` },
          { transform: `translate3d(${finalX}px, ${finalY}px, 0)` },
        ],
        {
          duration: DROP_DURATION_MS,
          easing: "cubic-bezier(0.2, 0, 0, 1)",
          fill: "forwards",
        },
      );
      try {
        await animation.finished;
      } catch {
        // Cancelled (e.g. a new drag started) — land immediately below.
      }
      finishDrop();
    },
    [finishDrop],
  );

  const addedWorkIds = new Set(table.books.map((book) => book.workId));

  const cols = table.cols;
  const rows = table.rows;

  const bookByCell = new Map(
    table.books.map((book) => [cellKey(book), book] as const),
  );

  const cells: Array<{ col: number; row: number }> = [];
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      cells.push({ col, row });
    }
  }

  return (
    <section className="flex flex-col gap-6">
      <AddBookForm tableId={tableId} addedWorkIds={addedWorkIds} />

      <h2 className="text-xl font-semibold">Books ({table.books.length})</h2>

      {table.books.length === 0 ? (
        <p className="text-sm text-gray-500">
          No books yet. Search above to add the first one.
        </p>
      ) : null}

      <DndContext
        sensors={sensors}
        collisionDetection={cellCollisionDetection}
        onDragStart={onDragStart}
        onDragEnd={onDragEnd}
        onDragCancel={onDragCancel}
      >
        <div className="overflow-x-auto pb-2">
          <div
            className="grid"
            style={{
              width: cols * CELL_W,
              gridTemplateColumns: `repeat(${cols}, ${CELL_W}px)`,
              gridAutoRows: `${CELL_H}px`,
            }}
          >
            {cells.map(({ col, row }) => {
              const book = bookByCell.get(cellKey({ col, row }));
              return (
                <BoardCell
                  key={cellKey({ col, row })}
                  col={col}
                  row={row}
                  book={book}
                  isDragSource={book ? book.id === activeDragId : false}
                  removeDisabled={removeBook.isPending}
                  onRemove={
                    book
                      ? () => removeBook.mutate({ id: book.id })
                      : undefined
                  }
                  onOpen={book ? () => setSelectedBookId(book.id) : undefined}
                />
              );
            })}
          </div>
        </div>
        {/* Floating drag preview; the custom dropAnimation flies it onto
            the destination cell, then commits the optimistic move. */}
        <DragOverlay dropAnimation={dropAnimation}>
          {activeBook ? (
            <div className="flex h-full w-full flex-col gap-1 rounded-md bg-white shadow-lg ring-1 ring-black/5">
              <TileFace book={activeBook} />
            </div>
          ) : null}
        </DragOverlay>
      </DndContext>

      {selectedBook ? (
        <BookDialog
          book={selectedBook}
          removeDisabled={removeBook.isPending}
          onRemove={() => removeFromDialog(selectedBook.id)}
          onClose={() => setSelectedBookId(null)}
        />
      ) : null}
    </section>
  );
}
