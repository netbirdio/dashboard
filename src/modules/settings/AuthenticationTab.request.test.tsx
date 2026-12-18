import * as Tabs from "@radix-ui/react-tabs";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import AuthenticationTab from "@/modules/settings/AuthenticationTab";
import { account } from "@/storybook/fixtures";

// The real API layer (request, error handling, rejection), with only the
// network and the providers around it replaced, so a failed request travels
// the same path as in the app. The toast only consumes the promise.
const network = vi.fn();
const setError = vi.fn();

vi.mock("@components/Notification", () => ({
  notify: ({ promise }: { promise: Promise<void> }) => promise.catch(() => {}),
}));
vi.mock("@axa-fr/react-oidc", () => ({
  useOidc: () => ({ login: vi.fn() }),
  useOidcIdToken: () => ({ idToken: "token" }),
  useOidcAccessToken: () => ({ accessToken: "token" }),
}));
vi.mock("react-jwt", () => ({ isExpired: () => false }));
vi.mock("next/navigation", () => ({ usePathname: () => "/settings" }));
vi.mock("@utils/config", () => ({
  default: () => ({
    apiOrigin: "https://api.test",
    tokenSource: "accessToken",
  }),
}));
vi.mock("@/contexts/ApplicationProvider", () => ({
  useApplicationContext: () => ({ globalApiParams: undefined }),
}));
vi.mock("@/contexts/ErrorBoundary", () => ({
  useErrorBoundary: () => ({ setError }),
}));
vi.mock("@/contexts/PermissionsProvider", () => ({
  usePermissions: () => ({ permission: { settings: { update: true } } }),
}));
vi.mock("@/modules/integrations/edr/useIntegrations", () => ({
  useIntegrations: () => ({ isAnyIntegrationEnabled: false }),
}));
vi.mock("@/modules/billing/locked-feature/LockedFeatureBadge", () => ({
  LockedFeatureBadge: ({ children }: React.PropsWithChildren) => children,
}));
vi.mock("@utils/netbird", () => ({ isNetBirdCloud: () => false }));
vi.mock("@/cloud/mfa/AccountMFASettings", () => ({}));
vi.mock("@/cloud/sign-in-domains/SignInDomainsSettings", () => ({
  useCanViewSignInDomains: () => false,
}));

const settings = {
  ...account.settings,
  local_mfa_enabled: false,
  peer_login_expiration: 7201,
  peer_inactivity_expiration_enabled: true,
  peer_inactivity_expiration: 86500,
};

beforeEach(() => {
  vi.stubGlobal("fetch", network);
});

afterEach(() => {
  cleanup();
  network.mockReset();
  setError.mockReset();
  vi.unstubAllGlobals();
});

function renderTab() {
  render(
    <Tabs.Root defaultValue="authentication">
      <AuthenticationTab account={{ ...account, settings }} />
    </Tabs.Root>,
  );
  return screen.getByTestId(
    "save-authentication-settings",
  ) as HTMLButtonElement;
}

const failure = (init: ResponseInit, body: string) => new Response(body, init);

it.each([
  ["a plain-text 500", { status: 500, statusText: "" }, "server error"],
  [
    "a JSON 500",
    { status: 500, statusText: "Internal Server Error" },
    JSON.stringify({ message: "internal server error", code: 500 }),
  ],
  [
    "a JSON 403",
    { status: 403, statusText: "Forbidden" },
    JSON.stringify({ message: "forbidden", code: 403 }),
  ],
])("enables Save again and retries after %s", async (_, init, body) => {
  const save = renderTab();
  fireEvent.change(screen.getByTestId("peer-inactivity-expiration-input"), {
    target: { value: "50" },
  });
  network.mockResolvedValueOnce(failure(init, body));
  fireEvent.click(save);
  expect(save.disabled).toBe(true);

  await waitFor(() => expect(save.disabled).toBe(false));
  expect(
    (screen.getByTestId("peer-inactivity-expiration-input") as HTMLInputElement)
      .value,
  ).toBe("50");

  network.mockResolvedValueOnce(
    new Response(JSON.stringify({ id: account.id, settings }), { status: 200 }),
  );
  fireEvent.click(save);
  await waitFor(() => expect(network).toHaveBeenCalledTimes(2));
  expect(JSON.parse(network.mock.calls[1][1].body).settings).toMatchObject({
    peer_inactivity_expiration: 50 * 86400,
  });
});
