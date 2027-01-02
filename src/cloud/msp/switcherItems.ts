import { TenantListItem } from "@/cloud/msp/interfaces/Tenant";

const matches = (item: TenantListItem, query: string) =>
  item.name.toLowerCase().includes(query) ||
  item.domain.toLowerCase().includes(query);

/**
 * The accounts the switcher offers: every account except the current one, with
 * the MSP first. Enter opens the first one, so all of them must match.
 */
export const switcherItems = (
  tenants: TenantListItem[],
  mspAccount: TenantListItem,
  currentAccount: TenantListItem | undefined,
  search: string,
) => {
  const accounts = currentAccount
    ? [mspAccount, ...tenants.filter((t) => t.id !== currentAccount.id)]
    : tenants;
  const query = search.trim().toLowerCase();
  return query ? accounts.filter((a) => matches(a, query)) : accounts;
};
