import * as Tabs from "@radix-ui/react-tabs";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import AuthenticationTab from "@/modules/settings/AuthenticationTab";
import { account } from "@/storybook/fixtures";

const put = vi.fn().mockResolvedValue(undefined);
const mutate = vi.fn().mockResolvedValue(undefined);
vi.mock("swr", async (original) => ({
  ...(await original<typeof import("swr")>()),
  useSWRConfig: () => ({ mutate }),
}));
vi.mock("@utils/api", () => ({ useApiCall: () => ({ put }) }));
vi.mock("@components/Notification", () => ({
  notify: ({ promise }: { promise: Promise<void> }) => promise.catch(() => {}),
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

afterEach(() => {
  cleanup();
  put.mockReset().mockResolvedValue(undefined);
  mutate.mockReset().mockResolvedValue(undefined);
});

const settings = {
  ...account.settings,
  local_mfa_enabled: false,
  peer_login_expiration: 7201,
  peer_inactivity_expiration_enabled: true,
  peer_inactivity_expiration: 86500,
};

const tab = (initial: typeof settings) => (
  <Tabs.Root defaultValue="authentication">
    <AuthenticationTab account={{ ...account, settings: initial }} />
  </Tabs.Root>
);

function renderSettings(initial = settings) {
  render(tab(initial));
  return screen.getByTestId(
    "save-authentication-settings",
  ) as HTMLButtonElement;
}

it("preserves both exact durations and other settings on an unrelated save", async () => {
  const save = renderSettings();
  fireEvent.click(screen.getByTestId("user-approval-required"));
  fireEvent.click(save);
  expect(put).toHaveBeenCalledWith({
    id: account.id,
    settings: {
      ...settings,
      extra: { ...settings.extra, user_approval_required: true },
    },
  });
  await waitFor(() => expect(save.disabled).toBe(true));
});

it.each([true, false])(
  "preserves stored zero with inactivity enabled=%s",
  async (enabled) => {
    const save = renderSettings({
      ...settings,
      peer_inactivity_expiration: 0,
      peer_inactivity_expiration_enabled: enabled,
    });
    expect(
      (
        screen.getByTestId(
          "peer-inactivity-expiration-input",
        ) as HTMLInputElement
      ).value,
    ).toBe("0");
    fireEvent.click(screen.getByTestId("user-approval-required"));
    fireEvent.click(save);
    expect(put.mock.calls[0][0].settings.peer_inactivity_expiration).toBe(0);
    await waitFor(() => expect(save.disabled).toBe(true));
  },
);

it("keeps a failed save retryable with the same body", async () => {
  const save = renderSettings();
  fireEvent.change(screen.getByTestId("peer-inactivity-expiration-input"), {
    target: { value: "2" },
  });
  put.mockRejectedValueOnce(new Error("Save failed"));
  await act(async () => {
    fireEvent.click(save);
  });
  expect(save.disabled).toBe(false);
  fireEvent.click(save);
  expect(put).toHaveBeenCalledTimes(2);
  expect(put.mock.calls[1]).toEqual(put.mock.calls[0]);
  await waitFor(() => expect(save.disabled).toBe(true));
});

it("displays a stored zero login as 24 hours and submits a day", async () => {
  const save = renderSettings({ ...settings, peer_login_expiration: 0 });
  const input = screen.getByTestId(
    "peer-login-expiration-input",
  ) as HTMLInputElement;
  expect(input.value).toBe("24");
  expect(
    screen.getByTestId("peer-login-expiration-select-value").textContent,
  ).toBe("Hours");
  fireEvent.click(screen.getByTestId("user-approval-required"));
  fireEvent.click(save);
  expect(put.mock.calls[0][0].settings.peer_login_expiration).toBe(86400);
  await waitFor(() => expect(save.disabled).toBe(true));
});

it("keeps an edited duration on a second save before account revalidation", async () => {
  const save = renderSettings();
  fireEvent.change(screen.getByTestId("peer-inactivity-expiration-input"), {
    target: { value: "2" },
  });
  fireEvent.click(save);
  const edited = { ...settings, peer_inactivity_expiration: 172800 };
  expect(put).toHaveBeenCalledWith({ id: account.id, settings: edited });
  await waitFor(() => expect(save.disabled).toBe(true));

  fireEvent.click(screen.getByTestId("peer-login-expiration"));
  fireEvent.click(save);
  expect(put).toHaveBeenLastCalledWith({
    id: account.id,
    settings: {
      ...edited,
      peer_login_expiration_enabled: false,
      peer_inactivity_expiration_enabled: false,
    },
  });
  await waitFor(() => expect(save.disabled).toBe(true));
});

it.each(["login", "inactivity"])(
  "prevents saving an empty %s duration",
  (kind) => {
    const save = renderSettings();
    fireEvent.click(screen.getByTestId("user-approval-required"));
    fireEvent.change(screen.getByTestId(`peer-${kind}-expiration-input`), {
      target: { value: "" },
    });
    expect(save.disabled).toBe(true);
    fireEvent.click(save);
    expect(put).not.toHaveBeenCalled();
  },
);

it("labels the expiration inputs", () => {
  renderSettings();
  expect(screen.getByRole("spinbutton", { name: "Session Expiration" })).toBe(
    screen.getByTestId("peer-login-expiration-input"),
  );
  expect(
    screen.getByRole("spinbutton", { name: "Inactivity Expiration" }),
  ).toBe(screen.getByTestId("peer-inactivity-expiration-input"));
});

function deferPut() {
  let settle = (_failed?: boolean) => {};
  put.mockImplementationOnce(
    () =>
      new Promise<void>((resolve, reject) => {
        settle = (failed) =>
          failed ? reject(new Error("Save failed")) : resolve();
      }),
  );
  return (failed = false) => act(async () => settle(failed));
}

it.each([
  ["login", "peer-login-expiration", {}],
  [
    "inactivity",
    "peer-inactivity-expiration",
    { peer_inactivity_expiration_enabled: false },
  ],
])(
  "keeps a %s duration edited while a save is pending",
  async (kind, toggle, override) => {
    const save = renderSettings({ ...settings, ...override });
    const input = screen.getByTestId(`${toggle}-input`) as HTMLInputElement;
    if (kind === "login") fireEvent.click(screen.getByTestId(toggle));
    fireEvent.change(input, { target: { value: "5" } });
    fireEvent.click(screen.getByTestId("user-approval-required"));
    const finish = deferPut();
    fireEvent.click(save);
    expect(put).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByTestId(toggle));
    fireEvent.change(input, { target: { value: "9" } });
    await finish();

    expect(input.value).toBe("9");
    expect(save.disabled).toBe(false);
  },
);

it("shows the saved duration again after saving with the expiration off", async () => {
  const save = renderSettings({
    ...settings,
    peer_inactivity_expiration_enabled: false,
  });
  const input = screen.getByTestId(
    "peer-inactivity-expiration-input",
  ) as HTMLInputElement;
  const saved = input.value;
  fireEvent.change(input, { target: { value: "5" } });
  fireEvent.click(screen.getByTestId("user-approval-required"));
  fireEvent.click(save);
  await waitFor(() => expect(input.value).toBe(saved));
  expect(save.disabled).toBe(true);
});

it.each([
  ["succeeds", false],
  ["fails", true],
])("sends one request while a save is pending and %s", async (_, failed) => {
  const save = renderSettings();
  fireEvent.click(screen.getByTestId("user-approval-required"));
  const finish = deferPut();
  fireEvent.click(save);
  expect(save.disabled).toBe(true);
  fireEvent.click(save);
  fireEvent.doubleClick(save);
  expect(put).toHaveBeenCalledTimes(1);

  // An edit made while pending is kept and can be saved afterwards.
  fireEvent.change(screen.getByTestId("peer-login-expiration-input"), {
    target: { value: "5" },
  });
  expect(save.disabled).toBe(true);
  await finish(failed);

  expect(save.disabled).toBe(false);
  fireEvent.click(save);
  expect(put).toHaveBeenCalledTimes(2);
  expect(put.mock.calls[1][0].settings.peer_login_expiration).toBe(18000);
  await waitFor(() => expect(save.disabled).toBe(true));
});

const fromServer = {
  ...settings,
  peer_login_expiration: 10800,
  peer_inactivity_expiration: 1800,
};

it("sends the newer server durations on an unrelated save after the account changes", async () => {
  const { rerender } = render(tab(settings));
  rerender(tab(fromServer));
  const save = screen.getByTestId(
    "save-authentication-settings",
  ) as HTMLButtonElement;
  expect(save.disabled).toBe(true);
  const login = screen.getByTestId("peer-login-expiration-input");
  const inactivity = screen.getByTestId("peer-inactivity-expiration-input");
  expect((login as HTMLInputElement).value).toBe("3");
  expect((inactivity as HTMLInputElement).value).toBe("30");

  fireEvent.click(screen.getByTestId("user-approval-required"));
  fireEvent.click(save);
  expect(put.mock.calls[0][0].settings).toMatchObject({
    peer_login_expiration: 10800,
    peer_inactivity_expiration: 1800,
  });
  await waitFor(() => expect(save.disabled).toBe(true));
});

it("keeps an edited field and rebases the other when the account changes", async () => {
  const { rerender } = render(tab(settings));
  const save = screen.getByTestId(
    "save-authentication-settings",
  ) as HTMLButtonElement;
  fireEvent.change(screen.getByTestId("peer-inactivity-expiration-input"), {
    target: { value: "7" },
  });
  rerender(tab(fromServer));

  expect(
    (screen.getByTestId("peer-inactivity-expiration-input") as HTMLInputElement)
      .value,
  ).toBe("7");
  expect(
    (screen.getByTestId("peer-login-expiration-input") as HTMLInputElement)
      .value,
  ).toBe("3");
  expect(save.disabled).toBe(false);

  fireEvent.click(save);
  expect(put.mock.calls[0][0].settings).toMatchObject({
    peer_login_expiration: 10800,
    peer_inactivity_expiration: 7 * 86400,
  });
  await waitFor(() => expect(save.disabled).toBe(true));
});

it("keeps the typed duration when the account echoes our own save", async () => {
  const { rerender } = render(tab(settings));
  const save = screen.getByTestId(
    "save-authentication-settings",
  ) as HTMLButtonElement;
  const input = screen.getByTestId(
    "peer-inactivity-expiration-input",
  ) as HTMLInputElement;
  fireEvent.change(input, { target: { value: "1.5" } });
  fireEvent.click(save);
  await waitFor(() => expect(save.disabled).toBe(true));

  rerender(tab({ ...settings, peer_inactivity_expiration: 129600 }));
  expect(input.value).toBe("1.5");
});

it("blocks saving an enabled stored negative inactivity duration", () => {
  const save = renderSettings({
    ...settings,
    peer_inactivity_expiration: -60,
  });
  expect(screen.getByText(/0 or more/)).toBeTruthy();
  fireEvent.click(screen.getByTestId("user-approval-required"));
  expect(save.disabled).toBe(true);
  fireEvent.click(save);
  expect(put).not.toHaveBeenCalled();
});

it("saves an entered zero inactivity duration but not an empty one", () => {
  const save = renderSettings();
  const input = screen.getByTestId("peer-inactivity-expiration-input");
  fireEvent.change(input, { target: { value: "" } });
  expect(screen.getByText("Enter a valid duration.")).toBeTruthy();
  expect(save.disabled).toBe(true);

  fireEvent.change(input, { target: { value: "0" } });
  fireEvent.click(save);
  expect(put.mock.calls[0][0].settings).toMatchObject({
    peer_inactivity_expiration_enabled: true,
    peer_inactivity_expiration: 0,
  });
});

it("saves the account picker setting without touching the durations", () => {
  const save = renderSettings();
  fireEvent.click(screen.getByTestId("peer-login-select-account"));
  fireEvent.click(save);
  expect(put.mock.calls[0][0].settings).toEqual({
    ...settings,
    peer_login_select_account_enabled: true,
  });
});

it("allows an enabled stored zero inactivity duration without an error", () => {
  const save = renderSettings({ ...settings, peer_inactivity_expiration: 0 });
  expect(screen.queryByText(/0 or more/)).toBeNull();
  fireEvent.click(screen.getByTestId("user-approval-required"));
  expect(save.disabled).toBe(false);
});

it.each([
  ["Session Expiration", "peer-login-expiration-input"],
  ["Inactivity Expiration", "peer-inactivity-expiration-input"],
])("announces the %s error on its input", (name, testId) => {
  renderSettings();
  fireEvent.change(screen.getByTestId(testId), { target: { value: "" } });
  const input = screen.getByRole("spinbutton", { name });
  expect(input.getAttribute("aria-invalid")).toBe("true");
  const ids = (input.getAttribute("aria-describedby") ?? "").split(" ");
  expect(ids).toHaveLength(2);
  expect(document.getElementById(ids[1])?.textContent).toMatch(
    /^Enter a (valid )?duration/,
  );
});

it.each([
  ["Session Expiration", "Hours", "peer-login-expiration-select"],
  ["Inactivity Expiration", "Days", "peer-inactivity-expiration-select"],
])(
  "names the %s unit selector from its field label and value",
  (name, unit, testId) => {
    renderSettings();
    const select = screen.getByRole("combobox", { name: `${name} ${unit}` });
    expect(select).toBe(screen.getByTestId(testId));
    expect(screen.getByRole("combobox", { name: new RegExp(name, "i") })).toBe(
      select,
    );
  },
);

it("shows the saved minutes when a remounted tab first gets the stale account and then the revalidated one", async () => {
  // Left Settings while a save was pending, and came back before the account
  // had been revalidated: the cache still holds the hour that was there before.
  const stale = { ...settings, peer_inactivity_expiration: 3600 };
  const saved = { ...stale, peer_inactivity_expiration: 2700 };
  const { rerender } = render(tab(stale));
  const input = screen.getByTestId(
    "peer-inactivity-expiration-input",
  ) as HTMLInputElement;
  expect(input.value).toBe("1");

  rerender(tab(saved));
  expect(input.value).toBe("45");
  expect(
    screen.getByTestId("peer-inactivity-expiration-select-value").textContent,
  ).toBe("Minutes");

  const save = screen.getByTestId(
    "save-authentication-settings",
  ) as HTMLButtonElement;
  expect(save.disabled).toBe(true);
  fireEvent.click(screen.getByTestId("user-approval-required"));
  fireEvent.click(save);
  expect(put.mock.calls[0][0].settings.peer_inactivity_expiration).toBe(2700);
  await waitFor(() => expect(save.disabled).toBe(true));
});

it("finishes a save whose tab was left while the request was pending", async () => {
  const { unmount } = render(tab(settings));
  fireEvent.click(screen.getByTestId("user-approval-required"));
  const finish = deferPut();
  fireEvent.click(screen.getByTestId("save-authentication-settings"));
  unmount();
  await finish();
  expect(put).toHaveBeenCalledTimes(1);
});

// Another admin's change arrives while our save is on its way. The PUT then
// overwrites it with the durations this tab had when Save was clicked, so
// the refetched account, not that snapshot, has to decide what the form shows.
function saveWhileAccountChanges() {
  const view = render(tab(settings));
  const save = screen.getByTestId(
    "save-authentication-settings",
  ) as HTMLButtonElement;
  fireEvent.click(screen.getByTestId("user-approval-required"));
  const finishPut = deferPut();
  let finishRefetch = () => {};
  mutate.mockImplementationOnce(
    () => new Promise<void>((resolve) => (finishRefetch = () => resolve())),
  );
  fireEvent.click(save);
  view.rerender(tab(fromServer));
  const serverAfterPut = {
    ...settings,
    extra: { ...settings.extra, user_approval_required: true },
  };
  return {
    save,
    serverAfterPut,
    rerender: view.rerender,
    finishPut,
    refetch: async (next: typeof settings) => {
      view.rerender(tab(next));
      await act(async () => finishRefetch());
    },
  };
}

const value = (testId: string) =>
  (screen.getByTestId(testId) as HTMLInputElement).value;

it("rebases unedited fields onto the refetched account when it changed during the save", async () => {
  const { save, serverAfterPut, finishPut, refetch } =
    saveWhileAccountChanges();
  expect(value("peer-inactivity-expiration-input")).toBe("30");
  expect(value("peer-login-expiration-input")).toBe("3");

  await finishPut();
  expect(mutate).toHaveBeenCalledWith("/accounts");
  await refetch(serverAfterPut);

  expect(value("peer-inactivity-expiration-input")).toBe("1.00");
  expect(
    screen.getByTestId("peer-inactivity-expiration-select-value").textContent,
  ).toBe("Days");
  expect(value("peer-login-expiration-input")).toBe("2.00");
  expect(save.disabled).toBe(true);

  fireEvent.click(screen.getByTestId("user-approval-required"));
  fireEvent.click(save);
  expect(put.mock.calls[1][0].settings).toMatchObject({
    peer_login_expiration: 7201,
    peer_inactivity_expiration: 86500,
  });
});

it("keeps an edit made during the save when the account changed during it", async () => {
  const { save, serverAfterPut, finishPut, refetch } =
    saveWhileAccountChanges();
  fireEvent.change(screen.getByTestId("peer-inactivity-expiration-input"), {
    target: { value: "7" },
  });

  await finishPut();
  expect(save.disabled).toBe(true);
  await refetch(serverAfterPut);

  expect(value("peer-inactivity-expiration-input")).toBe("7");
  expect(
    screen.getByTestId("peer-inactivity-expiration-select-value").textContent,
  ).toBe("Minutes");
  expect(value("peer-login-expiration-input")).toBe("2.00");
  expect(save.disabled).toBe(false);

  fireEvent.click(save);
  expect(put.mock.calls[1][0].settings).toMatchObject({
    peer_login_expiration: 7201,
    peer_inactivity_expiration: 420,
  });
});

it("turns the inactivity switch off when the account arrives with session expiration off", () => {
  const { rerender } = render(tab(settings));
  const inactivity = screen.getByTestId("peer-inactivity-expiration");
  expect(inactivity.getAttribute("data-state")).toBe("checked");

  rerender(
    tab({
      ...settings,
      peer_login_expiration_enabled: false,
      peer_inactivity_expiration_enabled: true,
    }),
  );

  expect(
    screen.getByTestId("peer-login-expiration").getAttribute("data-state"),
  ).toBe("unchecked");
  expect(inactivity.getAttribute("data-state")).toBe("unchecked");
  expect(
    (screen.getByTestId("save-authentication-settings") as HTMLButtonElement)
      .disabled,
  ).toBe(true);
});

it("restores the inactivity switch when the account turns session expiration back on", async () => {
  const { rerender } = render(tab(settings));
  const inactivity = screen.getByTestId("peer-inactivity-expiration");
  const off = { ...settings, peer_login_expiration_enabled: false };
  rerender(tab(off));
  expect(inactivity.getAttribute("data-state")).toBe("unchecked");

  rerender(tab(settings));
  expect(
    screen.getByTestId("peer-login-expiration").getAttribute("data-state"),
  ).toBe("checked");
  expect(inactivity.getAttribute("data-state")).toBe("checked");
  const save = screen.getByTestId(
    "save-authentication-settings",
  ) as HTMLButtonElement;
  expect(save.disabled).toBe(true);

  rerender(tab(off));
  rerender(tab({ ...settings, peer_inactivity_expiration: 1800 }));
  expect(inactivity.getAttribute("data-state")).toBe("checked");
  fireEvent.click(screen.getByTestId("user-approval-required"));
  fireEvent.click(save);
  expect(put.mock.calls[0][0].settings).toMatchObject({
    peer_login_expiration_enabled: true,
    peer_inactivity_expiration_enabled: true,
    peer_inactivity_expiration: 1800,
  });
  await waitFor(() => expect(save.disabled).toBe(true));
});

// The accessible description: the text of the elements aria-describedby names.
const computeAccessibleDescription = (element: HTMLElement) =>
  (element.getAttribute("aria-describedby") ?? "")
    .split(" ")
    .map((id) => document.getElementById(id)?.textContent)
    .join(" ");

const HELP = {
  "Session Expiration":
    "Time after which every peer added with SSO login will require re-authentication.",
  "Inactivity Expiration":
    "Time a peer can stay disconnected from management before re-authentication is required. Set to 0 to require it immediately.",
};

it.each([
  ["Session Expiration", "peer-login-expiration-input", "Hours"],
  ["Inactivity Expiration", "peer-inactivity-expiration-input", "Days"],
] as const)(
  "describes the %s fields with their help text",
  (name, testId, unit) => {
    renderSettings();
    const input = screen.getByRole("spinbutton", { name });
    expect(computeAccessibleDescription(input)).toBe(HELP[name]);
    expect(
      computeAccessibleDescription(
        screen.getByRole("combobox", { name: `${name} ${unit}` }),
      ),
    ).toBe(HELP[name]);

    fireEvent.change(screen.getByTestId(testId), { target: { value: "" } });
    const error = screen.getByText(/^Enter a (valid )?duration/).textContent;
    expect(computeAccessibleDescription(input)).toBe(`${HELP[name]} ${error}`);
  },
);
