import {
  deleteExitNodesByPrefix,
  deleteGroupsByPrefix,
  deletePoliciesBySubstring,
  supportsExitNodes,
} from "../helpers/api";
import { navigateTo } from "../helpers/auth";
import { expect, test } from "../helpers/fixtures";
import { routeMockExitNodes } from "../helpers/mock-exit-node";
import { routeMockPeer } from "../helpers/mock-peer";
import { visitByNavigation } from "../helpers/navigation";
import { generateRandomName } from "../helpers/utils";

const PREFIX = "exit-node-";
// Turns exit nodes on against the test build, see EXIT_NODES_ENABLED.
const EXIT_NODES_CONFIG_KEY = "netbird-test-exit-nodes";

test.describe.serial("Exit Nodes @network @test-build", () => {
  // The worker shares its page with other specs, so the flag is set for this
  // spec only and cleared afterwards.
  test.beforeAll(async ({ dashboardAsOwner: page }) => {
    await page.evaluate(
      (key) => window.localStorage.setItem(key, "on"),
      EXIT_NODES_CONFIG_KEY,
    );
  });

  test.afterAll(async ({ dashboardAsOwner: page }) => {
    await page.evaluate(
      (key) => window.localStorage.removeItem(key),
      EXIT_NODES_CONFIG_KEY,
    );
  });

  test("Should open Exit Nodes from the sidebar", async ({
    dashboardAsOwner: page,
  }) => {
    await navigateTo(page, "/peers");
    await visitByNavigation(page, "Network Routing");
    await visitByNavigation(page, "Exit Nodes");

    await expect(
      page.getByRole("heading", { name: /Exit Nodes/ }),
    ).toBeVisible();
    await expect(page.getByTestId("add-exit-node")).toBeVisible();
  });

  test("Should create an exit node with a peer and a policy, then delete it", async ({
    dashboardAsOwner: page,
  }) => {
    test.skip(
      !(await supportsExitNodes(page)),
      "management build does not serve the exit nodes API",
    );

    await deleteExitNodesByPrefix(page, PREFIX);
    await deletePoliciesBySubstring(page, PREFIX);
    await deleteGroupsByPrefix(page, PREFIX);
    await navigateTo(page, "/exit-nodes");

    // A fresh peer, so no other exit node uses it. It's mocked and management
    // rejects peers it doesn't know, so the exit node and its policy are kept
    // in the browser too: this checks the dashboard's flow, not the API.
    const host = generateRandomName(PREFIX);
    const peers = await routeMockPeer(page);
    const exitNodeApi = await routeMockExitNodes(page);
    try {
      const registered = peers.register(host, []);

      const name = generateRandomName(PREFIX);
      const sourceGroup = generateRandomName(PREFIX);

      await page.getByTestId("add-exit-node").click();
      await expect(page.getByTestId("exit-node-continue")).toBeDisabled();

      // Peers: the peer selector refetches the peers when it mounts.
      await page.getByTestId("exit-node-add-peer").click();
      await registered;
      await page.getByTestId("peer-selector-search").fill(host);
      await page
        .getByTestId("peer-selector-item")
        .filter({ hasText: host })
        .click();
      await expect(page.getByTestId("exit-node-peer-metric")).toHaveValue(
        "100",
      );
      await page.getByTestId("exit-node-continue").click();

      // Name & Description, then Additional Settings
      await page.getByTestId("exit-node-name-input").fill(name);
      await page.getByTestId("exit-node-continue").click();
      await page.getByTestId("exit-node-continue").click();

      // Access Control: a policy whose destination is the new exit node
      await page.getByTestId("exit-node-add-policy").click();
      await page.getByTestId("source-group-selector").click();
      const search = page.getByTestId("source-group-selector-search");
      await search.fill(sourceGroup);
      await search.press("Enter");
      await search.press("Escape");
      await page.getByTestId("policy-continue").click();
      await page.getByTestId("policy-continue").click();
      await page.getByTestId("submit-policy").click();
      await expect(page.getByText(`${name} Access`)).toBeVisible();

      await page.getByTestId("submit-exit-node").click();
      // Closes once saved, so a failed save fails here rather than below.
      await expect(page.getByRole("dialog")).not.toBeVisible();

      const row = page.locator("tr").filter({ hasText: name });
      await expect(row).toBeVisible();
      await expect(row.getByTestId("exit-node-policies")).toContainText("1");

      // The policy shows on the Access Control page with the exit node as destination.
      await visitByNavigation(page, "Access Control");
      await visitByNavigation(page, "Policies");
      const policyRow = page
        .locator("tr")
        .filter({ hasText: `${name} Access` });
      await expect(policyRow).toBeVisible();
      // The destination is this exit node, not just a name in the policy's.
      await expect(
        policyRow.getByTestId("policy-exit-node-destination"),
      ).toHaveText(name);

      // Deleting the exit node deletes its policy too.
      await visitByNavigation(page, "Network Routing");
      await visitByNavigation(page, "Exit Nodes");
      await page
        .locator("tr")
        .filter({ hasText: name })
        .getByTestId("exit-node-actions")
        .click();
      await page.getByTestId("exit-node-delete").click();
      await page.getByTestId("confirmation.confirm").click();
      await expect(
        page.locator("tr").filter({ hasText: name }),
      ).not.toBeVisible();
    } finally {
      await exitNodeApi.dispose();
      await peers.dispose();
      await deleteExitNodesByPrefix(page, PREFIX);
      await deletePoliciesBySubstring(page, PREFIX);
      await deleteGroupsByPrefix(page, PREFIX);
    }
  });

  test("Should set up an exit node from a peer's action menu", async ({
    dashboardAsOwner: page,
  }) => {
    test.skip(
      !(await supportsExitNodes(page)),
      "management build does not serve the exit nodes API",
    );

    const host = generateRandomName(PREFIX);
    const peers = await routeMockPeer(page);
    try {
      const registered = peers.register(host, []);
      await navigateTo(page, "/peers");
      await registered;

      await page
        .locator("tr")
        .filter({ hasText: host })
        .getByTestId("peer-actions")
        .click();
      await page.getByTestId("peer-exit-node-action").click();

      // A new exit node that already has the peer. Not saved: the mocked
      // peer doesn't exist in management.
      const dialog = page.getByRole("dialog");
      await expect(dialog.getByText("Add Exit Node")).toBeVisible();
      await expect(dialog.getByText(host)).toBeVisible();
      await expect(page.getByTestId("exit-node-peer-metric")).toHaveValue(
        "100",
      );
      await expect(page.getByTestId("exit-node-continue")).toBeEnabled();
      await page.keyboard.press("Escape");
      await expect(dialog).not.toBeVisible();
    } finally {
      await peers.dispose();
    }
  });
});
