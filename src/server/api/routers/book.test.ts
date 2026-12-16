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

  it("upserts on (tableId, workId) with the next free position", async () => {
    const upserted = { id: "b1", title: "Dune" };
    const upsert = vi
      .fn<() => Promise<typeof upserted>>()
      .mockResolvedValue(upserted);
    const caller = createCaller(
      ctx({
        table: { findUnique: vi.fn().mockResolvedValue({ id: "t1" }) },
        book: {
          findFirst: vi.fn().mockResolvedValue({ position: 2 }),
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
        position: 3,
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
