import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { Tenant, TenantStatus } from "@/cloud/msp/interfaces/Tenant";
import { MSPTenantModal } from "./MSPTenantModal";

const api = vi.hoisted(() => ({ put: vi.fn() }));

vi.mock("@utils/api", () => ({
  useApiCall: () => api,
  default: () => ({ isLoading: false }),
}));
vi.mock("@components/Notification", () => ({
  notify: ({ promise }: { promise: Promise<unknown> }) =>
    promise.catch(() => undefined),
}));
vi.mock("@/cloud/msp/contexts/TenantsProvider", () => ({
  useTenants: () => ({}),
}));
vi.mock("@/cloud/msp/hooks/useConfirmDomain", () => ({
  useConfirmDomain: () => vi.fn(),
}));
vi.mock("@/modules/groups/useGroupHelper", () => ({
  default: () => [[], vi.fn(), { save: async () => [] }],
}));
vi.mock("@/cloud/msp/MSPTenantPermissionsTab", () => ({
  MSPTenantPermissionsTab: () => null,
}));
vi.mock("@/cloud/msp/MSPTenantPlanTab", () => ({
  MSPTenantPlanTab: () => null,
  MSPTenantPlanTabTrigger: () => null,
}));

vi.stubGlobal(
  "ResizeObserver",
  class {
    observe() {}
    unobserve() {}
    disconnect() {}
  },
);

// The domains are saved first. Comparing a retry with the domains from before
// skipped the request that puts the old one back, and reported a success.
it("saves restored login domains after the rest of the update failed", async () => {
  const tenant = {
    id: "t1",
    name: "Acme",
    domain: "acme.com",
    status: TenantStatus.Active,
    groups: [],
    login_domains: ["old.example"],
  } as unknown as Tenant;
  render(<MSPTenantModal open={true} setOpen={vi.fn()} tenant={tenant} />);

  const save = async (domain: string) => {
    api.put.mockClear();
    fireEvent.change(screen.getByTestId("domain-input"), {
      target: { value: domain },
    });
    const button = screen.getByTestId<HTMLButtonElement>("tenant-save");
    await waitFor(() => expect(button.disabled).toBe(false));
    fireEvent.click(button);
    await waitFor(() => expect(api.put).toHaveBeenCalledTimes(2));
    return api.put.mock.calls[0];
  };

  fireEvent.change(screen.getByTestId("tenant-name"), {
    target: { value: "Acme 2" },
  });
  api.put.mockImplementation((_, path: string) =>
    path.endsWith("/login-domains") ? Promise.resolve() : Promise.reject({}),
  );
  const path = "/t1/login-domains";
  expect(await save("new.example")).toEqual([
    { domains: ["new.example"] },
    path,
  ]);
  expect(await save("old.example")).toEqual([
    { domains: ["old.example"] },
    path,
  ]);
});
