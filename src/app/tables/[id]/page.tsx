import Link from "next/link";
import { notFound } from "next/navigation";

import { BookTable } from "~/app/_components/book-table";
import { api, HydrateClient } from "~/trpc/server";
import { formatDate } from "~/utils/dates";

export default async function TablePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  void api.table.get.prefetch({ id });

  let table;
  try {
    table = await api.table.get({ id });
  } catch {
    notFound();
  }

  return (
    <HydrateClient>
      <main className="mx-auto flex max-w-2xl flex-col gap-8 px-4 py-16">
        <div className="flex flex-col gap-2">
          <Link href="/">← All tables</Link>
          <h1 className="text-3xl font-bold">{table.name}</h1>
          <p className="text-sm">Created {formatDate(table.createdAt)}</p>
        </div>
        <BookTable tableId={id} />
      </main>
    </HydrateClient>
  );
}
