"use client";

import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  rectSortingStrategy,
  sortableKeyboardCoordinates,
  useSortable,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";

import { AddBookForm } from "~/app/_components/add-book-form";
import { api, type RouterOutputs } from "~/trpc/react";
import { formatDate } from "~/utils/dates";

type Book = RouterOutputs["table"]["get"]["books"][number];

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
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const reorder = api.book.reorder.useMutation();

  const onDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    const oldIndex = table.books.findIndex((book) => book.id === active.id);
    const newIndex = table.books.findIndex((book) => book.id === over.id);
    if (oldIndex < 0 || newIndex < 0) return;

    const reordered = arrayMove(table.books, oldIndex, newIndex);

    // Optimistic: write the cache first, then persist. On error, roll back
    // to the pre-drag snapshot and invalidate to catch any concurrent change.
    const previous = utils.table.get.getData({ id: tableId });
    utils.table.get.setData({ id: tableId }, { ...table, books: reordered });
    reorder.mutate(
      {
        tableId,
        orderedIds: reordered.map((book) => book.id),
      },
      {
        onError: () => {
          utils.table.get.setData({ id: tableId }, previous);
          void utils.table.get.invalidate({ id: tableId });
        },
      },
    );
  };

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
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragEnd={onDragEnd}
        >
          <SortableContext
            items={table.books.map((book) => book.id)}
            strategy={rectSortingStrategy}
          >
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4">
              {table.books.map((book, index) => (
                <SortableBookTile
                  key={book.id}
                  book={book}
                  index={index}
                  onRemove={() => removeBook.mutate({ id: book.id })}
                  removeDisabled={removeBook.isPending}
                />
              ))}
            </div>
          </SortableContext>
        </DndContext>
      )}
    </section>
  );
}

function SortableBookTile({
  book,
  index,
  onRemove,
  removeDisabled,
}: {
  book: Book;
  index: number;
  onRemove: () => void;
  removeDisabled: boolean;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: book.id });

  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      {...attributes}
      {...listeners}
      className={`flex touch-none flex-col gap-2 rounded-lg border border-gray-200 bg-white p-3 ${
        isDragging ? "z-10 opacity-50 shadow-lg" : "cursor-grab"
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <span className="text-xs text-gray-500">{index + 1}</span>
        <button
          type="button"
          disabled={removeDisabled}
          onClick={onRemove}
          onPointerDown={(e) => e.stopPropagation()}
          className="text-xs text-red-600 hover:underline disabled:opacity-50"
        >
          Remove
        </button>
      </div>
      {book.coverUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={book.coverUrl}
          alt={`Cover of ${book.title}`}
          loading="lazy"
          draggable={false}
          className="h-40 w-full rounded bg-gray-100 object-cover"
        />
      ) : (
        <div className="flex h-40 w-full items-center justify-center rounded bg-gray-100 text-xs text-gray-400">
          No cover
        </div>
      )}
      <div className="flex flex-col gap-0.5">
        <span className="text-sm font-medium leading-snug">{book.title}</span>
        <span className="text-xs text-gray-500">{book.author}</span>
        <span className="text-xs text-gray-400">
          Added {formatDate(book.createdAt)}
        </span>
      </div>
    </div>
  );
}
