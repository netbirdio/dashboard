import { usePermissions } from "@/contexts/PermissionsProvider";
import { SecurityKey } from "@/interfaces/SecurityKey";
import { User } from "@/interfaces/User";

/**
 * useSecurityKeyPermissions returns which security key actions the logged-in
 * user may perform on the keys of the given user. Users always read and register
 * their own keys. Without self-management those keys wait for approval and only
 * pending ones can be removed by their owner.
 */
export const useSecurityKeyPermissions = (user: User) => {
  const { permission, securityKeysSelfManaged } = usePermissions();
  const isOwnUser = !!user.is_current;

  return {
    canRead: permission.security_keys.read || isOwnUser,
    canCreate: permission.security_keys.create || isOwnUser,
    canApprove: permission.security_keys.update,
    canDelete: (key: SecurityKey) =>
      permission.security_keys.delete ||
      (isOwnUser && (!key.approved || securityKeysSelfManaged)),
    needsApproval:
      isOwnUser && !permission.security_keys.create && !securityKeysSelfManaged,
  };
};
