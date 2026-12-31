import Button from "@components/Button";
import { Callout } from "@components/Callout";
import HelpText from "@components/HelpText";
import InlineLink from "@components/InlineLink";
import { Label } from "@components/Label";
import { ModalClose, ModalFooter } from "@components/modal/Modal";
import Paragraph from "@components/Paragraph";
import { ExternalLinkIcon, UsbIcon } from "lucide-react";
import * as React from "react";
import { useState } from "react";
import { SecurityKeyCheck } from "@/interfaces/PostureCheck";
import { PostureCheckCard } from "@/modules/posture-checks/ui/PostureCheckCard";

type Props = {
  value?: SecurityKeyCheck;
  onChange: (value: SecurityKeyCheck | undefined) => void;
  disabled?: boolean;
};

export const PostureCheckSecurityKey = ({
  value,
  onChange,
  disabled,
}: Props) => {
  const [open, setOpen] = useState(false);

  return (
    <PostureCheckCard
      open={open}
      setOpen={setOpen}
      key={open ? 1 : 0}
      active={!!value}
      title={"Security Key"}
      description={
        "Restrict access to peers with a security key of the peer's user plugged in."
      }
      icon={<UsbIcon size={18} />}
      iconClass={"bg-gradient-to-tr from-emerald-500 to-emerald-400"}
      modalWidthClass={"max-w-2xl"}
      onReset={() => onChange(undefined)}
    >
      <div className={"flex flex-col px-8 gap-2 pb-6"}>
        <div className={"mt-2"}>
          <Label>How it works</Label>
          <HelpText>
            A peer passes this check while a FIDO2 security key (e.g. YubiKey)
            registered to the peer&apos;s user and approved is plugged into the
            peer. Register keys on the user&apos;s page under Security Keys. One
            registered key unlocks all peers of its user.
          </HelpText>
        </div>
        <Callout variant={"warning"} className={"mb-2"}>
          Peers without a user, such as peers added with a setup key, and peers
          running the NetBird iOS or Android app always fail this check and are
          denied access.
        </Callout>
      </div>
      <ModalFooter className={"items-center"}>
        <div className={"w-full"}>
          <Paragraph className={"text-sm mt-auto"}>
            Learn more about
            <InlineLink
              href={
                "https://docs.netbird.io/how-to/manage-posture-checks#security-key-check"
              }
              target={"_blank"}
            >
              Security Key Check
              <ExternalLinkIcon size={12} />
            </InlineLink>
          </Paragraph>
        </div>
        <div className={"flex gap-3 w-full justify-end"}>
          <ModalClose asChild={true}>
            <Button variant={"secondary"}>Cancel</Button>
          </ModalClose>
          <Button
            variant={"primary"}
            disabled={disabled}
            onClick={() => {
              onChange({});
              setOpen(false);
            }}
          >
            Save
          </Button>
        </div>
      </ModalFooter>
    </PostureCheckCard>
  );
};
