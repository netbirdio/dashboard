import { createElement } from "react";
import { describe, expect, it } from "vitest";
import {
  getColumnOrder,
  getColumnVisibility,
  getConfigurableIds,
  getScreenHiddenIds,
  mergeLayout,
  orderConfigurable,
  resolveScreenHidden,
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
        {
          order: ["resource", "url", "destination"],
          hidden: ["resource"],
          shown: ["resource"],
        },
        { order: ["destination", "url"], hidden: ["url"], shown: [] },
        ["url", "destination"],
      ),
    ).toEqual({
      order: ["resource", "destination", "url"],
      hidden: ["resource", "url"],
      shown: ["resource"],
    });
  });

  it("takes the new layout as it is when nothing was saved", () => {
    expect(
      mergeLayout(
        { order: [], hidden: [], shown: [] },
        { order: ["b", "a"], hidden: ["a"], shown: [] },
        ["a", "b"],
      ),
    ).toEqual({ order: ["b", "a"], hidden: ["a"], shown: [] });
  });
});

describe("getScreenHiddenIds", () => {
  const columns = [
    { id: "name" },
    { id: "active", hiddenBelow: "xl" as const },
    { id: "groups", hiddenBelow: "2xl" as const },
  ];

  it("hides a column below its breakpoint only", () => {
    expect(getScreenHiddenIds(columns, { xl: true, "2xl": false })).toEqual([
      "groups",
    ]);
    expect(getScreenHiddenIds(columns, { xl: true, "2xl": true })).toEqual([]);
  });

  it("leaves a column the user switched on", () => {
    expect(
      getScreenHiddenIds(columns, { xl: false, "2xl": false }, ["groups"]),
    ).toEqual(["active"]);
  });
});

describe("resolveScreenHidden", () => {
  const ids = ["name", "address", "groups"];
  const nothingSaved = { hidden: [], shown: [] };

  // Otherwise hiding Address on a laptop would also hide Groups on a monitor.
  it("doesn't save a column as hidden because the screen hides it", () => {
    expect(
      resolveScreenHidden(nothingSaved, ["address", "groups"], ids, ["groups"]),
    ).toEqual({ hidden: ["address"], shown: [] });
  });

  it("saves a screen-hidden column as shown once it is switched on", () => {
    expect(resolveScreenHidden(nothingSaved, [], ids, ["groups"])).toEqual({
      hidden: [],
      shown: ["groups"],
    });
  });

  it("keeps a column hidden that the user hid on a wider screen", () => {
    expect(
      resolveScreenHidden({ hidden: ["groups"], shown: [] }, ["groups"], ids, [
        "groups",
      ]),
    ).toEqual({ hidden: ["groups"], shown: [] });
  });

  it("keeps a column shown on a wider screen until it is switched off", () => {
    const saved = { hidden: [], shown: ["groups"] };
    expect(resolveScreenHidden(saved, [], ids, [])).toEqual(saved);
    expect(resolveScreenHidden(saved, ["groups"], ids, [])).toEqual({
      hidden: ["groups"],
      shown: [],
    });
  });
});
