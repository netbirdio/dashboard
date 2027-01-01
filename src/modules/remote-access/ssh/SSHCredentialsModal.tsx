import Button from "@components/Button";
import HelpText from "@components/HelpText";
import InlineLink from "@components/InlineLink";
import { Input } from "@components/Input";
import { Label } from "@components/Label";
import {
  Modal,
  ModalClose,
  ModalContent,
  ModalFooter,
} from "@components/modal/Modal";
import ModalHeader from "@components/modal/ModalHeader";
import Paragraph from "@components/Paragraph";
import Separator from "@components/Separator";
import { getOperatingSystem } from "@hooks/useOperatingSystem";
import { usesStandardSSHPort } from "@utils/version";
import {
  ChevronsLeftRightEllipsis,
  ExternalLinkIcon,
  TerminalIcon,
  User2,
} from "lucide-react";
import * as React from "react";
import { useMemo, useState } from "react";
import { useTranslations } from "@/i18n/LocaleProvider";
import { OperatingSystem } from "@/interfaces/OperatingSystem";
import { Peer } from "@/interfaces/Peer";
import {
  IPVersionSelect,
  type IPVersion,
} from "@/modules/remote-access/IPVersionSelect";
import { SSH_DOCS_LINK } from "@/modules/remote-access/ssh/useSSH";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  peer: Peer;
};

export const SSHCredentialsModal = ({ open, onOpenChange, peer }: Props) => {
  const t = useTranslations();
  const [username, setUsername] = useState(
    getOperatingSystem(peer.os) === OperatingSystem.WINDOWS
      ? "Administrator"
      : "root",
  );

  const initialPort = usesStandardSSHPort(peer.version) ? "22" : "44338";
  const [port, setPort] = useState(initialPort);
  const [ipVersion, setIpVersion] = useState<IPVersion>("4");

  const userNameError = useMemo(() => {
    if (username?.length === 0) return t("remoteAccess.usernameRequired");
  }, [username, t]);

  const portError = useMemo(() => {
    const portNumber = Number(port);
    const isValid =
      Number.isInteger(portNumber) && portNumber > 0 && portNumber <= 65535;
    if (!isValid) return t("remoteAccess.portRangeError");
  }, [port, t]);

  const hasAnyError = useMemo(() => {
    if (userNameError !== undefined) return true;
    return portError !== undefined;
  }, [userNameError, portError]);

  const openSSHWindow = () => {
    const encodedUsername = encodeURIComponent(username.trim());
    const encodedPort = encodeURIComponent(port.trim());
    const ipVersionParam = ipVersion === "6" ? "&ip_version=6" : "";

    window.open(
      `/peer/ssh?id=${peer.id}&user=${encodedUsername}&port=${encodedPort}${ipVersionParam}`,
      "_blank",
      "noopener,noreferrer,width=800,height=450,left=100,top=100,location=no,toolbar=no,menubar=no,status=no",
    );
    onOpenChange(false);
  };

  return (
    <Modal open={open} onOpenChange={onOpenChange}>
      <ModalContent maxWidthClass={"max-w-lg"}>
        <ModalHeader
          icon={<TerminalIcon size={18} />}
          title={peer.name}
          description={t("remoteAccess.connectViaSsh", { host: peer.ip })}
          color={"netbird"}
        />
        <Separator />

        <div className={"px-8 py-6 flex flex-col gap-8"}>
          <div className={""}>
            <Label>{t("remoteAccess.usernameAndPort")}</Label>
            <HelpText>{t("remoteAccess.usernameAndPortHelp")}</HelpText>
            <div className={"flex flex-col gap-2 w-full"}>
              <Input
                placeholder={"root"}
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                customSuffix={`@${
                  ipVersion === "6" && peer.ipv6 ? peer.ipv6 : peer.ip
                }`}
                data-1p-ignore
                autoComplete={"off"}
                error={userNameError}
                errorTooltip={true}
                errorTooltipPosition={"top-right"}
                customPrefix={
                  <User2 size={16} className={"text-nb-gray-300"} />
                }
              />
              <Input
                maxWidthClass={""}
                placeholder={initialPort}
                min={1}
                max={65535}
                value={port}
                type={"number"}
                error={portError}
                errorTooltip={true}
                errorTooltipPosition={"top-right"}
                onChange={(e) => setPort(e.target.value)}
                customPrefix={
                  <ChevronsLeftRightEllipsis
                    size={16}
                    className={"text-nb-gray-300"}
                  />
                }
              />
            </div>
          </div>
          <div>
            <Label>{t("remoteAccess.ipVersionLabel")}</Label>
            <HelpText>{t("remoteAccess.ipVersionHelp")}</HelpText>
            <IPVersionSelect
              value={ipVersion}
              onChange={setIpVersion}
              hasIPv6={!!peer.ipv6}
            />
          </div>
        </div>

        <ModalFooter className={"items-center"}>
          <div className={"w-full"}>
            <Paragraph className={"text-sm mt-auto"}>
              {t.rich("remoteAccess.learnMoreAbout", {
                topic: "SSH",
                link: (chunks) => (
                  <InlineLink href={SSH_DOCS_LINK} target={"_blank"}>
                    {chunks}
                    <ExternalLinkIcon size={12} />
                  </InlineLink>
                ),
              })}
            </Paragraph>
          </div>
          <div className={"flex gap-3 w-full justify-end"}>
            <ModalClose asChild={true}>
              <Button variant={"secondary"}>{t("common.cancel")}</Button>
            </ModalClose>

            <Button
              variant={"primary"}
              disabled={hasAnyError}
              onClick={openSSHWindow}
            >
              {t("remoteAccess.connect")}
            </Button>
          </div>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
};
