import { describe, expect, it } from "vitest";
import { distributeColumnWidths } from "@hooks/useEvenColumnWidths";

const column = (
  natural: number,
  opts: {
    fit?: boolean;
    fill?: boolean;
    minWidth?: number;
    wanted?: number;
    minContent?: number;
  } = {},
) => ({
  natural,
  fit: opts.fit ?? false,
  fill: opts.fill,
  minWidth: opts.minWidth,
  wanted: opts.wanted,
  minContent: opts.minContent,
});

describe("distributeColumnWidths", () => {
  it("gives every growing column the same share of the spare width", () => {
    expect(
      distributeColumnWidths([column(100), column(300), column(50)], 750),
    ).toEqual([200, 400, 150]);
  });

  it("keeps fit columns at their content width", () => {
    expect(
      distributeColumnWidths(
        [column(40, { fit: true }), column(100), column(100)],
        440,
      ),
    ).toEqual([40, 200, 200]);
  });

  it("gives hidden columns no share", () => {
    expect(
      distributeColumnWidths([column(0), column(100), column(100)], 400),
    ).toEqual([0, 200, 200]);
  });

  it("leaves the spare width to the table when every column fits", () => {
    expect(
      distributeColumnWidths(
        [column(40, { fit: true }), column(60, { fit: true })],
        500,
      ),
    ).toEqual([40, 60]);
  });

  it("shrinks minWidth columns in proportion to how far they can shrink", () => {
    // Name can give up 200px, Address 100px; 150px are missing.
    expect(
      distributeColumnWidths(
        [
          column(400, { minWidth: 200 }),
          column(300, { minWidth: 200 }),
          column(100),
        ],
        650,
      ),
    ).toEqual([300, 250, 100]);
  });

  it("never shrinks below the floor and lets the table overflow instead", () => {
    expect(
      distributeColumnWidths(
        [column(400, { minWidth: 200 }), column(300)],
        300,
      ),
    ).toEqual([200, 300]);
  });

  it("never shrinks a column whose content is narrower than minWidth", () => {
    expect(
      distributeColumnWidths(
        [column(120, { minWidth: 200 }), column(300)],
        400,
      ),
    ).toEqual([120, 300]);
  });

  it("gives the spare width to fill columns only", () => {
    expect(
      distributeColumnWidths(
        [column(100), column(100, { fit: true }), column(50, { fill: true })],
        650,
      ),
    ).toEqual([100, 100, 450]);
  });

  it("lets fit columns share the spare width when they are fill", () => {
    expect(
      distributeColumnWidths(
        [
          column(100, { fill: true }),
          column(100, { fit: true, fill: true }),
          column(50),
        ],
        450,
      ),
    ).toEqual([200, 200, 50]);
  });

  it("gives a fill column only what is left after other columns' wants", () => {
    expect(
      distributeColumnWidths(
        [column(100, { wanted: 300 }), column(50, { fill: true })],
        650,
      ),
    ).toEqual([300, 350]);
  });

  it("gives a column what it wants before sharing the rest evenly", () => {
    expect(
      distributeColumnWidths(
        [column(100), column(100, { wanted: 300 }), column(100)],
        650,
      ),
    ).toEqual([150, 350, 150]);
  });

  it("shares the spare width among wanting columns when it runs short", () => {
    expect(
      distributeColumnWidths(
        [
          column(100),
          column(100, { wanted: 400 }),
          column(100, { wanted: 150 }),
        ],
        500,
      ),
    ).toEqual([100, 250, 150]);
  });

  it("ignores what fit columns want", () => {
    expect(
      distributeColumnWidths(
        [column(100, { fit: true, wanted: 300 }), column(100)],
        400,
      ),
    ).toEqual([100, 300]);
  });

  it("lets columns that can wrap shrink to their min-content width", () => {
    expect(
      distributeColumnWidths(
        [column(200, { minContent: 100 }), column(100, { fit: true })],
        250,
      ),
    ).toEqual([150, 100]);
  });

  it("never shrinks a wrapping column below its min-content width", () => {
    expect(
      distributeColumnWidths(
        [column(200, { minContent: 120 }), column(100, { fit: true })],
        150,
      ),
    ).toEqual([120, 100]);
  });

  it("shrinks wrapping and minWidth columns in proportion to their room", () => {
    expect(
      distributeColumnWidths(
        [column(300, { minWidth: 200 }), column(150, { minContent: 100 })],
        375,
      ),
    ).toEqual([250, 125]);
  });

  it("keeps fit columns at their content width when room runs out", () => {
    expect(
      distributeColumnWidths(
        [column(100, { fit: true, minContent: 40 }), column(200)],
        250,
      ),
    ).toEqual([100, 200]);
  });

  it("rounds widths down so they never add up to more than the room", () => {
    const widths = distributeColumnWidths(
      [column(10), column(10), column(10)],
      100,
    );
    expect(widths).toEqual([33, 33, 33]);
  });
});
