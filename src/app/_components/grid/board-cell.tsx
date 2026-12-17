"use client";

import { useDroppable } from "@dnd-kit/core";

import { cellDroppableId, type Book } from "~/app/_components/grid/board";
import { BookTile } from "~/app/_components/grid/book-tile";

export function BoardCell({
  col,
  row,
  book,
  isDragSource,
  onRemove,
  removeDisabled,
  onOpen,
}: {
  col: number;
  row: number;
  book?: Book;
  isDragSource: boolean;
  onRemove?: () => void;
  removeDisabled: boolean;
  onOpen?: () => void;
}) {
  const { setNodeRef, isOver } = useDroppable({
    id: cellDroppableId(col, row),
  });

  return (
    <div
      ref={setNodeRef}
      data-cell={cellDroppableId(col, row)}
      style={{ gridColumn: col + 1, gridRow: row + 1 }}
      className={`rounded-lg border border-dashed p-1 ${
        isOver ? "border-blue-400 bg-blue-50" : "border-gray-200"
      }`}
    >
      {book ? (
        <BookTile
          book={book}
          isDragSource={isDragSource}
          onRemove={onRemove}
          removeDisabled={removeDisabled}
          onOpen={onOpen}
        />
      ) : null}
    </div>
  );
}
