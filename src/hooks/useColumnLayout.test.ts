import { createElement } from "react";
import { describe, expect, it } from "vitest";
import {
  getColumnOrder,
  getColumnVisibility,
  getConfigurableIds,
  mergeLayout,
  orderConfigurable,
  textOf,
} from "./useColumnLayout";

describe("textOf", () => {
  it("reads the text of a nested header element", () => {
    const header = createElement(
      "div",
      null,
      createElement("span", null, "Last"),
      " seen",
    );
    expect(textOf(header)).toBe("Last seen");
  });

  it("returns nothing for an empty header", () => {
    expect(textOf("")).toBe("");
    expect(textOf(null)).toBe("");
  });
});

describe("getConfigurableIds", () => {
  it("leaves out unlabelled columns and the ones the table hides", () => {
    const columns = [
      { id: "select", label: "" },
      { id: "name", label: "Name" },
      { id: "connected", label: "Connected" },
      { id: "actions", label: " " },
    ];
    expect(getConfigurableIds(columns, { connected: false })).toEqual(["name"]);
  });
});

describe("orderConfigurable", () => {
  it("drops columns that no longer exist", () => {
    expect(orderConfigurable(["a", "b"], ["b", "gone", "a"])).toEqual([
      "b",
      "a",
    ]);
  });

  it("puts a new column after the one that precedes it by default", () => {
    expect(orderConfigurable(["a", "b", "new", "c"], ["c", "b", "a"])).toEqual([
      "c",
      "b",
      "new",
      "a",
    ]);
  });

  it("puts a new first column first", () => {
    expect(orderConfigurable(["new", "a", "b"], ["b", "a"])).toEqual([
      "new",
      "b",
      "a",
    ]);
  });
});

describe("getColumnOrder", () => {
  it("keeps fixed columns in their slots", () => {
    expect(
      getColumnOrder(
        ["select", "name", "ip", "os", "actions"],
        ["name", "ip", "os"],
        ["os", "name", "ip"],
      ),
    ).toEqual(["select", "os", "name", "ip", "actions"]);
  });
});

describe("getColumnVisibility", () => {
  it("never shows a column the table hides", () => {
    expect(
      getColumnVisibility(
        { connected: false },
        ["name", "ip"],
        ["ip", "connected"],
      ),
    ).toEqual({ connected: false, ip: false });
  });
});

describe("saved layouts that don't fit the table", () => {
  it("ignores a column listed twice in the saved order", () => {
    expect(orderConfigurable(["name", "models"], ["name", "name"])).toEqual([
      "name",
      "models",
    ]);
  });

  it("keeps one column visible when every column is saved as hidden", () => {
    expect(
      getColumnVisibility({}, ["name", "models"], ["name", "models"]),
    ).toEqual({ models: false });
  });
});

describe("mergeLayout", () => {
  // One id, two variants: only one of them offers the "resource" column.
  it("keeps choices for columns this table doesn't offer right now", () => {
    expect(
      mergeLayout(
        { order: ["resource", "url", "destination"], hidden: ["resource"] },
        { order: ["destination", "url"], hidden: ["url"] },
        ["url", "destination"],
      ),
    ).toEqual({
      order: ["resource", "destination", "url"],
      hidden: ["resource", "url"],
    });
  });

  it("takes the new layout as it is when nothing was saved", () => {
    expect(
      mergeLayout(
        { order: [], hidden: [] },
        { order: ["b", "a"], hidden: ["a"] },
        ["a", "b"],
      ),
    ).toEqual({ order: ["b", "a"], hidden: ["a"] });
  });
});
