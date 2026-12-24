import {
  rebaseExpiration,
  resolveExpiration,
  shouldResetDraft,
} from "@hooks/resolveExpiration";
import { describe, expect, it } from "vitest";

const saved = { enabled: true, seconds: 7201, value: "2.00", unit: "hours" };

describe("resolveExpiration", () => {
  it.each([
    [86500, "1.00", "days"],
    [7201, "2.00", "hours"],
    [3599, "1.00", "hours"],
    [600, "10", "minutes"],
    [7200, "2", "hours"],
    [0, "0", "minutes"],
    [1, "0.02", "minutes"],
    [86399, "1.00", "days"],
    [86400, "24", "hours"],
  ] as const)(
    "preserves %i seconds without an edit",
    (seconds, value, unit) => {
      const draft = { enabled: true, value, unit };
      const baseline = { ...draft, seconds };
      expect(resolveExpiration("inactivity", baseline, draft).seconds).toBe(
        seconds,
      );
      if (seconds >= 3600) {
        expect(resolveExpiration("login", baseline, draft).seconds).toBe(
          seconds,
        );
      }
    },
  );

  it("converts a changed value or unit and keeps the original on undo", () => {
    const resolve = (value: string, unit = "hours") =>
      resolveExpiration("inactivity", saved, { enabled: true, value, unit });
    expect(resolve("1.5").seconds).toBe(5400);
    expect(resolve("2.00", "days").seconds).toBe(172800);
    expect(resolve("2.00").seconds).toBe(7201);
    expect(resolve("0.5", "minutes").seconds).toBe(30);
    expect(resolve("1", "minutes").seconds).toBe(60);
    expect(resolve("1e3").seconds).toBe(3600000);
  });

  const RANGE = "Enter a duration between 1 hour and 180 days.";
  const MIN = "Enter a duration of 0 or more.";
  const MAX = "Enter a duration of at most 9,223,372,036 seconds.";
  const INVALID = "Enter a valid duration.";

  it.each([
    ["", RANGE, INVALID],
    [" ", RANGE, INVALID],
    ["-1", RANGE, MIN],
    ["-0.000001", RANGE, MIN],
    ["NaN", INVALID, INVALID],
    ["Infinity", INVALID, INVALID],
    ["-Infinity", INVALID, INVALID],
    ["2x", INVALID, INVALID],
    ["0x10", INVALID, INVALID],
    ["1,5", INVALID, INVALID],
    ["1e20", RANGE, MAX],
  ])(
    "rejects an invalid edit %j only when enabled",
    (value, loginError, inactivityError) => {
      const expected = { login: loginError, inactivity: inactivityError };
      for (const kind of ["login", "inactivity"] as const) {
        const draft = { ...saved, value, unit: "days" };
        expect(resolveExpiration(kind, saved, draft)).toEqual({
          error: expected[kind],
        });
        expect(
          resolveExpiration(kind, saved, { ...draft, enabled: false }),
        ).toEqual({
          ...saved,
          enabled: false,
        });
      }
    },
  );

  it.each([
    ["0", "minutes"],
    ["0", "days"],
    ["-0", "minutes"],
  ])("accepts an edited %s %s as an immediate expiration", (value, unit) => {
    const draft = { enabled: true, value, unit };
    expect(resolveExpiration("inactivity", saved, draft)).toEqual({
      ...draft,
      seconds: 0,
    });
    expect(resolveExpiration("login", saved, draft)).toEqual({ error: RANGE });
  });

  it("allows enabling a stored 0", () => {
    const old = { seconds: 0, enabled: false, value: "0", unit: "minutes" };
    const enabled = { ...old, enabled: true };
    expect(resolveExpiration("inactivity", old, enabled)).toEqual(enabled);
  });

  it("requires a valid duration to enable a stored negative one", () => {
    const old = { seconds: -60, enabled: false, value: "-1", unit: "minutes" };
    expect(resolveExpiration("inactivity", old, old).seconds).toBe(-60);
    const enabled = { ...old, enabled: true };
    expect(resolveExpiration("inactivity", old, enabled)).toEqual({
      error: MIN,
    });
    expect(
      resolveExpiration("inactivity", old, { ...enabled, value: "5" }).seconds,
    ).toBe(300);
  });

  it("allows enabling a stored second and distinguishes overflow from a short edit", () => {
    const draft = { enabled: true, value: "0.02", unit: "minutes" };
    const old = { ...draft, enabled: false, seconds: 1 };
    expect(resolveExpiration("inactivity", old, draft).seconds).toBe(1);
    const resolve = (value: string) =>
      resolveExpiration("inactivity", old, {
        ...draft,
        value,
        unit: "seconds",
      });
    expect(resolve("9223372036").seconds).toBe(9223372036);
    expect(resolve("9223372037")).toEqual({
      error: "Enter a duration of at most 9,223,372,036 seconds.",
    });
  });

  it("applies login limits even when disabled", () => {
    const login = (value: string) =>
      resolveExpiration("login", saved, { ...saved, value });
    expect(login("1").seconds).toBe(3600);
    expect(login("4320").seconds).toBe(15552000);
    const range = { error: "Enter a duration between 1 hour and 180 days." };
    expect(login("0.9997")).toEqual(range);
    expect(login("4320.0003")).toEqual(range);
    const invalid = { ...saved, seconds: 3599, value: "1.00" };
    expect(resolveExpiration("login", invalid, invalid)).toEqual(range);
    expect(
      resolveExpiration(
        "login",
        { ...saved, seconds: 0 },
        { ...saved, enabled: false },
      ).seconds,
    ).toBe(86400);
  });
});

