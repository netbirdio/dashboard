import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import TenantsPage from "@/app/(dashboard)/(cloud)/tenants/page";
import SettingsPage from "@/app/(dashboard)/settings/page";
import DashboardLayout from "@/layouts/DashboardLayout";
import { mspInfo, tenants, tenantSwitcher } from "@/storybook/fixtures";
import {
  click,
  clickRole,
  dialog,
  findText,
  popover,
  row,
  settle,
  type,
  waitForSelector,
} from "@/storybook/platform";

/* MSP on a licensed self-hosted server: no plans, costs or invoices, and new
   tenants are active without a DNS challenge. */
const msp = {
  "GET /integrations/msp": mspInfo,
  "GET /integrations/msp/switcher": tenantSwitcher,
};

const meta: Meta = {
  title: "Pages/Platform/Self-hosted/MSP",
  parameters: { nextjs: { navigation: { pathname: "/tenants" } }, api: msp },
  render: () => (
    <DashboardLayout>
      <TenantsPage />
    </DashboardLayout>
  ),
};
export default meta;
type Story = StoryObj;

const loaded = async () => {
  await row("tenant-acme");
  await settle(600);
};

export const List: Story = { play: loaded };

export const TenantSwitcher: Story = {
  play: async () => {
    await loaded();
    await click((await findText("NetBird Managed Services")).closest("button"));
    await popover();
    await settle();
  },
};

export const EditTenant: Story = {
  play: async () => {
    await loaded();
    const buttons = (await row("tenant-acme")).querySelectorAll("button");
    await click(
      Array.from(buttons).find((b) => b.textContent?.trim() === "Edit"),
    );
    await findText("Update Tenant");
    await settle();
  },
};

/* No "Unlink" here, only "Delete". */
export const TenantMenu: Story = {
  play: async () => {
    await loaded();
    const buttons = (await row("tenant-acme")).querySelectorAll("button");
    await click(buttons[buttons.length - 1]);
    await popover();
    await settle();
  },
};

/* Only self-hosted servers return the login domains of a tenant. */
export const LoginDomains: Story = {
  parameters: {
    api: {
      "GET /integrations/msp/tenants": () =>
        tenants.map((tenant) => ({
          ...tenant,
          login_domains:
            tenant.id === "tenant-acme" ? ["acme.co.uk", "acme-labs.com"] : [],
        })),
    },
  },
  play: async () => {
    await EditTenant.play?.({} as never);
    await clickRole("button", "Add Domain");
    await settle();
  },
};

const addedTenant = {
  id: "tenant-aperture",
  name: "Aperture",
  domain: "aperture.example",
  dns_challenge: "",
  groups: [],
  activated_at: "2026-10-08T10:00:00Z",
  created_at: "2026-10-08T10:00:00Z",
  status: "active",
};
let isAdded = false;

const addTenant = async () => {
  await loaded();
  await clickRole("button", /Add Tenant/);
  const modal = await dialog();
  const [name, domain] = Array.from(modal.querySelectorAll("input"));
  await type(name, addedTenant.name);
  await type(domain, addedTenant.domain);
  await clickRole("button", "Continue");
  await clickRole("button", /Add Account/);
  await findText("Is this domain correct?");
};

export const ConfirmDomain: Story = {
  play: async () => {
    await addTenant();
    await settle();
  },
};

/* The new tenant is active in the response, so the flow ends in the list
   without asking for a DNS record or a plan. */
export const TenantAdded: Story = {
  parameters: {
    api: {
      "GET /integrations/msp/tenants": () =>
        isAdded ? [addedTenant, ...tenants] : tenants,
      "POST /integrations/msp/tenants": () => {
        isAdded = true;
        return addedTenant;
      },
    },
  },
  beforeEach: () => {
    isAdded = false;
  },
  play: async () => {
    await addTenant();
    await click(
      await waitForSelector("[data-testid='confirmation.confirm']"),
    );
    await row(addedTenant.id);
    await settle(600);
  },
};

const fillActivation = async () => {
  await type(await waitForSelector("[data-testid=msp-name]"), "NetBird MSP");
  await type(await waitForSelector("[data-testid=msp-domain]"), "msp.example");
};

export const Activation: Story = {
  parameters: {
    nextjs: {
      navigation: { pathname: "/settings", query: { tab: "msp" } },
    },
    // A function, because Storybook merges plain objects into the ones above.
    api: {
      "GET /integrations/msp": () => ({ can_activate: true }),
      "GET /integrations/msp/switcher": [],
    },
  },
  render: () => (
    <DashboardLayout>
      <SettingsPage />
    </DashboardLayout>
  ),
  play: async () => {
    await fillActivation();
    await settle(600);
  },
};

export const ConfirmActivation: Story = {
  ...Activation,
  play: async () => {
    await fillActivation();
    await click(await waitForSelector("[data-testid=msp-activate]"));
    await findText("Is this domain correct?");
    await settle();
  },
};
