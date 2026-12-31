import Button from "@components/Button";
import FancyToggleSwitch from "@components/FancyToggleSwitch";
import { notify } from "@components/Notification";
import * as Tabs from "@radix-ui/react-tabs";
import { useApiCall } from "@utils/api";
import { GaugeIcon, UsbIcon } from "lucide-react";
import React, { useState } from "react";
import { useSWRConfig } from "swr";
import { usePermissions } from "@/contexts/PermissionsProvider";
import { useHasChanges } from "@/hooks/useHasChanges";
import { Account } from "@/interfaces/Account";

type Props = {
  account: Account;
};

export default function PermissionsTab({ account }: Props) {
  const { permission } = usePermissions();

  const { mutate } = useSWRConfig();
  const saveRequest = useApiCall<Account>("/accounts/" + account.id);

  const [userViewBlocked, setUserViewBlocked] = useState<boolean>(
    account?.settings.regular_users_view_blocked ?? false,
  );

  const [securityKeySelfManagement, setSecurityKeySelfManagement] =
    useState<boolean>(
      account?.settings.security_key_self_management_enabled ?? false,
    );

  const { hasChanges, updateRef } = useHasChanges([
    userViewBlocked,
    securityKeySelfManagement,
  ]);

  const saveChanges = async () => {
    notify({
      title: "Permission Settings",
      description: "Permissions were updated successfully.",
      promise: saveRequest
        .put({
          id: account.id,
          settings: {
            ...account.settings,
            regular_users_view_blocked: userViewBlocked,
            security_key_self_management_enabled: securityKeySelfManagement,
          },
        })
        .then(() => {
          mutate("/accounts");
          updateRef([userViewBlocked, securityKeySelfManagement]);
        }),
      loadingMessage: "Updating permissions...",
    });
  };

  return (
    <Tabs.Content value={"permissions"} className={"w-full"}>
      <div className={"p-default py-6 max-w-xl"}>
        <div className={"flex items-start justify-between -mt-1"}>
          <h1>Permissions</h1>
          <Button
            variant={"primary"}
            disabled={!hasChanges || !permission.settings.update}
            onClick={saveChanges}
            data-testid="save-permissions-settings"
          >
            Save Changes
          </Button>
        </div>

        <div className={"flex flex-col gap-6 mt-8 mb-3"}>
          <FancyToggleSwitch
            value={userViewBlocked}
            onChange={setUserViewBlocked}
            data-testid="restrict-regular-users"
            label={
              <>
                <GaugeIcon size={15} />
                Restrict dashboard for regular users
              </>
            }
            helpText={
              "Access to the dashboard will be limited and regular users will not be able to view any peers."
            }
            disabled={!permission.settings.update}
          />
          <FancyToggleSwitch
            value={securityKeySelfManagement}
            onChange={setSecurityKeySelfManagement}
            data-testid="security-key-self-management"
            label={
              <>
                <UsbIcon size={15} />
                Allow users to manage their own security keys
              </>
            }
            helpText={
              "Keys users register for themselves are approved without an administrator and users can remove their own keys. When disabled, keys users register wait for approval."
            }
            disabled={!permission.settings.update}
          />
        </div>
      </div>
    </Tabs.Content>
  );
}
