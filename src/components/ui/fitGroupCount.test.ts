import { describe, expect, it } from "vitest";
import { fitGroupCount } from "./fitGroupCount";

// Three 60px badges with 8px gaps end at 60, 128 and 196.
const base = {
  badgeEnds: [60, 128, 196],
  overflowWidth: 30,
  trailingWidth: 0,
  badgeGap: 8,
  trailingGap: 4,
};

describe("fitGroupCount", () => {
  it("shows every group when they all fit, without a +N badge", () => {
    expect(fitGroupCount({ ...base, available: 196 })).toBe(3);
  });

  it("leaves room for the +N badge when some groups are left out", () => {
    // Two badges and +N need 128 + 8 + 30 = 166.
    expect(fitGroupCount({ ...base, available: 195 })).toBe(2);
    expect(fitGroupCount({ ...base, available: 166 })).toBe(2);
    expect(fitGroupCount({ ...base, available: 165 })).toBe(1);
  });

  it("returns 0 when not even one group fits next to +N", () => {
    expect(fitGroupCount({ ...base, available: 97 })).toBe(0);
  });

  it("counts the trailing content", () => {
    // Two badges, +N and a 34px button need 128 + 38 + 38 = 204.
    expect(fitGroupCount({ ...base, available: 204, trailingWidth: 34 })).toBe(
      2,
    );
    expect(fitGroupCount({ ...base, available: 203, trailingWidth: 34 })).toBe(
      1,
    );
    expect(fitGroupCount({ ...base, available: 234, trailingWidth: 34 })).toBe(
      3,
    );
  });
});
