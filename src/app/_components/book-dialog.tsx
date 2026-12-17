"use client";

import { useEffect, useRef } from "react";

import { type Book } from "~/app/_components/grid/board";

// Presentational details overlay on a native <dialog>: showModal() gives
// focus trapping, Esc and background inertness for free. The parent owns
// open/close state; the dialog reports Esc and backdrop clicks through
// onClose but never listens for `close` — React re-runs mount effects
// (StrictMode) and the cleanup's dialog.close() would otherwise loop back
// into onClose and instantly unmount the dialog.
export function BookDialog({
  book,
  onRemove,
  removeDisabled,
  onClose,
}: {
  book: Book;
  onRemove: () => void;
  removeDisabled: boolean;
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  // Latest onClose without re-running the mount effect on parent re-renders.
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    dialog.showModal();

    // Esc: keep the native close from firing (the parent unmounts us and
    // the cleanup below closes the dialog itself).
    const handleCancel = (e: Event) => {
      e.preventDefault();
      onCloseRef.current();
    };
    dialog.addEventListener("cancel", handleCancel);
    return () => {
      dialog.removeEventListener("cancel", handleCancel);
      if (dialog.open) dialog.close();
    };
  }, []);

  const handleBackdropClick = (e: React.MouseEvent<HTMLDialogElement>) => {
    // Clicks on the dialog's own padding area are backdrop clicks; content
    // clicks target child elements.
    if (e.target === dialogRef.current) onClose();
  };

  return (
    <dialog
      ref={dialogRef}
      onClick={handleBackdropClick}
      aria-labelledby="book-dialog-title"
      className="m-auto rounded-lg bg-white p-6 shadow-lg backdrop:bg-black/40"
    >
      <div className="flex w-72 flex-col gap-4">
        {book.coverUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={book.coverUrl}
            alt={`Cover of ${book.title}`}
            className="mx-auto max-h-64 rounded bg-gray-100 object-contain"
          />
        ) : (
          <div className="flex h-64 items-center justify-center rounded bg-gray-100 text-sm text-gray-400">
            No cover
          </div>
        )}

        <div>
          <h2 id="book-dialog-title" className="text-lg font-semibold">
            {book.title}
          </h2>
          <p className="text-sm text-gray-500">{book.author}</p>
          <p className="mt-1 text-xs text-gray-400">
            Added{" "}
            {new Date(book.createdAt).toLocaleDateString(undefined, {
              year: "numeric",
              month: "long",
              day: "numeric",
            })}
          </p>
        </div>

        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded border border-gray-300 px-3 py-1.5 text-sm font-medium hover:bg-gray-50"
          >
            Close
          </button>
          <button
            type="button"
            disabled={removeDisabled}
            onClick={onRemove}
            className="rounded border border-red-200 px-3 py-1.5 text-sm font-medium text-red-600 hover:bg-red-50 disabled:opacity-50"
          >
            {removeDisabled ? "Removing..." : "Remove"}
          </button>
        </div>
      </div>
    </dialog>
  );
}
