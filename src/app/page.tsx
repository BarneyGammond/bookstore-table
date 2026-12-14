import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { TablesView } from "~/app/_components/tables-view";
import { auth } from "~/server/better-auth";
import { getSession } from "~/server/better-auth/server";
import { api, HydrateClient } from "~/trpc/server";

export default async function Home() {
  const session = await getSession();
  void api.table.list.prefetch();

  return (
    <HydrateClient>
      <main className="mx-auto flex max-w-2xl flex-col gap-8 px-4 py-16">
        <div className="flex flex-col gap-4">
          {session && (
            <form>
              <button
                formAction={async () => {
                  "use server";
                  await auth.api.signOut({
                    headers: await headers(),
                  });
                  redirect("/");
                }}
              >
                Sign out
              </button>
            </form>
          )}
          <h1 className="text-3xl font-bold">Bookstore Tables</h1>
        </div>
        <TablesView />
      </main>
    </HydrateClient>
  );
}
