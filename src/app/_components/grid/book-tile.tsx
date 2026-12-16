"use client";

import { useDraggable } from "@dnd-kit/core";

import { type Book } from "~/app/_components/grid/board";
import { TileFace } from "~/app/_components/grid/tile-face";

export function BookTile({
  book,
  isDragSource,
  onRemove,
  removeDisabled,
}: {
  book: Book;
  isDragSource: boolean;
  onRemove?: () => void;
  removeDisabled: boolean;
}) {
  const { attributes, listeners, setNodeRef } = useDraggable({ id: book.id });

  // The source tile stays mounted (dnd-kit measures it) but is hidden while
  // its overlay copy follows the pointer; the cell shows as empty.
  return (
    <div
      ref={setNodeRef}
      {...attributes}
      {...listeners}
      className={`relative flex h-full touch-none flex-col gap-1 rounded-md bg-white ${
        isDragSource ? "invisible" : "cursor-grab"
      }`}
    >
      <TileFace book={book} />
      {onRemove ? (
        <button
          type="button"
          disabled={removeDisabled}
          onClick={onRemove}
          onPointerDown={(e) => e.stopPropagation()}
          className="absolute top-1 right-1 rounded bg-white/90 px-1 text-xs leading-4 text-red-600 shadow-sm hover:bg-white disabled:opacity-50"
          aria-label={`Remove ${book.title}`}
        >
          ×
        </button>
      ) : null}
    </div>
  );
}
