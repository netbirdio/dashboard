import { test, expect } from "../helpers/fixtures";
import { navigateTo } from "../helpers/auth";
import { getApiContext, isLicensedManagement } from "../helpers/api";
import { isDeployedTarget } from "../helpers/target";

test.describe.serial("Settings - Authentication @settings", () => {
  test("Should toggle peer approval @enterprise", async ({ dashboardAsOwner: page }) => {
    // An unlicensed management server locks peer approval behind a badge that
    // takes the clicks. Test builds never lock it, so only a deployment can.
    test.skip(
      isDeployedTarget && !(await isLicensedManagement(page)),
      "peer approval needs a licensed management server",
    );
    await navigateTo(page, "/settings");
    await toggleAndSave(page, "peer-approval");
  });

  test("Should toggle peer login expiration off and back on", async ({
    dashboardAsOwner: page,
  }) => {
    // The peer approval test above is skipped on community deployments,
    // so this test cannot rely on it having opened the settings page.
    await navigateTo(page, "/settings");
    await toggleAndSave(page, "peer-login-expiration");
    await toggleAndSave(page, "peer-login-expiration");
  });

  test("Should change peer login expiration time", async ({ dashboardAsOwner: page }) => {
    await ensureToggleState(page, "peer-login-expiration", "checked");

    // Use a value different from current to ensure the save button enables
    const currentValue = await page.getByTestId("peer-login-expiration-input").inputValue();
    const hoursValue = currentValue === "17" ? "22" : "17";

    await page.getByTestId("peer-login-expiration-input").fill(hoursValue);
    await page.getByTestId("peer-login-expiration-select").click();
    await page
      .getByTestId("peer-login-expiration-select-content")
      .getByText("Hours")
      .click();
    await save(page);
    await expect(page.getByTestId("peer-login-expiration-input")).toHaveValue(hoursValue);

    // Change to a different days value
    const currentDays = await page.getByTestId("peer-login-expiration-input").inputValue();
    const daysValue = currentDays === "180" ? "90" : "180";

    await page.getByTestId("peer-login-expiration-input").fill(daysValue);
    await page.getByTestId("peer-login-expiration-select").click();
    await page
      .getByTestId("peer-login-expiration-select-content")
      .getByText("Days")
      .click();
    await save(page);
    await expect(page.getByTestId("peer-login-expiration-input")).toHaveValue(daysValue);
    await expect(page.getByTestId("peer-login-expiration-select-value")).toContainText("Days");
  });

  test("Should toggle peer inactivity expiration", async ({ dashboardAsOwner: page }) => {
    await toggleAndSave(page, "peer-inactivity-expiration");
  });

  // 0 requires login as soon as a peer disconnects.
  for (const minutes of [15, 0]) {
    test(`Should persist an inactivity expiration of ${minutes} minutes`, async ({
      dashboardAsOwner: page,
    }) => {
      const { origin, token } = await getApiContext(page);
      const headers = { Authorization: `Bearer ${token}` };
      const accounts = await page.request.get(`${origin}/api/accounts`, {
        headers,
      });
      expect(accounts.ok()).toBe(true);
      const [{ id, settings }] = await accounts.json();

      let testError: unknown;
      let failed = false;
      try {
        // Start from another duration, so the requested one is always an edit.
        const prepared = await page.request.put(
          `${origin}/api/accounts/${id}`,
          {
            headers,
            data: {
              id,
              settings: { ...settings, peer_inactivity_expiration: 1200 },
            },
          },
        );
        expect(prepared.ok()).toBe(true);

        await navigateTo(page, "/settings");
        await ensureToggleState(page, "peer-login-expiration", "checked");
        await ensureToggleState(page, "peer-inactivity-expiration", "checked");
        const input = page.getByTestId("peer-inactivity-expiration-input");
        await input.fill(String(minutes));
        await page.getByTestId("peer-inactivity-expiration-select").click();
        await page.getByTestId("peer-inactivity-expiration-select-minutes").click();

        const [response] = await Promise.all([
          page.waitForResponse(
            (resp) =>
              resp.url().includes(`/api/accounts/${id}`) &&
              resp.request().method() === "PUT",
          ),
          save(page),
        ]);
        expect(response.ok()).toBe(true);
        expect(response.request().postDataJSON().settings).toMatchObject({
          peer_inactivity_expiration_enabled: true,
          peer_inactivity_expiration: minutes * 60,
        });

        await page.reload();
        await expect(input).toBeEnabled();
        await expect(input).toHaveValue(String(minutes));
        await expect(
          page.getByTestId("peer-inactivity-expiration-select-value"),
        ).toContainText("Minutes");
      } catch (error) {
        testError = error;
        failed = true;
      }

      // Always restore the account, and report a failed restore together with a
      // failed test instead of hiding it.
      const restored = await page.request
        .put(`${origin}/api/accounts/${id}`, { headers, data: { id, settings } })
        .then((response) => response.ok(), () => false);
      if (failed && !restored) {
        throw new AggregateError(
          [testError, new Error("Restore original account settings failed")],
          "The test failed and the original account settings were not restored",
        );
      }
      if (failed) throw testError;
      expect(restored, "Restore original account settings").toBe(true);
    });
  }

  test("Should toggle the account picker on peer login and keep it after reload", async ({
    dashboardAsOwner: page,
  }) => {
    await navigateTo(page, "/settings");
    const toggle = page.getByTestId("peer-login-select-account");
    const initialState = await toggle.getAttribute("data-state");

    let failed = false;
    try {
      await toggleAndSave(page, "peer-login-select-account");
      await page.reload();
      await expect(toggle).not.toHaveAttribute("data-state", initialState ?? "");
    } catch (error) {
      failed = true;
      throw error;
    } finally {
      // Restore the original state even when an assertion failed, so the
      // account is left as the tests that run after this one expect it. A
      // restore error after a failure is recorded as an annotation so it does
      // not replace that failure.
      try {
        await page.reload();
        if ((await toggle.getAttribute("data-state")) !== initialState) {
          await toggleAndSave(page, "peer-login-select-account");
        }
      } catch (restoreError) {
        if (!failed) throw restoreError;
        test.info().annotations.push({
          type: "cleanup-failure",
          description: `account picker not restored: ${String(restoreError)}`,
        });
      }
    }
  });
});

async function save(page: import("@playwright/test").Page) {
  await page.getByTestId("save-authentication-settings").click();
  await expect(page.getByText("successfully saved").first()).toBeVisible();
}

async function toggleAndSave(
  page: import("@playwright/test").Page,
  name: string,
) {
  const toggle = page.getByTestId(name);
  const initialState = await toggle.getAttribute("data-state");
  const expectedState = initialState === "checked" ? "unchecked" : "checked";
  await toggle.click();
  await expect(toggle).toHaveAttribute("data-state", expectedState);
  await save(page);
}

async function ensureToggleState(
  page: import("@playwright/test").Page,
  name: string,
  desiredState: "checked" | "unchecked",
) {
  const toggle = page.getByTestId(name);
  const currentState = await toggle.getAttribute("data-state");
  if (currentState !== desiredState) {
    await toggle.click();
  }
}
