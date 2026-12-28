import { TenantStatus } from "@/cloud/msp/interfaces/Tenant";

export interface MSP {
  id: string;
  activated_at: string;
  domain?: string;
  name: string;

  parent?: string;
  parent_name: string;
  parent_domain: string;

  parent_owner_name?: string;
  parent_owner_email?: string;

  status: TenantStatus;

  // Set for accounts that are not an MSP yet, when the server lets the caller
  // activate MSP without an invitation.
  can_activate?: boolean;

  reseller_status?: "active" | "invited";
}
