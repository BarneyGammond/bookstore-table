"use client";

import { keepPreviousData } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";

import { api } from "~/trpc/react";

export function AddBookForm({
  tableId,
  addedWorkIds,
}: {
  tableId: string;
  addedWorkIds: Set<string>;
}) {
  const utils = api.useUtils();
  const [query, setQuery] = useState("");
  const [submittedQuery, setSubmittedQuery] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Submit-driven search: the query only fires once the user submits, and
  // React Query's cache keeps repeat searches and revisits off the server.
  const search = api.book.searchOpenLibrary.useQuery(
    { q: submittedQuery ?? "" },
    {
      enabled: submittedQuery !== null,
      staleTime: 5 * 60 * 1000,
      placeholderData: keepPreviousData,
      retry: false,
    },
  );

  const addBook = api.book.addBook.useMutation({
    onSuccess: async () => {
      await utils.table.get.invalidate({ id: tableId });
      setError(null);
    },
    onError: (e) => setError(e.message),
  });

  const candidates = search.data ?? [];

  const handleSearch = (e: FormEvent) => {
    e.preventDefault();
    const q = query.trim();
    if (!q) return;
    setError(null);
    setSubmittedQuery(q);
  };

  return (
    <div className="flex flex-col gap-3">
      <form onSubmit={handleSearch} className="flex gap-2">
        <input
          type="text"
          placeholder="Search Open Library by title or author"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="flex-1 rounded border border-gray-300 px-3 py-2"
        />
        <button
          type="submit"
          disabled={!query.trim() || search.isFetching}
          className="rounded border border-gray-300 px-4 py-2 font-medium hover:bg-gray-50 disabled:opacity-50"
        >
          {search.isFetching ? "Searching..." : "Search"}
        </button>
      </form>

      {error && <p className="text-sm text-red-600">{error}</p>}
      {search.isError && (
        <p className="text-sm text-red-600">
          Search failed: {search.error.message}
        </p>
      )}

      {candidates.length > 0 && (
        <ul className="flex flex-col divide-y divide-gray-100 rounded border border-gray-200">
          {candidates.map((candidate) => {
            const added = addedWorkIds.has(candidate.workId);
            return (
              <li
                key={candidate.workId}
                className="flex items-center gap-3 px-3 py-2"
              >
                {candidate.coverUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={candidate.coverUrl}
                    alt=""
                    loading="lazy"
                    className="h-12 w-8 rounded bg-gray-100 object-cover"
                  />
                ) : (
                  <div className="h-12 w-8 rounded bg-gray-100" />
                )}
                <div className="flex-1">
                  <p className="font-medium">{candidate.title}</p>
                  <p className="text-sm text-gray-500">
                    {candidate.author}
                    {candidate.firstPublishYear !== null &&
                      ` · ${candidate.firstPublishYear}`}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={added || addBook.isPending}
                  onClick={() => addBook.mutate({ tableId, ...candidate })}
                  className="rounded border border-gray-300 px-3 py-1 text-sm font-medium hover:bg-gray-50 disabled:opacity-50"
                >
                  {added ? "Added" : addBook.isPending ? "Adding..." : "Add"}
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {submittedQuery !== null &&
        !search.isFetching &&
        !search.isError &&
        candidates.length === 0 && (
          <p className="text-sm text-gray-500">
            No results for &ldquo;{submittedQuery}&rdquo;.
          </p>
        )}
    </div>
  );
}
