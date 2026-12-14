"use client";

import Link from "next/link";
import { useState } from "react";

import { api } from "~/trpc/react";
import { formatDate } from "~/utils/dates";

export function TablesView() {
  const utils = api.useUtils();
  const [tables] = api.table.list.useSuspenseQuery();

  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [confirmingDelete, setConfirmingDelete] = useState<string | null>(null);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState("");

  const createTable = api.table.create.useMutation({
    onSuccess: async () => {
      await utils.table.list.invalidate();
      setName("");
      setError(null);
    },
    onError: (e) => setError(e.message),
  });

  const renameTable = api.table.rename.useMutation({
    onSuccess: async () => {
      await utils.table.list.invalidate();
      setRenamingId(null);
    },
  });

  const deleteTable = api.table.delete.useMutation({
    onSuccess: async () => {
      await utils.table.list.invalidate();
      setConfirmingDelete(null);
    },
  });

  return (
    <div className="flex flex-col gap-6">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (name.trim()) createTable.mutate({ name });
        }}
        className="flex gap-2"
      >
        <input
          type="text"
          placeholder="New table name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="flex-1 rounded border border-gray-300 px-3 py-2"
        />
        <button type="submit" disabled={createTable.isPending || !name.trim()}>
          {createTable.isPending ? "Creating..." : "Create"}
        </button>
      </form>
      {error && <p className="text-sm text-red-600">{error}</p>}

      {tables.length === 0 ? (
        <p>No tables yet. Create one above.</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {tables.map((table) => (
            <li
              key={table.id}
              className="flex items-center gap-3 rounded border border-gray-200 px-4 py-3"
            >
              {renamingId === table.id ? (
                <form
                  className="flex flex-1 gap-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (renameValue.trim())
                      renameTable.mutate({ id: table.id, name: renameValue });
                  }}
                >
                  <input
                    type="text"
                    autoFocus
                    value={renameValue}
                    onChange={(e) => setRenameValue(e.target.value)}
                    className="flex-1 rounded border border-gray-300 px-2 py-1"
                  />
                  <button type="submit" disabled={renameTable.isPending}>
                    Save
                  </button>
                  <button type="button" onClick={() => setRenamingId(null)}>
                    Cancel
                  </button>
                </form>
              ) : (
                <>
                  <Link
                    href={`/tables/${table.id}`}
                    className="flex-1 font-medium hover:underline"
                  >
                    {table.name}
                  </Link>
                  <span className="text-sm text-gray-500">
                    {table._count.books}{" "}
                    {table._count.books === 1 ? "book" : "books"}
                  </span>
                  <span className="text-sm text-gray-500">
                    {formatDate(table.createdAt)}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setRenamingId(table.id);
                      setRenameValue(table.name);
                    }}
                  >
                    Rename
                  </button>
                  {confirmingDelete === table.id ? (
                    <span className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => deleteTable.mutate({ id: table.id })}
                        className="text-red-600"
                      >
                        Confirm
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmingDelete(null)}
                      >
                        Cancel
                      </button>
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmingDelete(table.id)}
                    >
                      Delete
                    </button>
                  )}
                </>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
