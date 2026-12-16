import { TRPCError } from "@trpc/server";
import { z } from "zod";

import { createTRPCRouter, publicProcedure } from "~/server/api/trpc";

const openLibrarySearchSchema = z.object({
  docs: z.array(
    z.object({
      key: z.string(),
      title: z.string(),
      author_name: z.array(z.string()).optional(),
      first_publish_year: z.number().optional(),
      cover_i: z.number().optional(),
    }),
  ),
});

const candidateSchema = z.object({
  workId: z.string().min(1),
  title: z.string().min(1).max(1000),
  author: z.string().min(1).max(1000),
  coverUrl: z.string().url().max(2000).nullable(),
  firstPublishYear: z.number().int().nullable(),
});

export type BookCandidate = z.infer<typeof candidateSchema>;

export const bookRouter = createTRPCRouter({
  searchOpenLibrary: publicProcedure
    .input(z.object({ q: z.string().trim().min(1).max(300) }))
    .query(async ({ input }) => {
      const url = new URL("https://openlibrary.org/search.json");
      url.searchParams.set("q", input.q);
      url.searchParams.set(
        "fields",
        "key,title,author_name,first_publish_year,cover_i",
      );
      url.searchParams.set("limit", "10");

      // Next's fetch cache: repeated searches for the same string across all
      // users hit the cache, not the Open Library API.
      const res = await fetch(url, { next: { revalidate: 86400 } });
      if (!res.ok) {
        throw new TRPCError({
          code: "BAD_GATEWAY",
          message: "Open Library search failed. Please try again shortly.",
        });
      }

      const parsed = openLibrarySearchSchema.safeParse(await res.json());
      if (!parsed.success) {
        throw new TRPCError({
          code: "BAD_GATEWAY",
          message: "Unexpected response from Open Library.",
        });
      }

      return parsed.data.docs
        .filter((doc) => doc.key.startsWith("/works/"))
        .map<BookCandidate>((doc) => ({
          workId: doc.key.replace(/^\/works\//, ""),
          title: doc.title.trim(),
          author: doc.author_name?.[0]?.trim() ?? "Unknown author",
          coverUrl:
            doc.cover_i !== undefined
              ? `https://covers.openlibrary.org/b/id/${doc.cover_i}-M.jpg`
              : null,
          firstPublishYear: doc.first_publish_year ?? null,
        }))
        .filter((candidate) => candidateSchema.safeParse(candidate).success);
    }),

  addBook: publicProcedure
    .input(candidateSchema.extend({ tableId: z.string().min(1) }))
    .mutation(async ({ ctx, input }) => {
      const table = await ctx.db.table.findUnique({
        where: { id: input.tableId },
        select: { id: true },
      });
      if (!table) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Table not found" });
      }

      const last = await ctx.db.book.findFirst({
        where: { tableId: input.tableId },
        orderBy: { position: "desc" },
        select: { position: true },
      });

      // Upsert on the (tableId, workId) unique constraint: re-adding a book
      // refreshes its snapshot instead of erroring.
      return ctx.db.book.upsert({
        where: {
          tableId_workId: { tableId: input.tableId, workId: input.workId },
        },
        create: {
          tableId: input.tableId,
          workId: input.workId,
          position: (last?.position ?? -1) + 1,
          title: input.title,
          author: input.author,
          coverUrl: input.coverUrl,
        },
        update: {
          title: input.title,
          author: input.author,
          coverUrl: input.coverUrl,
        },
      });
    }),

  removeBook: publicProcedure
    .input(z.object({ id: z.string().min(1) }))
    .mutation(async ({ ctx, input }) => {
      const existing = await ctx.db.book.findUnique({
        where: { id: input.id },
        select: { id: true },
      });
      if (!existing) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Book not found" });
      }
      return ctx.db.book.delete({ where: { id: input.id } });
    }),
});
