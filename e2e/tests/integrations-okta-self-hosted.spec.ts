/**
 * The Okta sync card on self-hosted NetBird (licensed, not Cloud).
 *
 * Self-hosted has no auth service to learn an Okta SSO connection from, so the
 * card works from the embedded IdP: the setup picks an Okta connector and
 * creates the integration when the admin confirms it. Without the embedded IdP
 * the card has no setup and leads to the Generic SCIM card instead.
 *
 * The test environment has neither the embedded IdP nor an Okta connector, so
 * the account setting, the connector list and the Okta integration endpoints
 * are mocked; the edition comes from the `netbird-test-edition` override.
 */
import { expect, type Browser, type Page, test } from "@playwright/test";
import { loginToApp, navigateTo } from "../helpers/auth";

const CONNECTOR = {
  id: "okta-e2e-connector",
  type: "okta",
  name: "E2E Okta",
  issuer: "https://e2e.okta.test",
  client_id: "0oa-e2e",
  redirect_url: "http://localhost:1337/oauth2/callback",
};

const TOKEN = "nbs_e2e0000000000000000000000000000000000";

type Mocks = { createBodies: unknown[] };

async function mockSelfHosted(
  page: Page,
  { embeddedIdP, failFirstCreate }: { embeddedIdP: boolean; failFirstCreate?: boolean },
): Promise<Mocks> {
  const mocks: Mocks = { createBodies: [] };

  const withEmbeddedIdP = (account: any) =>
    account
      ? {
          ...account,
          settings: { ...account.settings, embedded_idp_enabled: embeddedIdP },
        }
      : account;

  await page.route(/\/api\/accounts(\/[^/?]+)?(\?.*)?$/, async (route) => {
    if (route.request().method() !== "GET") return route.continue();
    const response = await route.fetch();
    let body: any;
    try {
      body = await response.json();
    } catch (e) {
      return route.fulfill({ response });
    }
    const json = Array.isArray(body)
      ? body.map(withEmbeddedIdP)
      : withEmbeddedIdP(body);
    return route.fulfill({ response, json });
  });

  await page.route("**/api/identity-providers", (route) =>
    route.request().method() === "GET"
      ? route.fulfill({ json: [CONNECTOR] })
      : route.continue(),
  );

  let created: object | undefined;
  await page.route("**/api/integrations/okta-scim-idp", (route) => {
    const request = route.request();
    if (request.method() === "GET") {
      return route.fulfill({ json: created ? [created] : [] });
    }
    if (request.method() !== "POST") return route.continue();
    mocks.createBodies.push(request.postDataJSON());
    if (failFirstCreate && mocks.createBodies.length === 1) {
      return route.fulfill({
        status: 404,
        json: { message: "connector not found", code: 404 },
      });
    }
    created = {
      id: "okta-e2e",
      enabled: true,
      group_prefixes: [],
      user_group_prefixes: [],
      auth_token: TOKEN,
      connection_name: CONNECTOR.id,
      connector_id: CONNECTOR.id,
    };
    return route.fulfill({ json: created });
  });

  return mocks;
}

async function openSelfHosted(
  browser: Browser,
  options: { embeddedIdP: boolean; failFirstCreate?: boolean },
) {
  const context = await browser.newContext({
    storageState: "e2e/fixtures/auth/owner.json",
  });
  await context.addInitScript(() => {
    try {
      window.localStorage.setItem("netbird-test-edition", "licensed");
    } catch (e) {}
  });
  const page = await context.newPage();
  const mocks = await mockSelfHosted(page, options);
  await loginToApp(page, "owner");
  await navigateTo(page, "/integrations?tab=identity-provider");
  await expect(page.getByText("Identity Provider Sync").first()).toBeVisible();
  return { page, mocks, close: () => context.close() };
}

async function pickConnector(page: Page) {
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("combobox").click({ force: true });
  await page.getByRole("option", { name: CONNECTOR.name }).click();
  return dialog;
}

test.describe.serial("Okta sync on self-hosted @test-build", () => {
  test("without the embedded IdP the card leads to Generic SCIM", async ({
    browser,
  }) => {
    const { page, close } = await openSelfHosted(browser, {
      embeddedIdP: false,
    });
    try {
      await expect(
        page.getByRole("button", { name: "Connect Okta" }),
      ).toHaveCount(0);
      await page
        .getByRole("button", { name: "Embedded IdP Required" })
        .click({ force: true });
      await expect(
        page
          .locator("#integration-generic-scim")
          .getByRole("button", { name: "Connect Generic SCIM" }),
      ).toBeFocused();
    } finally {
      await close();
    }
  });

  test("confirming the connector creates the integration and shows the SCIM base URL", async ({
    browser,
  }) => {
    const { page, mocks, close } = await openSelfHosted(browser, {
      embeddedIdP: true,
    });
    try {
      await page.getByRole("button", { name: "Connect Okta" }).click();
      const dialog = await pickConnector(page);

      // Nothing is created before the admin confirms a connector.
      expect(mocks.createBodies).toHaveLength(0);
      await dialog.getByRole("button", { name: "Continue" }).click();
      await expect(dialog.getByText("Required Permissions")).toBeVisible();
      expect(mocks.createBodies).toEqual([
        { connection_name: CONNECTOR.id, connector_id: CONNECTOR.id },
      ]);

      await dialog.getByRole("button", { name: "Get Started" }).click();
      await dialog.getByRole("button", { name: "Continue" }).click();
      await expect(dialog.getByText("Enable Okta SCIM in NetBird")).toBeVisible();
      await expect(dialog.getByText(/\/api\/scim\/v2$/)).toBeVisible();
      await expect(dialog.getByText(TOKEN.slice(0, 12))).toBeVisible();
    } finally {
      await close();
    }
  });

  test("a failed create stays on the connector step and Continue retries it", async ({
    browser,
  }) => {
    const { page, mocks, close } = await openSelfHosted(browser, {
      embeddedIdP: true,
      failFirstCreate: true,
    });
    try {
      await page.getByRole("button", { name: "Connect Okta" }).click();
      const dialog = await pickConnector(page);
      const next = dialog.getByRole("button", { name: "Continue" });

      await next.click();
      await expect(page.getByText(/Connector not found/)).toBeVisible();
      await expect(next).toBeEnabled();
      await expect(dialog.getByText("Required Permissions")).toHaveCount(0);

      await next.click();
      await expect(dialog.getByText("Required Permissions")).toBeVisible();
      expect(mocks.createBodies).toHaveLength(2);
    } finally {
      await close();
    }
  });
});
