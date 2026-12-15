import { describe, expect, it } from "vitest";
import {
  moveItem,
  slotOffset,
  targetIndex,
} from "./DataTableColumnSettingsList";

describe("targetIndex", () => {
  it("lands in the slot past the halfway point and stays inside the list", () => {
    expect(targetIndex(2, -20, 38, 5)).toBe(1);
    expect(targetIndex(2, -18, 38, 5)).toBe(2);
    expect(targetIndex(0, -100, 38, 5)).toBe(0);
    expect(targetIndex(3, 500, 38, 5)).toBe(4);
  });
});

describe("slotOffset", () => {
  it("moves only the rows between the old and the new slot", () => {
    // Dragging row 1 down to slot 3: rows 2 and 3 move up.
    expect([0, 2, 3, 4].map((i) => slotOffset(i, 1, 3, 38))).toEqual([
      0, -38, -38, 0,
    ]);
    // Dragging row 3 up to slot 1: rows 1 and 2 move down.
    expect([0, 1, 2, 4].map((i) => slotOffset(i, 3, 1, 38))).toEqual([
      0, 38, 38, 0,
    ]);
  });
});

describe("moveItem", () => {
  it("moves an item to the new index", () => {
    expect(moveItem(["a", "b", "c", "d"], 3, 1)).toEqual(["a", "d", "b", "c"]);
  });
});
