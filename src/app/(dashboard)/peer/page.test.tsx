import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import React from "react";
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import type { Peer } from "@/interfaces/Peer";

const mockPeer: Peer = {
  id: "peer-1",
  name: "prod-api",
  ip: "100.64.0.10",
  connected: true,
  last_seen: new Date("2026-01-01T00:00:00Z"),
  os: "Linux",
  version: "0.35.0",
  ssh_enabled: false,
  hostname: "prod-api",
  dns_label: "prod-api.netbird.cloud",
  last_login: new Date("2026-01-01T00:00:00Z"),
  login_expired: false,
  login_expiration_enabled: false,
  inactivity_expiration_enabled: false,
  approval_required: false,
  city_name: "",
  country_code: "",
  connection_ip: "203.0.113.10",
  serial_number: "",
  ephemeral: false,
};

const mockUpdate = vi.fn();
const mockMutate = vi.fn();
const mockNotify = vi.fn();
const mockPush = vi.fn();
let mockHasChanges = false;

vi.mock("next/image", () => ({
  default: () => null,
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mockPush }),
  useSearchParams: () => new URLSearchParams("id=peer-1"),
  usePathname: () => "/peer",
}));

vi.mock("@utils/api", () => ({
  default: () => ({ data: mockPeer, isLoading: false, error: undefined }),
}));

vi.mock("swr", () => ({
  useSWRConfig: () => ({ mutate: mockMutate }),
}));

vi.mock("@components/Notification", () => ({
  notify: (...args: unknown[]) => mockNotify(...args),
}));

vi.mock("@/contexts/PeerProvider", () => ({
  default: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  usePeer: () => ({
    peer: mockPeer,
    peerGroups: [],
    user: undefined,
    update: mockUpdate,
  }),
}));

vi.mock("@/contexts/PermissionsProvider", () => ({
  usePermissions: () => ({
    isRestricted: false,
    permission: {
      peers: { update: true, delete: false },
      groups: { read: false, update: true },
      routes: { read: false },
      services: { read: false },
      events: { read: false },
    },
  }),
}));

vi.mock("@/contexts/ReverseProxiesProvider", () => ({
  default: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  flattenReverseProxies: () => [],
  useReverseProxies: () => ({ reverseProxies: [], isLoading: false }),
}));

