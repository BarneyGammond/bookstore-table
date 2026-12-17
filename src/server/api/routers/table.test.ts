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

describe("table.setSize", () => {
  const makeDb = ({
    table = { id: "t1" },
    books = [] as Array<{ col: number; row: number }>,
  }: {
    table?: unknown;
    books?: Array<{ col: number; row: number }>;
  } = {}) => {
    const update = vi.fn().mockResolvedValue({ id: "t1", size: 8 });
    const db = {
      table: {
        findUnique: vi.fn().mockResolvedValue(table),
        update,
      },
      book: { findMany: vi.fn().mockResolvedValue(books) },
    } as unknown as PrismaClient;
    return { db, update };
  };

  it("updates the size when it exists", async () => {
    const { db, update } = makeDb();
    const caller = createCaller(makeCtx(db));

    const result = await caller.setSize({ id: "t1", size: 8 });
    expect(update).toHaveBeenCalledWith({
      where: { id: "t1" },
      data: { size: 8 },
    });
    expect(result).toEqual({ id: "t1", size: 8 });
  });

  it("blocks the shrink when a book is outside the new bounds", async () => {
    const { db, update } = makeDb({
      books: [{ col: 0, row: 0 }, { col: 5, row: 4 }],
    });
    const caller = createCaller(makeCtx(db));

    await expect(caller.setSize({ id: "t1", size: 4 })).rejects.toMatchObject({
      code: "BAD_REQUEST",
    });
    expect(update).not.toHaveBeenCalled();
  });

  it("rejects out-of-range sizes with BAD_REQUEST", async () => {
    const { db } = makeDb();
    const caller = createCaller(makeCtx(db));

    await expect(caller.setSize({ id: "t1", size: 1 })).rejects.toMatchObject({
      code: "BAD_REQUEST",
    });
    await expect(caller.setSize({ id: "t1", size: 25 })).rejects.toMatchObject({
      code: "BAD_REQUEST",
    });
    await expect(caller.setSize({ id: "t1", size: 4.5 })).rejects.toMatchObject({
      code: "BAD_REQUEST",
    });
  });

  it("throws NOT_FOUND when the table does not exist", async () => {
    const { db, update } = makeDb({ table: null });
    const caller = createCaller(makeCtx(db));

    await expect(
      caller.setSize({ id: "missing", size: 8 }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(update).not.toHaveBeenCalled();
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
