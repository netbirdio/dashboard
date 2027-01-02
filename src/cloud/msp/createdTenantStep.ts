import { TenantDNSResponse, TenantStatus } from "@/cloud/msp/interfaces/Tenant";

export type CreatedTenantStep =
  | "request-access"
  | "verify-domain"
  | "done"
  | "not-active";

/**
 * What the add-tenant flow does after the server created a tenant. Servers
 * that don't verify domains return an active tenant without a DNS challenge.
 */
export const createdTenantStep = (
  tenant?: Partial<TenantDNSResponse>,
): CreatedTenantStep => {
  if (tenant?.status === TenantStatus.Existing) return "request-access";
  if (tenant?.status === TenantStatus.Active) return "done";
  if (tenant?.dns_challenge) return "verify-domain";
  return "not-active";
};
