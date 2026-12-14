import Link from "next/link";
import { notFound } from "next/navigation";

import { api } from "~/trpc/server";

export default async function TablePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  let table;
  try {
    table = await api.table.get({ id });
  } catch {
    notFound();
  }

  return (
    <main className="mx-auto flex max-w-2xl flex-col gap-8 px-4 py-16">
      <div className="flex flex-col gap-2">
        <Link href="/">← All tables</Link>
        <h1 className="text-3xl font-bold">{table.name}</h1>
        <p className="text-sm">Created {table.createdAt.toLocaleDateString()}</p>
      </div>
      <section className="flex flex-col gap-3">
        <h2 className="text-xl font-semibold">Books ({table.books.length})</h2>
        <p>Books coming next.</p>
      </section>
    </main>
  );
}
