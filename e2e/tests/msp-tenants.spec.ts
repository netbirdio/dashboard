/**
 * MSP on a licensed self-hosted server, from activation to deleting a tenant.
 *
 * Activation can't be taken back from the dashboard, so on a server where MSP is
 * already active that test is skipped and the rest still runs.
 */
import { expect, type Page, test } from "@playwright/test";
import {
  createGroup,
  createTenant,
  deleteGroup,
  deleteTenantsByDomain,
  getCurrentUser,
  listGroups,
  updateUserAutoGroups,
} from "../helpers/api";
import { loginToApp, navigateTo } from "../helpers/auth";
import { visitByNavigation } from "../helpers/navigation";
import { generateRandomName } from "../helpers/utils";

const suffix = generateRandomName();
const managersPrefix = "msp-managers-";
const managers = `${managersPrefix}${suffix}`;
const tenant = { name: `Tenant ${suffix}`, domain: `tenant-${suffix}.test` };
const other = { name: `Other ${suffix}`, domain: `other-${suffix}.test` };
const renamed = `Renamed ${suffix}`;

/** Removes what this spec creates, also after a failed or an earlier run. */
async function cleanupMSPFixtures(page: Page) {
  await deleteTenantsByDomain(page, /^(tenant|other)-\w+\.test$/);
  const groups = (await listGroups(page)).filter((g) =>
    g.name.startsWith(managersPrefix),
  );
  if (groups.length === 0) return;
  // A group can't be deleted while a user has it as auto-group.
  const ids = new Set(groups.map((g) => g.id));
  const owner = await getCurrentUser(page);
  await updateUserAutoGroups(
    page,
    owner,
    owner.auto_groups.filter((id) => !ids.has(id)),
  );
  for (const g of groups) await deleteGroup(page, g.id);
}

