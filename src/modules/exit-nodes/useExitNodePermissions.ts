import { isExitNodesEnabled } from "@utils/netbird";
import { usePermissions } from "@/contexts/PermissionsProvider";
import { Permission } from "@/interfaces/Permission";

const NO_ACCESS: Permission = {
  create: false,
  read: false,
  update: false,
  delete: false,
};

/**
 * Exit nodes used to be network routes and have no permission module of
 * their own yet, so they follow the routes permissions. Change it here once
 * the management API adds one.
 *
 * Until exit nodes are enabled (EXIT_NODES_ENABLED), nobody gets access: this keeps
 * every exit node surface that checks it (peer tab, policy destinations,
 * Control Center) hidden, and skips the /exit-nodes requests.
 */
export const useExitNodePermissions = (): Permission => {
  const { permission } = usePermissions();
  return isExitNodesEnabled() ? permission.routes : NO_ACCESS;
};
