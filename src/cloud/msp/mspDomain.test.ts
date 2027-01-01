import { describe, expect, it } from "vitest";
import { mspDomainFromEmail } from "@/cloud/msp/mspDomain";

describe("mspDomainFromEmail", () => {
  it("returns the lowercased domain", () => {
    expect(mspDomainFromEmail("Owner@NetBird.io")).toBe("netbird.io");
  });

  it("returns nothing when there is no domain an MSP can use", () => {
    expect(mspDomainFromEmail(undefined)).toBe("");
    expect(mspDomainFromEmail("owner")).toBe("");
    expect(mspDomainFromEmail("owner@localhost")).toBe("");
  });
});
