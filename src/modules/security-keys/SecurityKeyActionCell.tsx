import Button from "@components/Button";
import { notify } from "@components/Notification";
import { useApiCall } from "@utils/api";
import { Check, Trash2 } from "lucide-react";
import * as React from "react";
import { useSWRConfig } from "swr";
import { useDialog } from "@/contexts/DialogProvider";
import { useUserContext } from "@/contexts/UserProvider";
import { SecurityKey } from "@/interfaces/SecurityKey";
import { useSecurityKeyPermissions } from "@/modules/security-keys/useSecurityKeyPermissions";

type Props = {
  securityKey: SecurityKey;
};

export default function SecurityKeyActionCell({
  securityKey,
}: Readonly<Props>) {
  const { user } = useUserContext();
  const { canApprove, canDelete } = useSecurityKeyPermissions(user);
  const { confirm } = useDialog();
  const { mutate } = useSWRConfig();
  const keysUrl = `/users/${user.id}/security-keys`;
  const keyRequest = useApiCall<SecurityKey>(`${keysUrl}/${securityKey.id}`);
  const label = securityKey.name || "Unnamed key";

  const approve = () => {
    notify({
      title: label,
      description: "Security key was successfully approved",
      promise: keyRequest.post({}, "/approve").then(() => mutate(keysUrl)),
      loadingMessage: "Approving the security key...",
    });
  };

  const handleConfirm = async () => {
    const choice = await confirm({
      title: `Delete '${label}'?`,
      description:
        "Peers of this user will fail security key posture checks with this key. This action cannot be undone.",
      confirmText: "Delete",
      cancelText: "Cancel",
      type: "danger",
    });
    if (!choice) return;
    notify({
      title: label,
      description: "Security key was successfully deleted",
      promise: keyRequest.del().then(() => mutate(keysUrl)),
      loadingMessage: "Deleting the security key...",
    });
  };

  return (
    <div className={"flex justify-end gap-3 pr-4"}>
      {canApprove && !securityKey.approved && (
        <Button
          variant={"secondary"}
          size={"sm"}
          onClick={approve}
          data-testid={"security-key-approve"}
        >
          <Check size={16} />
          Approve
        </Button>
      )}
      <Button
        disabled={!canDelete(securityKey)}
        variant={"danger-outline"}
        size={"sm"}
        onClick={handleConfirm}
        data-testid={"security-key-delete"}
      >
        <Trash2 size={16} />
        Delete
      </Button>
    </div>
  );
}
