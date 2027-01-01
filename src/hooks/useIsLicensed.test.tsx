import { renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useIsLicensed } from "./useIsLicensed";

const probe = vi.hoisted(() => ({
  result: {} as { data?: unknown; error?: { code?: number } },
}));

vi.mock("@utils/api", () => ({
  default: () => ({ isLoading: false, ...probe.result }),
}));
vi.mock("@utils/config", () => ({
  default: () => ({ apiOrigin: "https://api.example" }),
}));
vi.mock("@utils/netbird", () => ({
  hasLicensedFlag: () => false,
  testEditionOverride: () => undefined,
}));

const cached = () => {
  const raw = localStorage.getItem("netbird-licensed:https://api.example");
  return raw ? JSON.parse(raw).value : undefined;
};

afterEach(() => localStorage.clear());

describe("useIsLicensed", () => {
  it.each([
    ["an answer", { data: [] }, true],
    ["a refusal", { error: { code: 403 } }, true],
    ["a missing endpoint", { error: { code: 404 } }, false],
  ])("remembers %s", (_, result, licensed) => {
    probe.result = result;
    const { result: hook } = renderHook(() => useIsLicensed());
    expect(hook.current).toMatchObject({
      isLicensed: licensed,
      isUnknown: false,
    });
    expect(cached()).toBe(licensed);
  });

  // Caching this hid paid features for 10 minutes after one failed request.
  it.each([
    ["a 502", { error: { code: 502 } }],
    ["a network error", { error: {} }],
  ])("doesn't remember %s", (_, result) => {
    probe.result = result;
    const { result: hook } = renderHook(() => useIsLicensed());
    expect(hook.current).toMatchObject({ isLicensed: false, isUnknown: true });
    expect(cached()).toBeUndefined();
  });
});
