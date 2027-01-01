import { describe, expect, it } from "vitest";
import { createdTenantStep } from "@/cloud/msp/createdTenantStep";
import { TenantStatus } from "@/cloud/msp/interfaces/Tenant";

describe("createdTenantStep", () => {
  it("asks for access when the account already exists", () => {
    expect(createdTenantStep({ status: TenantStatus.Existing })).toBe(
      "request-access",
    );
  });

  it("verifies the domain of a pending tenant with a challenge", () => {
    expect(
      createdTenantStep({ status: TenantStatus.Pending, dns_challenge: "abc" }),
    ).toBe("verify-domain");
  });

  it("is done when the server activated the tenant right away", () => {
    expect(
      createdTenantStep({ status: TenantStatus.Active, dns_challenge: "" }),
    ).toBe("done");
  });

  it("does not wait for a challenge that never came", () => {
    expect(
      createdTenantStep({ status: TenantStatus.Pending, dns_challenge: "" }),
    ).toBe("not-active");
    expect(createdTenantStep({})).toBe("not-active");
    expect(createdTenantStep(undefined)).toBe("not-active");
  });
});
