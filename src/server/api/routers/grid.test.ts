import { describe, expect, it } from "vitest";

import {
  cellKey,
  computeMove,
  firstFreeCell,
  type BookLike,
} from "./grid";

const toSet = (books: Array<{ col: number; row: number }>) =>
  new Set(books.map(cellKey));

describe("firstFreeCell", () => {
  it("returns (0, 0) on an empty board", () => {
    expect(firstFreeCell(new Set())).toEqual({ col: 0, row: 0 });
  });

  it("scans row-major, wrapping to the next row", () => {
    const occupied = toSet([
      { col: 0, row: 0 },
      { col: 1, row: 0 },
    ]);
    expect(firstFreeCell(occupied)).toEqual({ col: 2, row: 0 });
  });

  it("skips gaps mid-row and mid-board", () => {
    const occupied = toSet([
      { col: 0, row: 0 },
      { col: 2, row: 0 },
      { col: 1, row: 1 },
    ]);
    expect(firstFreeCell(occupied)).toEqual({ col: 1, row: 0 });
  });
});

describe("computeMove", () => {
  const books: BookLike[] = [
    { id: "a", col: 0, row: 0 },
    { id: "b", col: 1, row: 0 },
    { id: "c", col: 0, row: 1 },
  ];

  it("is a noop when the book is dropped on its own cell", () => {
    expect(computeMove(books, { id: "a", col: 0, row: 0 })).toEqual({
      type: "noop",
      moves: [],
    });
  });

  it("is a noop when the book is unknown", () => {
    expect(computeMove(books, { id: "zz", col: 2, row: 0 })).toEqual({
      type: "noop",
      moves: [],
    });
  });

  it("moves to an empty cell", () => {
    expect(computeMove(books, { id: "a", col: 5, row: 2 })).toEqual({
      type: "move",
      moves: [{ id: "a", col: 5, row: 2 }],
    });
  });

  it("swaps when the target cell is occupied", () => {
    expect(computeMove(books, { id: "a", col: 1, row: 0 })).toEqual({
      type: "swap",
      moves: [
        { id: "a", col: 1, row: 0 },
        { id: "b", col: 0, row: 0 },
      ],
    });
  });

  it("swaps across rows", () => {
    expect(computeMove(books, { id: "c", col: 1, row: 0 })).toEqual({
      type: "swap",
      moves: [
        { id: "c", col: 1, row: 0 },
        { id: "b", col: 0, row: 1 },
      ],
    });
  });
});