vi.mock("@/contexts/RoutesProvider", () => ({
  default: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

vi.mock("@/contexts/CountryProvider", () => ({
  useCountries: () => ({ isLoading: false, getRegionByPeer: () => "" }),
}));

vi.mock("@/hooks/useHasChanges", () => ({
  useHasChanges: () => ({
    hasChanges: mockHasChanges,
    updateRef: vi.fn(),
  }),
}));

vi.mock("@/modules/groups/useGroupHelper", () => ({
  default: () => [[], vi.fn(), { getAllGroupCalls: () => [] }],
}));

vi.mock("@/modules/exit-nodes/useExitNodePermissions", () => ({
  useExitNodePermissions: () => ({ read: false }),
}));

vi.mock("@/layouts/PageContainer", () => ({
  default: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

vi.mock("@/modules/peer/PeerExpirationSettings", () => ({
  PeerExpirationSettings: () => null,
}));
vi.mock("@/modules/peer/PeerSSHToggle", () => ({
  PeerSSHToggle: () => null,
}));
vi.mock("@/modules/remote-access/ssh/SSHButton", () => ({
  SSHButton: () => null,
}));
vi.mock("@/modules/remote-access/rdp/RDPButton", () => ({
  RDPButton: () => null,
}));
vi.mock("@/modules/remote-access/vnc/VNCButton", () => ({
  VNCButton: () => null,
}));

import PeerPage from "./page";

const flushMicrotasks = async () => {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
};

function openEditNameModal() {
  const heading = screen.getByRole("heading", { level: 1 });
  const editTrigger = heading.querySelector("button");
  if (!editTrigger) throw new Error("Edit peer name trigger not found");
  fireEvent.click(editTrigger);
}

describe("PeerPage rename handling", () => {
  const originalResizeObserver = globalThis.ResizeObserver;

  beforeAll(() => {
    globalThis.ResizeObserver = class ResizeObserver {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
  });

  afterAll(() => {
    globalThis.ResizeObserver = originalResizeObserver;
  });

  beforeEach(() => {
    mockUpdate.mockReset();
    mockMutate.mockReset();
    mockNotify.mockReset();
    mockPush.mockReset();
    mockHasChanges = false;
  });

  afterEach(cleanup);

  it("keeps the modal open, preserves input, and leaves displayed name unchanged when rename fails", async () => {
    const apiError = { code: 400, message: "peer name already exists" };
    mockUpdate.mockRejectedValueOnce(apiError);

    const unhandledRejections: unknown[] = [];
    const onUnhandledRejection = (reason: unknown) => {
      unhandledRejections.push(reason);
    };
    process.on("unhandledRejection", onUnhandledRejection);

    try {
      render(<PeerPage />);
      openEditNameModal();

      const input = screen.getByPlaceholderText(
        "e.g., AWS Servers",
      ) as HTMLInputElement;
      fireEvent.change(input, { target: { value: "duplicate-name" } });
      fireEvent.click(screen.getByRole("button", { name: "Save" }));

      await flushMicrotasks();

      expect(mockUpdate).toHaveBeenCalledWith({ name: "duplicate-name" });
      expect(mockNotify).toHaveBeenCalledTimes(1);
      await expect(
        (mockNotify.mock.calls[0][0] as { promise: Promise<unknown> }).promise,
      ).rejects.toEqual(apiError);
      expect(screen.getByText("Edit Peer Name")).toBeTruthy();
      expect(input.value).toBe("duplicate-name");
      expect(
        (screen.getByRole("button", { name: "Save" }) as HTMLButtonElement)
          .disabled,
      ).toBe(false);
      expect(
        screen.getByRole("heading", { level: 1, hidden: true }).textContent,
      ).toContain("prod-api");
      expect(
        screen.getByRole("heading", { level: 1, hidden: true }).textContent,
      ).not.toContain("duplicate-name");
      expect(mockMutate).not.toHaveBeenCalled();

      // Closing after failure and reopening resets the input to the current peer name.
      fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
      openEditNameModal();
      expect(
        (screen.getByPlaceholderText("e.g., AWS Servers") as HTMLInputElement)
          .value,
      ).toBe("prod-api");
      expect(unhandledRejections).toHaveLength(0);
    } finally {
      process.off("unhandledRejection", onUnhandledRejection);
    }
  });

  it("keeps the modal open while saving and updates name, revalidates, and closes only on success", async () => {
    let resolveUpdate!: (peer: Peer) => void;
    mockUpdate.mockReturnValueOnce(
      new Promise<Peer>((resolve) => {
        resolveUpdate = resolve;
      }),
    );

    render(<PeerPage />);
    openEditNameModal();

    const input = screen.getByPlaceholderText(
      "e.g., AWS Servers",
    ) as HTMLInputElement;
    const saveButton = screen.getByRole("button", {
      name: "Save",
    }) as HTMLButtonElement;
    fireEvent.change(input, { target: { value: "renamed-api" } });
    fireEvent.click(saveButton);

    await flushMicrotasks();

    // Still saving: modal stays open, duplicate submits are blocked, and header has not updated yet.
    expect(screen.getByText("Edit Peer Name")).toBeTruthy();
    expect(input.value).toBe("renamed-api");
    expect(saveButton.disabled).toBe(true);
    fireEvent.submit(input.closest("form") as HTMLFormElement);
    expect(mockUpdate).toHaveBeenCalledTimes(1);
    expect(
      screen.getByRole("heading", { level: 1, hidden: true }).textContent,
    ).toContain("prod-api");
    expect(mockMutate).not.toHaveBeenCalled();

    // Once PUT succeeds, header updates, SWR caches revalidate, and modal closes.
    await act(async () => {
      resolveUpdate({ ...mockPeer, name: "renamed-api" });
      await Promise.resolve();
    });

    expect(screen.queryByText("Edit Peer Name")).toBeNull();
    expect(screen.getByRole("heading", { level: 1 }).textContent).toContain(
      "renamed-api",
    );
    expect(mockMutate).toHaveBeenCalledWith("/peers/peer-1");
    expect(mockMutate).toHaveBeenCalledWith("/groups");
  });

  it("does not trigger an unhandled rejection when Save Changes fails", async () => {
    mockHasChanges = true;
    mockUpdate.mockRejectedValueOnce({ code: 500, message: "internal error" });

    const unhandledRejections: unknown[] = [];
    const onUnhandledRejection = (reason: unknown) => {
      unhandledRejections.push(reason);
    };
    process.on("unhandledRejection", onUnhandledRejection);

    try {
      render(<PeerPage />);
      fireEvent.click(screen.getByRole("button", { name: "Save Changes" }));

      await flushMicrotasks();

      expect(mockUpdate).toHaveBeenCalledWith({ name: "prod-api" });
      expect(mockMutate).not.toHaveBeenCalled();
      expect(unhandledRejections).toHaveLength(0);
    } finally {
      process.off("unhandledRejection", onUnhandledRejection);
    }
  });
});
