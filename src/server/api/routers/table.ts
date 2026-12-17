import { TRPCError } from "@trpc/server";
import { z } from "zod";

import { createTRPCRouter, publicProcedure } from "~/server/api/trpc";
import { MAX_SIZE, MIN_SIZE } from "./grid";

export const tableRouter = createTRPCRouter({
  list: publicProcedure.query(({ ctx }) => {
    return ctx.db.table.findMany({
      orderBy: { createdAt: "desc" },
      include: { _count: { select: { books: true } } },
    });
  }),

  get: publicProcedure
    .input(z.object({ id: z.string() }))
    .query(async ({ ctx, input }) => {
      const table = await ctx.db.table.findUnique({
        where: { id: input.id },
        // Reading order for API cosmetics only; the board places tiles by
      // explicit col/row.
      include: {
        books: { orderBy: [{ row: "asc" }, { col: "asc" }] },
      },
      });
      if (!table) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Table not found" });
      }
      return table;
    }),

  create: publicProcedure
    .input(z.object({ name: z.string().trim().min(1).max(200) }))
    .mutation(({ ctx, input }) => {
      return ctx.db.table.create({ data: { name: input.name } });
    }),

  rename: publicProcedure
    .input(
      z.object({ id: z.string(), name: z.string().trim().min(1).max(200) }),
    )
    .mutation(async ({ ctx, input }) => {
      const existing = await ctx.db.table.findUnique({ where: { id: input.id } });
      if (!existing) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Table not found" });
      }
      return ctx.db.table.update({
        where: { id: input.id },
        data: { name: input.name },
      });
    }),

  delete: publicProcedure
    .input(z.object({ id: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const existing = await ctx.db.table.findUnique({ where: { id: input.id } });
      if (!existing) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Table not found" });
      }
      // Books cascade via the schema's onDelete: Cascade.
      return ctx.db.table.delete({ where: { id: input.id } });
    }),

  // A shrink that would strand books is clamped to the closest valid count
  // instead of rejected: the smallest count that still contains every book on
  // that axis (floored at MIN_SIZE). Books can never sit at col/row >=
  // MAX_SIZE (moves are zod-capped at MAX_SIZE - 1), so the clamp always
  // lands within the allowed range.
  setCols: publicProcedure
    .input(
      z.object({
        id: z.string(),
        cols: z.number().int().min(MIN_SIZE).max(MAX_SIZE),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const existing = await ctx.db.table.findUnique({
        where: { id: input.id },
        select: { id: true },
      });
      if (!existing) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Table not found" });
      }

      const books = await ctx.db.book.findMany({
        where: { tableId: input.id },
        select: { col: true },
      });
      const maxCol = books.reduce((max, book) => Math.max(max, book.col), -1);
      const cols = Math.max(input.cols, maxCol + 1, MIN_SIZE);

      return ctx.db.table.update({
        where: { id: input.id },
        data: { cols },
      });
    }),

  setRows: publicProcedure
    .input(
      z.object({
        id: z.string(),
        rows: z.number().int().min(MIN_SIZE).max(MAX_SIZE),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const existing = await ctx.db.table.findUnique({
        where: { id: input.id },
        select: { id: true },
      });
      if (!existing) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Table not found" });
      }

      const books = await ctx.db.book.findMany({
        where: { tableId: input.id },
        select: { row: true },
      });
      const maxRow = books.reduce((max, book) => Math.max(max, book.row), -1);
      const rows = Math.max(input.rows, maxRow + 1, MIN_SIZE);

      return ctx.db.table.update({
        where: { id: input.id },
        data: { rows },
      });
    }),
});
