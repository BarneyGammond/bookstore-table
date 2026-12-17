import type { PrismaClient } from "../../../../generated/prisma";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createCallerFactory } from "~/server/api/trpc";
import { bookRouter } from "./book";

const createCaller = createCallerFactory(bookRouter);

// ctx.db is mocked only where it is observed plumbing (error paths and the
// arguments our code passes through) — never to fake DB behavior.
const ctx = (db: Record<string, unknown>) => ({
  db: db as unknown as PrismaClient,
  session: null,
  headers: new Headers(),
});

beforeEach(() => {
  vi.restoreAllMocks();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("book.removeBook", () => {
  it("throws NOT_FOUND when the book does not exist", async () => {
    const findUnique = vi.fn().mockResolvedValue(null);
    const caller = createCaller(ctx({ book: { findUnique, delete: vi.fn() } }));

    await expect(caller.removeBook({ id: "missing" })).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
    expect(findUnique).toHaveBeenCalledWith({
      where: { id: "missing" },
      select: { id: true },
    });
  });
});

describe("book.addBook", () => {
  it("throws NOT_FOUND when the target table does not exist", async () => {
    const caller = createCaller(
      ctx({
        table: { findUnique: vi.fn().mockResolvedValue(null) },
        book: { upsert: vi.fn() },
      }),
    );

    await expect(caller.addBook(validCandidate)).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
  });

  it("upserts on (tableId, workId) into the first free cell", async () => {
    const upserted = { id: "b1", title: "Dune" };
    const upsert = vi
      .fn<() => Promise<typeof upserted>>()
      .mockResolvedValue(upserted);
    const caller = createCaller(
      ctx({
        table: {
          findUnique: vi.fn().mockResolvedValue({ id: "t1", cols: 12, rows: 12 }),
        },
        book: {
          findMany: vi.fn().mockResolvedValue([
            { col: 0, row: 0 },
            { col: 1, row: 0 },
            { col: 3, row: 0 },
            { col: 0, row: 1 },
          ]),
          upsert,
        },
      }),
    );

    const result = await caller.addBook(validCandidate);

    expect(upsert).toHaveBeenCalledWith({
      where: { tableId_workId: { tableId: "t1", workId: "OL45804W" } },
      create: {
        tableId: "t1",
        workId: "OL45804W",
        col: 2,
        row: 0,
        title: "Dune",
        author: "Frank Herbert",
        coverUrl: validCandidate.coverUrl,
      },
      update: {
        title: "Dune",
        author: "Frank Herbert",
        coverUrl: validCandidate.coverUrl,
      },
    });
    expect(result).toBe(upserted);
  });

  it("scans the full rectangle before declaring the table full", async () => {
    // A 2×3 board (cols × rows) with every cell but (1, 1) occupied.
    const books = [
      { col: 0, row: 0 },
      { col: 1, row: 0 },
      { col: 0, row: 1 },
      { col: 0, row: 2 },
      { col: 1, row: 2 },
    ];
    const upserted = { id: "b1" };
    const upsert = vi
      .fn<() => Promise<typeof upserted>>()
      .mockResolvedValue(upserted);
    const caller = createCaller(
      ctx({
        table: {
          findUnique: vi.fn().mockResolvedValue({ id: "t1", cols: 2, rows: 3 }),
        },
        book: { findMany: vi.fn().mockResolvedValue(books), upsert },
      }),
    );

    await caller.addBook(validCandidate);

    expect(upsert).toHaveBeenCalledWith({
      where: { tableId_workId: { tableId: "t1", workId: "OL45804W" } },
      create: {
        tableId: "t1",
        workId: "OL45804W",
        col: 1,
        row: 1,
        title: "Dune",
        author: "Frank Herbert",
        coverUrl: validCandidate.coverUrl,
      },
      update: {
        title: "Dune",
        author: "Frank Herbert",
        coverUrl: validCandidate.coverUrl,
      },
    });
  });

  it("throws CONFLICT when the table is full", async () => {
    // Every cell of a 2×2 table occupied.
    const books = [
      { col: 0, row: 0 },
      { col: 1, row: 0 },
      { col: 0, row: 1 },
      { col: 1, row: 1 },
    ];
    const upsert = vi.fn();
    const caller = createCaller(
      ctx({
        table: {
          findUnique: vi.fn().mockResolvedValue({ id: "t1", cols: 2, rows: 2 }),
        },
        book: { findMany: vi.fn().mockResolvedValue(books), upsert },
      }),
    );

    await expect(caller.addBook(validCandidate)).rejects.toMatchObject({
      code: "CONFLICT",
      message: "Table is full",
    });
    expect(upsert).not.toHaveBeenCalled();
  });
});

describe("book.moveBook", () => {
  const makeTx = ({
    mover,
    occupant,
    cols = 12,
    rows = 12,
    update = vi.fn(),
  }: {
    mover: unknown;
    occupant: unknown;
    cols?: number;
    rows?: number;
    update?: ReturnType<typeof vi.fn>;
  }) => {
    const tx = {
      book: {
        findUnique: vi.fn().mockResolvedValue(mover),
        findFirst: vi.fn().mockResolvedValue(occupant),
        update,
      },
      table: {
        findUnique: vi.fn().mockResolvedValue({ cols, rows }),
      },
    };
    const $transaction = vi.fn(async (fn: (tx: unknown) => Promise<unknown>) =>
      fn(tx),
    );
    return { tx, $transaction };
  };

  it("throws NOT_FOUND when the book does not exist", async () => {
    const { $transaction } = makeTx({ mover: null, occupant: null });
    const caller = createCaller(ctx({ $transaction }));

    await expect(
      caller.moveBook({ id: "missing", col: 0, row: 0 }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("moves to a free cell with a single update", async () => {
    const update = vi.fn();
    const { $transaction } = makeTx({
      mover: { id: "b1", tableId: "t1", col: 0, row: 0 },
      occupant: null,
      update,
    });
    const caller = createCaller(ctx({ $transaction }));

    await caller.moveBook({ id: "b1", col: 5, row: 2 });

    expect(update).toHaveBeenCalledTimes(1);
    expect(update).toHaveBeenCalledWith({
      where: { id: "b1" },
      data: { col: 5, row: 2 },
    });
  });

  it("writes nothing when the book is dropped on its own cell", async () => {
    const update = vi.fn();
    const { $transaction } = makeTx({
      mover: { id: "b1", tableId: "t1", col: 3, row: 1 },
      occupant: { id: "b1" },
      update,
    });
    const caller = createCaller(ctx({ $transaction }));

    await caller.moveBook({ id: "b1", col: 3, row: 1 });

    expect(update).not.toHaveBeenCalled();
  });

  it("swaps with the occupant via a scratch cell, in one transaction", async () => {
    const update = vi.fn();
    const { $transaction } = makeTx({
      mover: { id: "b1", tableId: "t1", col: 0, row: 0 },
      occupant: { id: "b2" },
      update,
    });
    const caller = createCaller(ctx({ $transaction }));

    await caller.moveBook({ id: "b1", col: 1, row: 0 });

    expect($transaction).toHaveBeenCalledTimes(1);
    expect(update).toHaveBeenCalledTimes(3);
    expect(update).toHaveBeenNthCalledWith(1, {
      where: { id: "b1" },
      data: { col: 0, row: 12 },
    });
    expect(update).toHaveBeenNthCalledWith(2, {
      where: { id: "b2" },
      data: { col: 0, row: 0 },
    });
    expect(update).toHaveBeenNthCalledWith(3, {
      where: { id: "b1" },
      data: { col: 1, row: 0 },
    });
  });

  it("rejects cells outside the table's bounds, per axis", async () => {
    const update = vi.fn();
    const { $transaction } = makeTx({
      mover: { id: "b1", tableId: "t1", col: 0, row: 0 },
      occupant: null,
      cols: 4,
      rows: 2,
      update,
    });
    const caller = createCaller(ctx({ $transaction }));

    await expect(
      caller.moveBook({ id: "b1", col: 4, row: 0 }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(
      caller.moveBook({ id: "b1", col: 0, row: 2 }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    // Inside the bounds on both axes.
    await caller.moveBook({ id: "b1", col: 3, row: 1 });
    expect(update).toHaveBeenCalledTimes(1);
  });

  it("rejects out-of-bounds cells", async () => {
    const caller = createCaller(ctx({ $transaction: vi.fn() }));

    await expect(
      caller.moveBook({ id: "b1", col: 24, row: 0 }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(
      caller.moveBook({ id: "b1", col: -1, row: 0 }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(
      caller.moveBook({ id: "b1", col: 0, row: 24 }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(
      caller.moveBook({ id: "b1", col: 0, row: 1.5 }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });
});

describe("book input validation", () => {
  it("rejects addBook with a non-URL coverUrl", async () => {
    const caller = createCaller(ctx({ table: {}, book: {} }));

    await expect(
      caller.addBook({ ...validCandidate, coverUrl: "not-a-url" }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });

  it("rejects removeBook with an empty id", async () => {
    const caller = createCaller(ctx({ book: {} }));

    await expect(caller.removeBook({ id: "" })).rejects.toMatchObject({
      code: "BAD_REQUEST",
    });
  });

  it("rejects searchOpenLibrary without touching Open Library", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const caller = createCaller(ctx({}));

    await expect(caller.searchOpenLibrary({ q: "" })).rejects.toMatchObject({
      code: "BAD_REQUEST",
    });
    await expect(caller.searchOpenLibrary({ q: "   " })).rejects.toMatchObject({
      code: "BAD_REQUEST",
    });
    await expect(
      caller.searchOpenLibrary({ q: "x".repeat(301) }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

const validCandidate = {
  tableId: "t1",
  workId: "OL45804W",
  title: "Dune",
  author: "Frank Herbert",
  coverUrl: "https://covers.openlibrary.org/b/id/9072410-M.jpg",
  firstPublishYear: 1965,
};
