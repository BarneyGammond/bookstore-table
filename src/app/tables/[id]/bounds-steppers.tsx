"use client";

import { useEffect, useState } from "react";

import { api } from "~/trpc/react";
import { MAX_SIZE, MIN_SIZE } from "~/server/api/routers/grid";
import { useDebouncedCallback } from "~/utils/use-debounced-callback";

const DEBOUNCE_MS = 400;

// One axis of the board: a labeled number input that debounces its commits
// and shows its own error or clamp note, so shrinking columns never blames
// rows.
function Stepper({
  id,
  label,
  value,
  isPending,
  error,
  note,
  onCommit,
}: {
  id: string;
  label: string;
  value: number;
  isPending: boolean;
  error: string | null;
  note: string | null;
  onCommit: (value: number) => void;
}) {
  const [draft, setDraft] = useState(String(value));
  const scheduleCommit = useDebouncedCallback(onCommit, DEBOUNCE_MS);

  // Follow the committed value (success invalidation, a clamp, another
  // client). If the user is mid-edit on a rejected value, the cache value
  // never changes and their draft survives.
  useEffect(() => {
    setDraft(String(value));
  }, [value]);

  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-sm text-gray-600">
        {label}
      </label>
      <input
        id={id}
        type="number"
        min={MIN_SIZE}
        max={MAX_SIZE}
        value={draft}
        disabled={isPending}
        onChange={(event) => {
          setDraft(event.target.value);
          const parsed = Number(event.target.value);
          if (
            Number.isInteger(parsed) &&
            parsed >= MIN_SIZE &&
            parsed <= MAX_SIZE
          ) {
            scheduleCommit(parsed);
          }
        }}
        className="w-20 rounded-md border border-gray-300 bg-white px-2 py-1 text-sm disabled:opacity-50"
      />
      {error ? (
        <p className="text-xs text-red-600" role="alert">
          {error}
        </p>
      ) : null}
      {note ? <p className="text-xs text-gray-500">{note}</p> : null}
    </div>
  );
}

export function BoundsSteppers({ tableId }: { tableId: string }) {
  const utils = api.useUtils();
  // Read through the cache rather than taking dims as props: a prop from the
  // server render would go stale after setCols/setRows invalidate table.get,
  // leaving the steppers showing old values while the board has moved on.
  // The page prefetches and hydrates table.get, so this hits the cache.
  const [table] = api.table.get.useSuspenseQuery({ id: tableId });

  const [colsNote, setColsNote] = useState<string | null>(null);
  const [rowsNote, setRowsNote] = useState<string | null>(null);

  const clampNote = (
    requested: number,
    applied: number,
    axis: "column" | "row",
    bookCoords: number[],
  ): string | null => {
    if (applied === requested) return null;
    // The server clamps to the smallest count that still contains every
    // book; name the book that forced it.
    const maxBook = Math.max(...bookCoords);
    return `Closest valid value is ${applied} — a book sits at ${axis} ${maxBook}.`;
  };

  const invalidate = async () => {
    await utils.table.get.invalidate({ id: tableId });
  };
  const setCols = api.table.setCols.useMutation({ onSuccess: invalidate });
  const setRows = api.table.setRows.useMutation({ onSuccess: invalidate });

  return (
    <div className="flex items-end gap-3">
      <Stepper
        id="table-cols"
        label="Columns"
        value={table.cols}
        isPending={setCols.isPending}
        error={setCols.error?.message ?? null}
        note={colsNote}
        onCommit={(cols) => {
          setColsNote(null);
          setCols.mutate(
            { id: tableId, cols },
            {
              onSuccess: (updated) => {
                setColsNote(
                  clampNote(
                    cols,
                    updated.cols,
                    "column",
                    table.books.map((book) => book.col),
                  ),
                );
              },
            },
          );
        }}
      />
      <Stepper
        id="table-rows"
        label="Rows"
        value={table.rows}
        isPending={setRows.isPending}
        error={setRows.error?.message ?? null}
        note={rowsNote}
        onCommit={(rows) => {
          setRowsNote(null);
          setRows.mutate(
            { id: tableId, rows },
            {
              onSuccess: (updated) => {
                setRowsNote(
                  clampNote(
                    rows,
                    updated.rows,
                    "row",
                    table.books.map((book) => book.row),
                  ),
                );
              },
            },
          );
        }}
      />
    </div>
  );
}
