"use client";

import { COVER_H, type Book } from "~/app/_components/grid/board";

// Cover and text, shared by the in-grid tile and the drag overlay copy.
export function TileFace({ book }: { book: Book }) {
  return (
    <>
      {book.coverUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={book.coverUrl}
          alt={`Cover of ${book.title}`}
          loading="lazy"
          draggable={false}
          style={{ height: COVER_H }}
          className="w-full rounded bg-gray-100 object-contain"
        />
      ) : (
        <div
          style={{ height: COVER_H }}
          className="flex w-full items-center justify-center rounded bg-gray-100 text-xs text-gray-400"
        >
          No cover
        </div>
      )}
      <div className="flex flex-col">
        <span className="truncate text-xs leading-tight font-medium">
          {book.title}
        </span>
        <span className="truncate text-[10px] leading-tight text-gray-500">
          {book.author}
        </span>
      </div>
    </>
  );
}
