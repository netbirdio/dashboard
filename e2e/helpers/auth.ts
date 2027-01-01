/**
 * Login helper for Playwright tests.
 *
 * The OIDC library (@axa-fr/react-oidc) uses a service worker for token
 * management, so storageState alone can't restore a session. Each test
 * goes through the OIDC redirect flow. IdP session cookies from
 * storageState make re-auth fast (account selection, no credentials).
 *
 * Two IdPs are supported: Zitadel in the local test environment, and the
 * embedded Dex IdP of a self-hosted `netbird-server` (see `e2e/helpers/target.ts`).
 */
import type { Page } from "@playwright/test";
import { expect } from "@playwright/test";
import { clearScrollLock } from "./utils";

export type TestUser = "owner" | "user";

const defaultCredentials: Record<
  TestUser,
  { username: string; password: string }
> = {
  owner: { username: "owner@localhost.test", password: "testMe123@" },
  user: { username: "user@localhost.test", password: "testMe123@" },
};

export function credentialsFor(user: TestUser): {
  username: string;
  password: string;
} {
  const prefix = `NETBIRD_E2E_${user.toUpperCase()}`;
  return {
    username:
      process.env[`${prefix}_EMAIL`] || defaultCredentials[user].username,
    password:
      process.env[`${prefix}_PASSWORD`] || defaultCredentials[user].password,
  };
}

/**
 * Navigate to the app, authenticate via the IdP, and wait for the app to load.
 */
export async function loginToApp(
  page: Page,
  user: TestUser = "owner",
  opts: { expectOnboarding?: boolean } = {},
) {
  const { username, password } = credentialsFor(user);

  await page.goto("/");

  // The app either loads directly or redirects to the IdP.
  // Use locators that match either outcome — Playwright auto-waits.
  const appReady = page.getByTestId("left-navigation-item").first();
  const setupModal = page.getByTestId("setup-netbird-modal");
  const approvalPending = page.getByTestId("pending-approval");
  const onboarding = page.getByText("Add new device to your network");
  const selectAccount = page.getByText("Select account");
  const loginInput = page.locator("input[id=loginName]");
  const passwordInput = page.locator("input[id=password]");
  // Dex lists a connector picker when more than one connector exists, with the
  // local (email) connector first, and asks for email and password on one form.
  const dexConnector = page.locator("a.nb-btn-connector").first();
  const dexLoginInput = page.locator("input[id=login]");
  // With MSP active, a page that asks for the email address can come first.
  const dexPasswordLink = page.locator("a.nb-link", {
    hasText: "Sign in with a password",
  });

  // Wait for any of these outcomes
  const which = await Promise.race([
    appReady.waitFor({ timeout: 20_000 }).then(() => "app" as const),
    setupModal.waitFor({ timeout: 20_000 }).then(() => "modal" as const),
    approvalPending
      .waitFor({ timeout: 20_000 })
      .then(() => "approval" as const),
    onboarding.waitFor({ timeout: 20_000 }).then(() => "onboarding" as const),
    selectAccount.waitFor({ timeout: 20_000 }).then(() => "select" as const),
    loginInput.waitFor({ timeout: 20_000 }).then(() => "login" as const),
    passwordInput.waitFor({ timeout: 20_000 }).then(() => "password" as const),
    dexConnector.waitFor({ timeout: 20_000 }).then(() => "dex-picker" as const),
    dexLoginInput.waitFor({ timeout: 20_000 }).then(() => "dex" as const),
    dexPasswordLink
      .waitFor({ timeout: 20_000 })
      .then(() => "dex-email" as const),
  ]);

  if (which === "app") {
    return;
  }

  if (which === "modal") {
    // Onboarding tests render a full-screen overlay over the setup modal;
    // clicking modal-close would be pointer-intercepted, so leave it be.
    if (opts.expectOnboarding) return;
    await setupModal.getByTestId("modal-close").click();
    await expect(setupModal).not.toBeVisible();
    return;
  }

  if (which === "approval" || which === "onboarding") {
    return;
  }

  // Dex renders both fields on one form, so the password locator can win the
  // race, possibly a moment before the login field is visible.
  const onDex =
    which === "dex-picker" ||
    which === "dex-email" ||
    which === "dex" ||
    (which === "password" &&
      (await dexLoginInput
        .waitFor({ state: "visible", timeout: 2_000 })
        .then(() => true)
        .catch(() => false)));

  if (onDex) {
    if (which === "dex-picker" || which === "dex-email") {
      await (which === "dex-email" ? dexPasswordLink : dexConnector).click();
      await dexLoginInput.waitFor({ state: "visible" });
    }
    await dexLoginInput.fill(username);
    await passwordInput.fill(password);
    await page.locator("button[id=submit-login]").click();
  } else if (which === "select") {
    await page.getByText(username).click();
  } else if (which === "login") {
    await loginInput.fill(username);
    await page.locator("button[id=submit-button]").click();
    await passwordInput.waitFor({ state: "visible" });
    await passwordInput.fill(password);
    await page.locator("button[id=submit-button]").click();
  } else {
    // password form directly
    await passwordInput.fill(password);
    await page.locator("button[id=submit-button]").click();
  }

  // Handle 2FA skip if shown
  const skipButton = page.locator("button[name=skip]");
  if (await skipButton.isVisible({ timeout: 3000 }).catch(() => false)) {
    await skipButton.click();
  }

  // Wait for either nav or modal to appear
  await Promise.race([
    appReady.waitFor({ timeout: 15_000 }),
    setupModal.waitFor({ timeout: 15_000 }),
    approvalPending.waitFor({ timeout: 15_000 }),
    onboarding.waitFor({ timeout: 15_000 }),
  ]);

  // Dismiss setup modal if present, unless an onboarding overlay is expected
  // on top of it (clicking through it would be pointer-intercepted).
  if (
    !opts.expectOnboarding &&
    (await setupModal.isVisible().catch(() => false))
  ) {
    await setupModal.getByTestId("modal-close").click();
    await expect(setupModal).not.toBeVisible();
  }

  // Clear any stale Radix overlays
  await clearScrollLock(page);
}

/**
 * Navigate to a path within the app, dismissing the setup modal if it appears.
 * Use this instead of page.goto() for in-app navigation after loginToApp().
 */
export async function navigateTo(page: Page, path: string) {
  // A client-side route update still in flight from the previous test (the
  // dashboard page is shared per worker) aborts the navigation. Retry once —
  // by then the app-driven navigation has landed.
  try {
    await page.goto(path, { waitUntil: "domcontentloaded" });
  } catch (e) {
    if (!String(e).includes("ERR_ABORTED")) throw e;
    await page.goto(path, { waitUntil: "domcontentloaded" });
  }
  const modal = page.getByTestId("setup-netbird-modal");
  try {
    await modal.waitFor({ state: "visible", timeout: 3_000 });
    await modal.getByTestId("modal-close").click();
    await expect(modal).not.toBeVisible();
  } catch {
    // No modal — fine
  }
  await clearScrollLock(page);
}
