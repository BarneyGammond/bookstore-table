import { TRPCError } from "@trpc/server";
import { z } from "zod";

import { createTRPCRouter, publicProcedure } from "~/server/api/trpc";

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
});
