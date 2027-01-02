import { describe, expect, it } from "vitest";
import { TenantListItem } from "@/cloud/msp/interfaces/Tenant";
import { switcherItems } from "@/cloud/msp/switcherItems";

const account = (id: string, name: string) =>
  ({ id, name, domain: `${id}.example` }) as TenantListItem;

const msp = account("msp", "Provider");
const alpha = account("alpha", "Alpha");
const beta = account("beta", "Beta Works");
const tenants = [alpha, beta];

describe("switcherItems", () => {
  it("lists the MSP first inside a tenant, without the current tenant", () => {
    expect(switcherItems(tenants, msp, alpha, "")).toEqual([msp, beta]);
  });

  it("lists only tenants inside the MSP", () => {
    expect(switcherItems(tenants, msp, undefined, "")).toEqual(tenants);
  });

  // Enter opens the first item.
  it("leaves the MSP out when it doesn't match the search", () => {
    expect(switcherItems(tenants, msp, alpha, "beta works")).toEqual([beta]);
  });

  it("finds the MSP by name or domain", () => {
    expect(switcherItems(tenants, msp, alpha, "PROV")).toEqual([msp]);
    expect(switcherItems(tenants, msp, alpha, "msp.ex")).toEqual([msp]);
  });
});
