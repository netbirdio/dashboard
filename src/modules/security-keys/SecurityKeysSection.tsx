import Button from "@components/Button";
import { Callout } from "@components/Callout";
import Paragraph from "@components/Paragraph";
import { IconCirclePlus } from "@tabler/icons-react";
import React from "react";
import { User } from "@/interfaces/User";
import AddSecurityKeyModal from "@/modules/security-keys/AddSecurityKeyModal";
import SecurityKeysTable from "@/modules/security-keys/SecurityKeysTable";
import { useSecurityKeyPermissions } from "@/modules/security-keys/useSecurityKeyPermissions";

type Props = {
  user: User;
};

export default function SecurityKeysSection({ user }: Readonly<Props>) {
  const { canCreate, needsApproval } = useSecurityKeyPermissions(user);

  return (
    <div className={"px-8"}>
      <div className={"max-w-6xl"}>
        <div className={"flex justify-between items-center"}>
          <div>
            <h2>Security Keys</h2>
            <Paragraph>
              Approved FIDO2 security keys (e.g. YubiKey) of this user satisfy
              security key posture checks on all of the user&apos;s peers.
            </Paragraph>
          </div>
          <div className={"inline-flex gap-4 justify-end"}>
            <AddSecurityKeyModal user={user}>
              <Button
                variant={"primary"}
                disabled={!canCreate}
                data-testid={"security-key-open-modal"}
              >
                <IconCirclePlus size={16} />
                Register Security Key
              </Button>
            </AddSecurityKeyModal>
          </div>
        </div>
        {needsApproval && (
          <Callout className={"mt-5"}>
            Keys you register wait for approval by an administrator. Contact
            them to approve or remove a key.
          </Callout>
        )}
        <SecurityKeysTable user={user} />
      </div>
    </div>
  );
}
