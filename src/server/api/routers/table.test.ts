import type { PrismaClient } from "../../../../generated/prisma";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { createCallerFactory } from "~/server/api/trpc";
import { tableRouter } from "./table";

const createCaller = createCallerFactory(tableRouter);

// ctx.db is mocked only where it is observed plumbing (error paths and the
// arguments our code passes through) — never to fake DB behavior.
const mockDb = (table: Record<string, unknown>) =>
  ({ table }) as unknown as PrismaClient;

const makeCtx = (db: PrismaClient) => ({
  db,
  session: null,
  headers: new Headers(),
});

beforeEach(() => {
  vi.restoreAllMocks();
});

describe("table.get", () => {
  it("throws NOT_FOUND when the table does not exist", async () => {
    const findUnique = vi.fn().mockResolvedValue(null);
    const caller = createCaller(makeCtx(mockDb({ findUnique })));

    await expect(caller.get({ id: "missing" })).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
    expect(findUnique).toHaveBeenCalledWith({
      where: { id: "missing" },
      include: { books: { orderBy: [{ row: "asc" }, { col: "asc" }] } },
    });
  });
});

describe("table.rename", () => {
  it("throws NOT_FOUND when the table does not exist", async () => {
    const caller = createCaller(
      makeCtx(mockDb({ findUnique: vi.fn().mockResolvedValue(null) })),
    );

    await expect(
      caller.rename({ id: "missing", name: "New name" }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});

describe("table.delete", () => {
  it("throws NOT_FOUND when the table does not exist", async () => {
    const caller = createCaller(
      makeCtx(mockDb({ findUnique: vi.fn().mockResolvedValue(null) })),
    );

    await expect(caller.delete({ id: "missing" })).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
  });
});

describe("table.create", () => {
  it("trims the name before inserting", async () => {
    const created = { id: "t1", name: "Sci-fi" };
    const create = vi.fn().mockResolvedValue(created);
    const caller = createCaller(makeCtx(mockDb({ create })));

    const result = await caller.create({ name: "  Sci-fi  " });

    expect(create).toHaveBeenCalledWith({ data: { name: "Sci-fi" } });
    expect(result).toBe(created);
  });

  it.each([[""], ["   "], ["x".repeat(201)], [" ".repeat(200)]])(
    "rejects invalid name %j with BAD_REQUEST",
    async (name) => {
      const create = vi.fn();
      const caller = createCaller(makeCtx(mockDb({ create })));

      await expect(caller.create({ name })).rejects.toMatchObject({
        code: "BAD_REQUEST",
      });
      expect(create).not.toHaveBeenCalled();
    },
  );
});