test.describe.serial("MSP tenants @msp", () => {
  let page: Page;
  const billingCalls: string[] = [];

  // Its own page, because a tenant that stays selected would break other specs.
  test.beforeAll(async ({ browser }) => {
    const context = await browser.newContext({
      storageState: "e2e/fixtures/auth/owner.json",
    });
    page = await context.newPage();
    page.on("request", (request) => {
      if (request.url().includes("/api/integrations/billing/")) {
        billingCalls.push(new URL(request.url()).pathname);
      }
    });
    await loginToApp(page, "owner");
  });

  test.afterAll(async () => {
    try {
      await cleanupMSPFixtures(page);
    } finally {
      await page.context().close();
    }
  });

  const tenantRow = (name: string) =>
    page.locator("tr").filter({ hasText: name });

  const switcher = () => page.getByTestId("msp-tenants-switcher");

  const switchAccount = async (to: string) => {
    await switcher().click();
    await page
      .getByRole("dialog")
      .getByRole("button")
      .filter({ hasText: to })
      .click();
    await page.waitForURL("**/peers");
    await expect(switcher()).toContainText(to);
  };

  test("Should activate MSP, but not for a public email domain", async () => {
    await navigateTo(page, "/settings?tab=authentication");
    await expect(page.getByTestId("settings-tab-permissions")).toBeVisible();
    const tab = page.getByTestId("settings-tab-msp");
    const tenants = page
      .getByTestId("left-navigation-item")
      .getByText("Tenants", { exact: true });
    await expect(tab.or(tenants)).toBeVisible();
    test.skip(await tenants.isVisible(), "MSP is already active");

    await tab.click();
    await page.getByTestId("msp-name").fill("Test MSP");
    await page.getByTestId("msp-domain").fill("gmail.com");
    await page.getByTestId("msp-activate").click();
    await page.getByTestId("confirmation.confirm").click();
    await expect(page.getByText(/public email domain/)).toBeVisible();

    await page.getByTestId("msp-domain").fill("msp.test");
    await page.getByTestId("msp-activate").click();
    await page.getByTestId("confirmation.confirm").click();
    await page.waitForURL("**/tenants");
    await expect(tenants).toBeVisible();
  });

  test("Should add a tenant without a domain check", async () => {
    // Members of a tenant's groups are the only MSP users who can enter it.
    const group = await createGroup(page, managers);
    const owner = await getCurrentUser(page);
    await updateUserAutoGroups(page, owner, [...owner.auto_groups, group.id]);

    await navigateTo(page, "/tenants");
    await page.getByRole("button", { name: "Add Tenant" }).first().click();
    const modal = page.getByRole("dialog").filter({ hasText: "Add Tenant" });
    await modal.getByPlaceholder("Acme Inc.").fill(tenant.name);
    await modal.getByPlaceholder("acme.de").fill(tenant.domain);
    await modal.getByRole("button", { name: "Continue" }).click();
    await modal.getByRole("button", { name: "Add Group" }).click();
    const search = page.getByTestId("group-selector-dropdown-search");
    await search.fill(managers);
    await page
      .getByRole("dialog")
      .last()
      .getByTestId("group-badge")
      .filter({ hasText: managers })
      .click();
    await search.press("Escape");
    await expect(modal.getByText(managers)).toBeVisible();
    await modal.getByRole("button", { name: "Add Account" }).click();
    await page.getByTestId("confirmation.confirm").click();

    await expect(modal).not.toBeVisible();
    await expect(page.getByRole("dialog")).not.toBeVisible();
    await expect(tenantRow(tenant.name)).toContainText(tenant.domain);
    await expect(
      tenantRow(tenant.name).getByRole("button", { name: "Verify Domain" }),
    ).not.toBeVisible();
  });

  test("Should refuse a second tenant with the same domain", async () => {
    await page.getByRole("button", { name: "Add Tenant" }).first().click();
    const modal = page.getByRole("dialog").filter({ hasText: "Add Tenant" });
    await modal.getByPlaceholder("Acme Inc.").fill(`Again ${suffix}`);
    await modal.getByPlaceholder("acme.de").fill(tenant.domain);
    await modal.getByRole("button", { name: "Continue" }).click();
    const response = page.waitForResponse(
      (r) =>
        r.url().endsWith("/msp/tenants") && r.request().method() === "POST",
    );
    await modal.getByRole("button", { name: "Add Account" }).click();
    await page.getByTestId("confirmation.confirm").click();
    expect((await response).status()).toBe(409);
    await expect(page.getByText(/Code 409/)).toBeVisible();
    await expect(modal).toBeVisible();
    await modal.getByTestId("modal-close").click();
    await expect(tenantRow(`Again ${suffix}`)).not.toBeVisible();
  });

  test("Should keep showing the password of the first user of a tenant", async () => {
    const email = `first@${tenant.domain}`;
    await switchAccount(tenant.name);
    await visitByNavigation(page, "Users");
    await page
      .getByRole("button", { name: /Add User|Invite User/ })
      .first()
      .click();
    const modal = page.getByRole("dialog");
    await modal.getByRole("tab", { name: "Create User" }).click();
    await modal.getByPlaceholder("John Doe").fill("First User");
    await modal.getByPlaceholder("hello@netbird.io").fill(email);
    await modal.getByRole("button", { name: "Create User" }).click();

    // The list replaces the empty state, which holds the button, when it reloads.
    const created = page.getByText("User created successfully!");
    await expect(created).toBeVisible();
    await expect(page.locator("tr").filter({ hasText: email })).toBeVisible();
    await expect(created).toBeVisible();
    await page.getByRole("button", { name: "Copy & Close" }).click();
    await expect(created).not.toBeVisible();
    await switchAccount("MSP");
  });

  test("Should open the tenant that matches the search on Enter", async () => {
    const group = (await listGroups(page)).find((g) => g.name === managers);
    await createTenant(page, other, group!.id);
    await page.reload();
    await switchAccount(tenant.name);
    await switcher().click();
    await page.getByPlaceholder("Search by name or domain...").fill(other.name);
    await page.keyboard.press("Enter");
    await expect(switcher()).toContainText(other.name);
    await switchAccount("MSP");
  });

  test("Should invite a user into the tenant and switch back", async ({
    browser,
  }) => {
    const email = `user@${tenant.domain}`;
    const password = "testMe123@";
    const userRow = page.locator("tr").filter({ hasText: email });

    await switchAccount(tenant.name);
    await expect(
      page.getByTestId("left-navigation-item").getByText("Tenants"),
    ).not.toBeVisible();

    await visitByNavigation(page, "Users");
    await page
      .getByRole("button", { name: /Add User|Invite User/ })
      .first()
      .click();
    await page.getByPlaceholder("John Doe").fill("Tenant User");
    await page.getByPlaceholder("hello@netbird.io").fill(email);
    await page.getByRole("button", { name: "Create Invite Link" }).click();
    const link = await page.getByText(/\/invite\?token=/).innerText();
    await page.getByRole("button", { name: "Copy & Close" }).click();

    const context = await browser.newContext();
    try {
      const invited = await context.newPage();
      await invited.goto(link.trim());
      const fields = invited.locator("input[type=password]");
      await fields.first().fill(password);
      await fields.last().fill(password);
      await invited.locator("button[type=submit]").click();
      await invited.getByRole("button", { name: "Go to Login" }).click();
      // With a login provider on the server, the email page comes first.
      const login = invited.locator("input[id=login]");
      const passwordLink = invited.getByRole("link", {
        name: "Sign in with a password",
      });
      await expect(login.or(passwordLink)).toBeVisible();
      if (await passwordLink.isVisible()) await passwordLink.click();
      await login.fill(email);
      await invited.locator("input[id=password]").fill(password);
      const currentUser = invited.waitForResponse(
        (r) => r.url().endsWith("/api/users/current") && r.ok(),
      );
      await invited.locator("button[id=submit-login]").click();
      expect((await (await currentUser).json()).email).toBe(email);
    } finally {
      await context.close();
    }

    await page.reload();
    await expect(userRow).toBeVisible();

    await switchAccount("MSP");
    await visitByNavigation(page, "Users");
    await expect(page.getByTestId("user-name-cell").first()).toBeVisible();
    await expect(userRow).not.toBeVisible();
  });

  test("Should rename the tenant", async () => {
    await visitByNavigation(page, "Tenants");
    await tenantRow(tenant.name).getByRole("button", { name: "Edit" }).click();
    const modal = page.getByRole("dialog").filter({ hasText: "Update Tenant" });
    await modal.getByPlaceholder("Acme Inc.").fill(renamed);
    await modal.getByRole("button", { name: "Save Changes" }).click();
    await expect(modal).not.toBeVisible();
    await page.reload();
    await expect(tenantRow(renamed)).toContainText(tenant.domain);
  });

  test("Should add a login domain, but not one that is in use", async () => {
    const loginDomain = `group-${suffix}.test`;
    const edit = () =>
      tenantRow(renamed).getByRole("button", { name: "Edit" }).click();
    const modal = page.getByRole("dialog").filter({ hasText: "Update Tenant" });
    const save = modal.getByRole("button", { name: "Save Changes" });
    const inputs = modal.getByTestId("domain-input");

    await edit();
    await modal.getByTestId("add-login-domain").click();
    await inputs.fill("msp.test");
    await save.click();
    await expect(page.getByText(/same as MSP account domain/i)).toBeVisible();
    await expect(modal).toBeVisible();
    await inputs.fill(loginDomain);
    await save.click();
    await expect(modal).not.toBeVisible();

    await page.reload();
    await edit();
    await expect(inputs).toHaveValue(loginDomain);
    await modal.getByTestId("domain-input-remove").click();
    await save.click();
    await expect(modal).not.toBeVisible();
    await page.reload();
    await edit();
    await expect(modal.getByTestId("add-login-domain")).toBeVisible();
    await expect(inputs).toHaveCount(0);
    await modal.getByTestId("modal-close").click();
  });

  test("Should delete the tenant", async () => {
    await tenantRow(renamed).getByRole("button").last().click();
    await page.getByRole("menuitem", { name: "Delete" }).click();
    await page.getByTestId("confirmation.confirm").click();
    await expect(tenantRow(renamed)).not.toBeVisible();
    await page.reload();
    await expect(
      page.getByRole("button", { name: "Add Tenant" }).first(),
    ).toBeVisible();
    await expect(tenantRow(renamed)).not.toBeVisible();
  });

  test("Should not use the billing API of NetBird Cloud", async () => {
    expect([...new Set(billingCalls)]).toEqual([]);
  });
});
