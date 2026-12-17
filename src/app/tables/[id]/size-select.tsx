"use client";

import { api } from "~/trpc/react";
import { MIN_SIZE, MAX_SIZE } from "~/server/api/routers/grid";

const SIZE_OPTIONS = [4, 6, 8, 10, 12, 16, 20, 24].filter(
  (size) => size >= MIN_SIZE && size <= MAX_SIZE,
);

export function SizeSelect({ tableId }: { tableId: string }) {
  const utils = api.useUtils();
  // Read through the cache rather than taking `size` as a prop: a prop from
  // the server render would go stale after setSize invalidates table.get,
  // leaving the select showing the old value while the board has moved on.
  // The page prefetches and hydrates table.get, so this hits the cache.
  const [table] = api.table.get.useSuspenseQuery({ id: tableId });
  const size = table.size;
  const setSize = api.table.setSize.useMutation({
    onSuccess: async () => {
      await utils.table.get.invalidate({ id: tableId });
    },
  });

  return (
    <div className="flex items-center gap-2">
      <label htmlFor="table-size" className="text-sm text-gray-600">
        Size
      </label>
      <select
        id="table-size"
        value={size}
        disabled={setSize.isPending}
        onChange={(event) =>
          setSize.mutate({ id: tableId, size: Number(event.target.value) })
        }
        className="rounded-md border border-gray-300 bg-white px-2 py-1 text-sm disabled:opacity-50"
      >
        {SIZE_OPTIONS.includes(size) ? null : (
          <option value={size}>{size}</option>
        )}
        {SIZE_OPTIONS.map((option) => (
          <option key={option} value={option}>
            {option} × {option}
          </option>
        ))}
      </select>
      {setSize.error ? (
        <p className="text-sm text-red-600" role="alert">
          {setSize.error.message}
        </p>
      ) : null}
    </div>
  );
}
