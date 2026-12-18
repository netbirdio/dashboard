import { renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useExitNodePermissions } from "@/modules/exit-nodes/useExitNodePermissions";

let exitNodesEnabled = false;
const routes = { create: true, read: true, update: true, delete: true };

vi.mock("@utils/netbird", () => ({
  isExitNodesEnabled: () => exitNodesEnabled,
}));
vi.mock("@/contexts/PermissionsProvider", () => ({
  usePermissions: () => ({ permission: { routes } }),
}));

describe("useExitNodePermissions", () => {
  beforeEach(() => {
    exitNodesEnabled = false;
  });

  it("denies everything while exit nodes are disabled, even to route admins", () => {
    const { result } = renderHook(() => useExitNodePermissions());
    expect(result.current).toEqual({
      create: false,
      read: false,
      update: false,
      delete: false,
    });
  });

  it("follows the routes permissions once exit nodes are enabled", () => {
    exitNodesEnabled = true;
    const { result } = renderHook(() => useExitNodePermissions());
    expect(result.current).toBe(routes);
  });
});
