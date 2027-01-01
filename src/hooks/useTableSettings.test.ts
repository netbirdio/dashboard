import { describe, expect, it } from "vitest";
import { readTableSettings, updateTableSettings } from "./useTableSettings";

describe("readTableSettings", () => {
  it("keeps valid fields and drops the rest", () => {
    expect(
      readTableSettings({
        order: ["name", 3],
        hidden: ["os"],
        pageSize: "50",
        unknown: true,
      }),
    ).toEqual({ hidden: ["os"] });
  });

  it("reads anything that isn't an entry as no settings", () => {
    expect(readTableSettings("peers")).toEqual({});
    expect(readTableSettings(["name"])).toEqual({});
    expect(readTableSettings(null)).toEqual({});
  });
});

describe("updateTableSettings", () => {
  it("starts over when the saved store isn't an object", () => {
    expect(updateTableSettings("broken", "peers", { pageSize: 50 })).toEqual({
      peers: { pageSize: 50 },
    });
  });

  it("drops invalid saved fields of the table it changes", () => {
    expect(
      updateTableSettings({ peers: { order: "name" } }, "peers", {
        hidden: ["os"],
      }),
    ).toEqual({ peers: { hidden: ["os"] } });
  });

  it("changes one table and leaves the others alone", () => {
    const store = {
      peers: { pageSize: 50 },
      groups: { hidden: ["resources"] },
    };
    expect(updateTableSettings(store, "peers", { hidden: ["os"] })).toEqual({
      peers: { pageSize: 50, hidden: ["os"] },
      groups: { hidden: ["resources"] },
    });
  });

  it("drops a table whose settings are all cleared", () => {
    expect(
      updateTableSettings({ peers: { pageSize: 50 } }, "peers", {
        pageSize: undefined,
      }),
    ).toEqual({});
  });
});
