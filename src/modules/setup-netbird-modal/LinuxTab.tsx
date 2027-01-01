import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@components/Accordion";
import { Callout } from "@components/Callout";
import Code from "@components/Code";
import { SelectDropdown } from "@components/select/SelectDropdown";
import Separator from "@components/Separator";
import Steps from "@components/Steps";
import TabsContentPadding, { TabsContent } from "@components/Tabs";
import { PackageIcon, TerminalSquareIcon } from "lucide-react";
import React, { useState } from "react";
import { useTranslations } from "@/i18n/LocaleProvider";
import type { MessageId } from "@/i18n/translate";
import { OperatingSystem } from "@/interfaces/OperatingSystem";
import {
  NetBirdUpCommand,
  RoutingPeerSetupKeyInfo,
} from "@/modules/setup-netbird-modal/SetupModal";

type Props = {
  setupKey?: string;
  setupKeyContent?: React.ReactNode;
  setupKeyPlaceholder?: string;
  showSetupKeyInfo?: boolean;
  hostname?: string;
};

type Distro = {
  label: string;
  value: string;
  /** Commands that register the NetBird package repository. */
  repository: string[];
  /** Commands that run before the install lines, after the repository is added. */
  beforeInstall?: string[];
  cli: string;
  /**
   * Desktop app install lines. Omitted when the distribution cannot run it,
   * in which case only the CLI is offered.
   */
  desktopApp?: string[];
  note: MessageId;
};

const YUM_REPOSITORY = [
  "sudo tee /etc/yum.repos.d/netbird.repo <<EOF",
  "[netbird]",
  "name=netbird",
  "baseurl=https://pkgs.netbird.io/yum/",
  "enabled=1",
  "gpgcheck=1",
  "gpgkey=https://pkgs.netbird.io/yum/repodata/repomd.xml.key",
  "repo_gpgcheck=1",
  "EOF",
];

// The desktop app links GTK 4.10+ and WebKitGTK 6.0, and the released
// packages do not declare those as dependencies, so each install line names
// them explicitly. Distributions below that floor get the CLI only.
const DISTROS: Distro[] = [
  {
    label: "Debian / Ubuntu (APT)",
    value: "apt",
    repository: [
      "sudo apt-get update",
      "sudo apt-get install ca-certificates curl gnupg -y",
      "curl -sSL https://pkgs.netbird.io/debian/public.key | sudo gpg --dearmor --output /usr/share/keyrings/netbird-archive-keyring.gpg",
      `echo 'deb [signed-by=/usr/share/keyrings/netbird-archive-keyring.gpg] https://pkgs.netbird.io/debian stable main' | sudo tee /etc/apt/sources.list.d/netbird.list`,
    ],
    beforeInstall: ["sudo apt-get update"],
    cli: "sudo apt-get install netbird",
    desktopApp: [
      "sudo apt-get install netbird-ui libgtk-4-1 libwebkitgtk-6.0-4 xdg-utils",
    ],
    note: "setupNetbirdModal.aptDesktopNote",
  },
  {
    label: "Fedora (DNF)",
    value: "fedora",
    repository: YUM_REPOSITORY,
    cli: "sudo dnf install netbird",
    desktopApp: ["sudo dnf install netbird-ui gtk4 webkitgtk6.0 xdg-utils"],
    note: "setupNetbirdModal.fedoraDesktopNote",
  },
  {
    label: "RHEL / AlmaLinux / Rocky (DNF)",
    value: "rhel",
    repository: YUM_REPOSITORY,
    cli: "sudo dnf install netbird",
    // WebKitGTK 6.0 ships in EPEL rather than the base repositories, so the
    // desktop app path enables it first. CLI-only users do not need it.
    desktopApp: [
      "sudo dnf install epel-release -y",
      "sudo dnf install netbird-ui gtk4 webkitgtk6.0 xdg-utils",
    ],
    note: "setupNetbirdModal.rhelDesktopNote",
  },
  {
    label: "openSUSE (Zypper)",
    value: "opensuse",
    // Zypper does not read gpgkey= from a .repo file, so the repository key is
    // imported by an explicit refresh instead of the YUM_REPOSITORY snippet.
    repository: [
      "sudo zypper --non-interactive addrepo -f -g https://pkgs.netbird.io/yum/ netbird",
      "sudo zypper --gpg-auto-import-keys refresh netbird",
    ],
    cli: "sudo zypper install netbird",
    desktopApp: [
      "sudo zypper install netbird-ui libgtk-4-1 libwebkitgtk-6_0-4 xdg-utils",
    ],
    note: "setupNetbirdModal.suseDesktopNote",
  },
  {
    label: "Amazon Linux (YUM)",
    value: "amazon",
    repository: YUM_REPOSITORY,
    cli: "sudo yum install netbird",
    note: "setupNetbirdModal.amazonDesktopNote",
  },
];

