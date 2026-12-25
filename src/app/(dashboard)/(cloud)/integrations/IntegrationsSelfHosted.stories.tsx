import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, waitFor } from "storybook/test";
import IntegrationsPage from "@/app/(dashboard)/(cloud)/integrations/page";
import DashboardLayout from "@/layouts/DashboardLayout";
import { account } from "@/storybook/fixtures";
import { cards, openCard, walk } from "@/storybook/integrations";
import {
  click,
  clickRole,
  clickText,
  dialog,
  findText,
  settle,
  waitForSelector,
} from "@/storybook/platform";

/* The Okta sync card on self-hosted NetBird. Without the embedded IdP it has no
   setup and points to Generic SCIM; with it, the setup starts by picking an Okta
   connector from Settings > Identity Providers, and creates the integration
   when the admin confirms one. */
const meta: Meta = {
  title: "Pages/Platform/Integrations/Okta Self-hosted",
  render: () => (
    <DashboardLayout>
      <IntegrationsPage />
    </DashboardLayout>
  ),
};
export default meta;
type Story = StoryObj;

const OKTA_CARD = 3;
const CONNECTOR = "idp-okta";

const embedded = {
  ...account,
  settings: { ...account.settings, embedded_idp_enabled: true },
};

const unconfigured = {
  "GET /integrations/google-idp": [],
  "GET /integrations/azure-idp": [],
  "GET /integrations/okta-scim-idp": [],
  "GET /integrations/scim-idp": [],
};

const created = {
  id: "okta-1",
  enabled: true,
  group_prefixes: [],
  user_group_prefixes: [],
  auth_token: "nbs_storybook0000000000000000000000000000",
  connection_name: CONNECTOR,
  connector_id: CONNECTOR,
};

const at = (api: Record<string, unknown>) => ({
  nextjs: {
    navigation: {
      pathname: "/integrations",
      query: { tab: "identity-provider" },
    },
  },
  api,
});

const withEmbeddedIdP = (api: Record<string, unknown> = {}) =>
  at({
    "GET /accounts": [embedded],
    "GET /accounts/:id": embedded,
    ...unconfigured,
    ...api,
  });

const loaded = async () => {
  await cards();
  await settle(500);
};

const pickConnector = async () => {
  await click(await waitForSelector("[role=dialog] [role=combobox]"));
  await clickRole("option", /Okta \(Contractors\)/);
  await settle();
};

/* Self-hosted without the embedded IdP: no Okta connector to pick, so the card
   shows a status button that leads to the Generic SCIM card. */
export const IdpOktaUnavailable: Story = {
  parameters: at(unconfigured),
  play: async () => {
    await loaded();
    await findText("Embedded IdP Required");
  },
};

/* With the embedded IdP the card offers its setup like on NetBird Cloud. */
export const IdpOktaConnectorCard: Story = {
  parameters: withEmbeddedIdP(),
  play: async () => {
    await loaded();
    await findText("Connect Okta");
  },
};

/* The first step: pick the Okta connector the integration syncs into. */
export const IdpOktaConnectorSetup: Story = {
  parameters: withEmbeddedIdP(),
  play: async () => {
    await loaded();
    await openCard(OKTA_CARD);
    await pickConnector();
    await settle(400);
  },
};

/* Confirming the connector creates the integration; the SCIM step then shows
   the server's SCIM base URL next to the token. */
export const IdpOktaConnectorSetupToken: Story = {
  parameters: withEmbeddedIdP({
    "POST /integrations/okta-scim-idp": created,
  }),
  play: async () => {
    await loaded();
    await openCard(OKTA_CARD);
    await pickConnector();
    await clickText("Continue");
    await findText("Required Permissions");
    await walk(2);
    await findText("Base URL");
  },
};

/* A failed create keeps the admin on the connector step, with Continue
   enabled again to retry it; the app shows the server's error as a toast. */
export const IdpOktaConnectorSetupFailed: Story = {
  parameters: withEmbeddedIdP({
    "POST /integrations/okta-scim-idp": () =>
      new Response(
        JSON.stringify({ message: "connector not found", code: 404 }),
        { status: 404, headers: { "content-type": "application/json" } },
      ),
  }),
  play: async () => {
    await loaded();
    await openCard(OKTA_CARD);
    await pickConnector();
    await clickText("Continue");
    // Stories mount no toaster, so the error itself is not on screen here.
    const modal = await dialog();
    await waitFor(() => {
      const next = Array.from(modal.querySelectorAll("button")).find(
        (b) => b.textContent?.trim() === "Continue",
      );
      expect(next?.disabled).toBe(false);
    });
    await findText(/Select your identity provider connector/);
    expect(modal.textContent).not.toMatch(/Required Permissions/);
    await settle(400);
  },
};
