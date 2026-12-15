import { createElement } from "react";
import { describe, expect, it } from "vitest";
import {
  getColumnOrder,
  getColumnVisibility,
  getConfigurableIds,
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
