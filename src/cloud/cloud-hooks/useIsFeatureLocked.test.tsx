import { renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useIsFeatureLocked } from "./useIsFeatureLocked";

const license = vi.hoisted(() => ({
  result: { isLicensed: false, isUnknown: false },
}));

vi.mock("@/hooks/useIsLicensed", () => ({
  useIsLicensed: () => license.result,
}));
vi.mock("@/cloud/cloud-hooks/useTrial", () => ({ useTrial: () => ({}) }));
vi.mock("@/contexts/BillingProvider", () => ({ useBilling: () => ({}) }));
vi.mock("@utils/netbird", () => ({
  isNetBirdCloud: () => false,
  testEditionOverride: () => undefined,
}));

const isLocked = (feature: "MSP" | "EDR") =>
  renderHook(() => useIsFeatureLocked(feature)).result.current;

describe("useIsFeatureLocked on self-hosted", () => {
  beforeEach(() => vi.stubEnv("APP_ENV", "production"));
  afterEach(() => vi.unstubAllEnvs());

  // The tenants page loads in this state, so a lock would block its table.
  it("keeps only MSP usable when the license check has no answer", () => {
    license.result = { isLicensed: false, isUnknown: true };
    expect(isLocked("MSP")).toBe(false);
    expect(isLocked("EDR")).toBe(true);
  });

  it("locks MSP without a license", () => {
    license.result = { isLicensed: false, isUnknown: false };
    expect(isLocked("MSP")).toBe(true);
  });
});
