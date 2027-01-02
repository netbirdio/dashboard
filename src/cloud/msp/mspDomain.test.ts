import { describe, expect, it } from "vitest";
import { isValidMSPDomain, mspDomainFromEmail } from "@/cloud/msp/mspDomain";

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

describe("isValidMSPDomain", () => {
  it("checks every label, not only the ends of the domain", () => {
    for (const valid of ["acme.com", "my-acme.co.uk", "xn--bcher-kva.de"]) {
      expect(isValidMSPDomain(valid), valid).toBe(true);
    }
    for (const invalid of ["acme..com", "acme.-com", "acme-.com", "-a.com"]) {
      expect(isValidMSPDomain(invalid), invalid).toBe(false);
    }
  });
});