describe("an unedited stored inactivity duration that is enabled", () => {
  const resolve = (seconds: number) =>
    resolveExpiration(
      "inactivity",
      { enabled: true, seconds, value: "0", unit: "minutes" },
      { enabled: true, value: "0", unit: "minutes" },
    );

  it.each([
    [-60, "Enter a duration of 0 or more."],
    [-1, "Enter a duration of 0 or more."],
    [Number.NaN, "Enter a valid duration."],
    [Infinity, "Enter a valid duration."],
    [-Infinity, "Enter a valid duration."],
    [9_223_372_037, "Enter a duration of at most 9,223,372,036 seconds."],
  ])("is rejected at %s seconds", (seconds, error) => {
    expect(resolve(seconds)).toEqual({ error });
  });

  it.each([0, 1, 9_223_372_036])("is kept at %s seconds", (seconds) => {
    expect(resolve(seconds).seconds).toBe(seconds);
  });
});

describe("shouldResetDraft", () => {
  const submitted = { enabled: false, value: "5", unit: "hours" };

  it("resets a disabled draft nobody touched", () => {
    expect(shouldResetDraft({ enabled: false }, submitted, submitted)).toBe(
      true,
    );
  });

  it.each([
    ["saved as enabled", { enabled: true }, submitted],
    ["turned back on", { enabled: false }, { ...submitted, enabled: true }],
    ["value edited", { enabled: false }, { ...submitted, value: "6" }],
    ["unit edited", { enabled: false }, { ...submitted, unit: "days" }],
  ])("keeps the draft when %s", (_, saved, current) => {
    expect(shouldResetDraft(saved, submitted, current)).toBe(false);
  });
});

describe("rebaseExpiration", () => {
  const savedState = {
    enabled: true,
    seconds: 3600,
    value: "1",
    unit: "hours",
  };
  const server = { enabled: true, seconds: 1800 };
  const display = { value: "30", unit: "minutes" };
  const clean = { enabled: true, value: "1", unit: "hours" };

  it("does nothing while the server still matches the saved values", () => {
    expect(
      rebaseExpiration(
        savedState,
        clean,
        { enabled: true, seconds: 3600 },
        display,
      ),
    ).toBeUndefined();
  });

  it("moves an unedited draft and the baseline to the server values", () => {
    expect(rebaseExpiration(savedState, clean, server, display)).toEqual({
      saved: { enabled: true, seconds: 1800, value: "30", unit: "minutes" },
      draft: { enabled: true, value: "30", unit: "minutes" },
    });
  });

  it("keeps an edited duration, value and unit together, and moves the baseline", () => {
    const result = rebaseExpiration(
      savedState,
      { enabled: true, value: "2", unit: "hours" },
      server,
      display,
    );
    expect(result?.draft).toEqual({ enabled: true, value: "2", unit: "hours" });
    expect(result?.saved.seconds).toBe(1800);
  });

  it("keeps an edited flag while the duration follows the server", () => {
    const result = rebaseExpiration(
      savedState,
      { enabled: false, value: "1", unit: "hours" },
      server,
      display,
    );
    expect(result?.draft).toEqual({
      enabled: false,
      value: "30",
      unit: "minutes",
    });
  });

  it("follows a flag the server changed when the draft was not edited", () => {
    const result = rebaseExpiration(
      savedState,
      clean,
      { enabled: false, seconds: 3600 },
      { value: "1", unit: "hours" },
    );
    expect(result?.draft.enabled).toBe(false);
  });
});
