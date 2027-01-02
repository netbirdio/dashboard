import { describe, expect, it } from "vitest";
import {
  areLoginDomainsValid,
  isLoginDomainValid,
  loginDomainNames,
} from "./loginDomains";

const rows = (...names: string[]) =>
  names.map((name, i) => ({ id: String(i), name }));

describe("login domains", () => {
  it("leaves out empty rows, so removing every domain saves an empty list", () => {
    expect(loginDomainNames(rows("", " acme.com ", "  "))).toEqual([
      "acme.com",
    ]);
    expect(loginDomainNames(rows(""))).toEqual([]);
  });

  it("checks every row, not only the last one that changed", () => {
    expect(areLoginDomainsValid(rows("acme.com", "", "acme.co.uk"))).toBe(true);
    for (const invalid of ["*.acme.com", "acme", "acme.com.", "a b.com"]) {
      expect(areLoginDomainsValid(rows(invalid, "acme.com"))).toBe(false);
    }
  });

  it("accepts a pasted domain with spaces around it, as it is saved trimmed", () => {
    expect(isLoginDomainValid(" acme.com ")).toBe(true);
    expect(isLoginDomainValid("  ")).toBe(true);
    expect(isLoginDomainValid("acme..com")).toBe(false);
  });
});
