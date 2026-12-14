"use client";

import { AddBookForm } from "~/app/_components/add-book-form";
import { api } from "~/trpc/react";
import { formatDate } from "~/utils/dates";

export function BookTable({ tableId }: { tableId: string }) {
  const utils = api.useUtils();
  const [table] = api.table.get.useSuspenseQuery({ id: tableId });
  const removeBook = api.book.removeBook.useMutation({
    onSuccess: async () => {
      await utils.table.get.invalidate({ id: tableId });
    },
  });

  const addedWorkIds = new Set(table.books.map((book) => book.workId));

  return (
    <section className="flex flex-col gap-6">
      <AddBookForm tableId={tableId} addedWorkIds={addedWorkIds} />

      <h2 className="text-xl font-semibold">Books ({table.books.length})</h2>

      {table.books.length === 0 ? (
        <p className="text-sm text-gray-500">
          No books yet. Search above to add the first one.
        </p>
      ) : (
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-gray-200 text-xs tracking-wide text-gray-500 uppercase">
              <th className="py-2 pr-2">#</th>
              <th className="py-2 pr-2">Cover</th>
              <th className="py-2 pr-2">Title</th>
              <th className="py-2 pr-2">Author</th>
              <th className="py-2 pr-2">Added</th>
              <th className="py-2" />
            </tr>
          </thead>
          <tbody>
            {table.books.map((book, index) => (
              <tr key={book.id} className="border-b border-gray-100">
                <td className="py-2 pr-2 text-gray-500">{index + 1}</td>
                <td className="py-2 pr-2">
                  {book.coverUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={book.coverUrl}
                      alt={`Cover of ${book.title}`}
                      loading="lazy"
                      className="h-16 w-11 rounded bg-gray-100 object-cover"
                    />
                  ) : (
                    <div className="flex h-16 w-11 items-center justify-center rounded bg-gray-100 text-[10px] text-gray-400">
                      No cover
                    </div>
                  )}
                </td>
                <td className="py-2 pr-2 font-medium">{book.title}</td>
                <td className="py-2 pr-2">{book.author}</td>
                <td className="py-2 pr-2 text-gray-500">
                  {formatDate(book.createdAt)}
                </td>
                <td className="py-2 text-right">
                  <button
                    type="button"
                    disabled={removeBook.isPending}
                    onClick={() => removeBook.mutate({ id: book.id })}
                    className="text-red-600 hover:underline disabled:opacity-50"
                  >
                    Remove
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
