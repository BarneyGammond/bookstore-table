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

describe.each([
  ["setCols", "cols", "col"] as const,
  ["setRows", "rows", "row"] as const,
])("table.%s", (procedure, field, bookAxis) => {
  const makeDb = ({
    table = { id: "t1" },
    books = [] as Array<{ col: number; row: number }>,
  }: {
    table?: unknown;
    books?: Array<{ col: number; row: number }>;
  } = {}) => {
    const update = vi
      .fn<
        (args: { where: { id: string }; data: Record<string, number> }) => unknown
      >()
      .mockImplementation(({ data }) => ({ id: "t1", ...data }));
    const db = {
      table: {
        findUnique: vi.fn().mockResolvedValue(table),
        update,
      },
      book: { findMany: vi.fn().mockResolvedValue(books) },
    } as unknown as PrismaClient;
    return { db, update, caller: createCaller(makeCtx(db)) };
  };

  // The two procedures take differently-named inputs, so branch explicitly
  // rather than calling through a union of procedures.
  const call = (
    caller: ReturnType<typeof createCaller>,
    id: string,
    value: number,
  ) =>
    procedure === "setCols"
      ? caller.setCols({ id, cols: value })
      : caller.setRows({ id, rows: value });

  it("updates the axis when the table exists", async () => {
    const { update, caller } = makeDb();

    const result = await call(caller, "t1", 8);
    expect(update).toHaveBeenCalledWith({
      where: { id: "t1" },
      data: { [field]: 8 },
    });
    expect(result).toEqual({ id: "t1", [field]: 8 });
  });

  it("clamps the shrink to the closest valid count", async () => {
    // A book sits at col 5 / row 4, so the smallest valid count is 6 / 5.
    const { update, caller } = makeDb({
      books: [{ col: 0, row: 0 }, { col: 5, row: 4 }],
    });

    const result = await call(caller, "t1", 4);
    expect(update).toHaveBeenCalledWith({
      where: { id: "t1" },
      data: { [field]: field === "cols" ? 6 : 5 },
    });
    expect(result).toEqual({ id: "t1", [field]: field === "cols" ? 6 : 5 });
  });

  it("persists the requested count when every book fits", async () => {
    const { update, caller } = makeDb();

    await call(caller, "t1", 4);
    expect(update).toHaveBeenCalledWith({
      where: { id: "t1" },
      data: { [field]: 4 },
    });
  });

  it("allows growth regardless of where books sit", async () => {
    const { update, caller } = makeDb({
      books: [{ col: 23, row: 23 }],
    });

    await call(caller, "t1", 24);
    expect(update).toHaveBeenCalled();
  });

  it("shrinks while books only exceed the other axis", async () => {
    // The book sits beyond the axis we are NOT changing (col for setRows,
    // row for setCols), so this shrink must go through.
    const { update, caller } = makeDb({
      books: [
        {
          col: bookAxis === "col" ? 0 : 23,
          row: bookAxis === "col" ? 23 : 0,
        },
      ],
    });

    await call(caller, "t1", 4);
    expect(update).toHaveBeenCalled();
  });

  it("rejects out-of-range values with BAD_REQUEST", async () => {
    const { caller } = makeDb();

    await expect(call(caller, "t1", 1)).rejects.toMatchObject({
      code: "BAD_REQUEST",
    });
    await expect(call(caller, "t1", 25)).rejects.toMatchObject({
      code: "BAD_REQUEST",
    });
    await expect(call(caller, "t1", 4.5)).rejects.toMatchObject({
      code: "BAD_REQUEST",
    });
  });

  it("throws NOT_FOUND when the table does not exist", async () => {
    const { update, caller } = makeDb({ table: null });

    await expect(call(caller, "missing", 8)).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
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