export default function LinuxTab({
  setupKey,
  setupKeyContent,
  setupKeyPlaceholder,
  showSetupKeyInfo = false,
  hostname,
}: Readonly<Props>) {
  const t = useTranslations();
  const [distroValue, setDistroValue] = useState(DISTROS[0].value);
  const distro =
    DISTROS.find((option) => option.value === distroValue) ?? DISTROS[0];

  const runStep = setupKeyContent ? 3 : 2;
  const usingSetupKey = !!setupKey || !!setupKeyPlaceholder;

  const hasDesktopApp = !!distro.desktopApp?.length;
  const installLines = [
    ...(distro.beforeInstall ?? []),
    distro.cli,
    ...(distro.desktopApp ?? []),
  ];

  return (
    <TabsContent value={String(OperatingSystem.LINUX)}>
      <TabsContentPadding>
        <p className={"font-medium flex gap-3 items-center text-base"}>
          <TerminalSquareIcon size={16} />
          {t("setupNetbirdModal.installWithCli")}
        </p>
        <Steps>
          <Steps.Step step={1}>
            <Code>curl -fsSL https://pkgs.netbird.io/install.sh | sh</Code>
          </Steps.Step>
          {setupKeyContent && (
            <Steps.Step step={2}>{setupKeyContent}</Steps.Step>
          )}
          <Steps.Step step={runStep} line={false}>
            <p>
              {t(
                usingSetupKey
                  ? "setupNetbirdModal.runNetBird"
                  : "setupNetbirdModal.runAndLogin",
              )}
              {showSetupKeyInfo && <RoutingPeerSetupKeyInfo />}
            </p>
            <NetBirdUpCommand
              setupKey={setupKey}
              setupKeyPlaceholder={setupKeyPlaceholder}
              hostname={hostname}
            />
          </Steps.Step>
        </Steps>
      </TabsContentPadding>
      <Separator />
      <TabsContentPadding>
        <Accordion type="single" collapsible>
          <AccordionItem value="item-1">
            <AccordionTrigger>
              <PackageIcon size={16} />
              {t("setupNetbirdModal.installWithPackageManager")}
            </AccordionTrigger>
            <AccordionContent>
              <div className={"mt-1"}>
                <SelectDropdown
                  value={distroValue}
                  className={"w-[280px]"}
                  onChange={setDistroValue}
                  placeholder={t("setupNetbirdModal.selectDistribution")}
                  options={DISTROS.map(({ label, value }) => ({
                    label,
                    value,
                  }))}
                  data-testid={"linux-distro-select"}
                />
              </div>
              <Steps>
                <Steps.Step step={1}>
                  <p>{t("setupNetbirdModal.addRepository")}</p>
                  <Code codeToCopy={distro.repository.join("\n")}>
                    {distro.repository.map((line) => (
                      <Code.Line key={line}>{line}</Code.Line>
                    ))}
                  </Code>
                </Steps.Step>
                <Steps.Step step={2}>
                  <p>{t("setupNetbirdModal.installNetBird")}</p>
                  <Code codeToCopy={installLines.join("\n")}>
                    {distro.beforeInstall?.map((line) => (
                      <Code.Line key={line}>{line}</Code.Line>
                    ))}
                    {hasDesktopApp && (
                      <Code.Comment>
                        {t("setupNetbirdModal.cliOnlyComment")}
                      </Code.Comment>
                    )}
                    <Code.Line>{distro.cli}</Code.Line>
                    {hasDesktopApp && (
                      <>
                        <Code.Comment>
                          {t("setupNetbirdModal.desktopComment")}
                        </Code.Comment>
                        {distro.desktopApp?.map((line) => (
                          <Code.Line key={line}>{line}</Code.Line>
                        ))}
                      </>
                    )}
                  </Code>
                  <Callout variant={"info"} className={"mt-1"}>
                    {t(distro.note)}
                    {hasDesktopApp &&
                      t("setupNetbirdModal.desktopArchitectureNote")}
                  </Callout>
                </Steps.Step>
                <Steps.Step step={3} line={false}>
                  <p>
                    {t(
                      usingSetupKey
                        ? "setupNetbirdModal.runNetBird"
                        : "setupNetbirdModal.runAndLogin",
                    )}
                    {showSetupKeyInfo && <RoutingPeerSetupKeyInfo />}
                  </p>
                  <NetBirdUpCommand
                    setupKey={setupKey}
                    setupKeyPlaceholder={setupKeyPlaceholder}
                    hostname={hostname}
                  />
                </Steps.Step>
              </Steps>
            </AccordionContent>
          </AccordionItem>
        </Accordion>
      </TabsContentPadding>
    </TabsContent>
  );
}
