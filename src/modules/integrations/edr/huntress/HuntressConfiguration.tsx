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
import { notify } from "@components/Notification";
import Paragraph from "@components/Paragraph";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@components/Tabs";
import { GradientFadedBackground } from "@components/ui/GradientFadedBackground";
import { useHasChanges } from "@hooks/useHasChanges";
import { IconInfoCircle } from "@tabler/icons-react";
import { useApiCall } from "@utils/api";
import { cn } from "@utils/helpers";
import {
  AlertOctagon,
  Cog,
  ExternalLinkIcon,
  FolderGit2,
  KeyRound,
  RefreshCcw,
  ShieldCheckIcon,
} from "lucide-react";
import React, { useReducer, useState } from "react";
import { useSWRConfig } from "swr";
import integrationImage from "@/assets/integrations/huntress.png";
import FullTooltip from "@/components/FullTooltip";
import { PeerGroupSelector } from "@/components/PeerGroupSelector";
import { useDialog } from "@/contexts/DialogProvider";
import { useGroups } from "@/contexts/GroupsProvider";
import { useTranslations } from "@/i18n/LocaleProvider";
import { HuntressIntegration } from "@/interfaces/EDR";
import useGroupHelper from "@/modules/groups/useGroupHelper";
import {
  HUNTRESS_DOCUMENTATION_URL,
  HUNTRESS_NETBIRD_DOCUMENTATION_URL,
  matchAttributesReducer,
} from "@/modules/integrations/edr/huntress/Huntress";
import {
  DEFAULT_STALE_GRACE,
  EDRStaleGraceInput,
  isValidStaleGrace,
} from "@/modules/integrations/edr/EDRStaleGraceInput";
import {
  DEFAULT_SYNC_INTERVAL,
  EDRSyncIntervalInput,
  isValidSyncInterval,
} from "@/modules/integrations/edr/EDRSyncIntervalInput";
import { IntegrationModalHeader } from "@/modules/integrations/IntegrationModalHeader";
import { HuntressMatchSettings } from "@/modules/integrations/edr/huntress/HuntressMatchSettings";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess?: () => void;
  config: HuntressIntegration;
};

export default function HuntressConfiguration({
  open,
  onOpenChange,
  onSuccess,
  config,
}: Props) {
  const { isLoading } = useGroups();

  return (
    !isLoading && (
      <Modal open={open} onOpenChange={onOpenChange} key={open ? 1 : 0}>
        <ConfigurationContent
          onSuccess={() => {
            onOpenChange(false);
            onSuccess && onSuccess();
          }}
          config={config}
        />
      </Modal>
    )
  );
}

type ModalProps = {
  onSuccess: () => void;
  config: HuntressIntegration;
};

export function ConfigurationContent({
  onSuccess,
  config,
}: Readonly<ModalProps>) {
  const translate = useTranslations();
  const { mutate } = useSWRConfig();
  const { confirm } = useDialog();

  const [tab, setTab] = useState<string>("peer-approval");

  const integrationRequest = useApiCall<HuntressIntegration>(
    "/integrations/edr/huntress",
  );

  const secretPlaceholder = "******************************";
  const [apiKey, setApiKey] = useState(secretPlaceholder);
  const [apiSecret, setApiSecret] = useState(secretPlaceholder);

  const [lastSyncedInterval, setLastSyncedInterval] = useState(
    config.last_synced_interval?.toString() || "24",
  );
  const [syncInterval, setSyncInterval] = useState(
    (config.sync_interval ?? DEFAULT_SYNC_INTERVAL).toString(),
  );
  const [staleGraceEnabled, setStaleGraceEnabled] = useState(
    config.stale_grace_minutes > 0,
  );
  const [staleGrace, setStaleGrace] = useState(
    (config.stale_grace_minutes || DEFAULT_STALE_GRACE).toString(),
  );
  const [staleGraceNewPeers, setStaleGraceNewPeers] = useState(
    config.stale_grace_new_peers ?? false,
  );
  const [matchAttributes, dispatchMatchAttributes] = useReducer(
    matchAttributesReducer,
    config.match_attributes,
  );

  const [groups, setGroups, { save: saveGroups }] = useGroupHelper({
    initial: config.groups.map((g) => {
      const isString = typeof g === "string";
      return isString ? g : g.id;
    }) as string[],
  });

  const deleteIntegration = async () => {
    const choice = await confirm({
      title: translate("integrations.edrDeleteTitle"),
      description: translate("integrations.edrConfirmDeleteDescription"),
      confirmText: translate("common.delete"),
      cancelText: translate("common.cancel"),
      type: "danger",
    });

    if (!choice) return;

    notify({
      title: translate("integrations.edrIntegrationTitle", { name: "Huntress" }),
      description: translate("integrations.edrDeletedDescription", {
        name: "Huntress",
      }),
      promise: integrationRequest.del({}).then(() => {
        mutate("/integrations/edr/huntress");
        onSuccess();
      }),
      loadingMessage: translate("integrations.edrDeletingLoading"),
    });
  };

  const updateIntegration = async () => {
    const savedGroups = await saveGroups();

    notify({
      title: translate("integrations.edrIntegrationTitle", { name: "Huntress" }),
      description: translate("integrations.edrUpdatedDescription", {
        name: "Huntress",
      }),
      promise: integrationRequest
        .put({
          api_key: secretPlaceholder === apiKey ? undefined : apiKey,
          api_secret: secretPlaceholder === apiSecret ? undefined : apiSecret,
          groups: savedGroups.map((group) => group.id) || [],
          last_synced_interval: Number(lastSyncedInterval || 24),
          sync_interval: Number(syncInterval),
          stale_grace_minutes: staleGraceEnabled ? Number(staleGrace) : 0,
          stale_grace_new_peers: staleGraceEnabled && staleGraceNewPeers,
          match_attributes: matchAttributes,
          enabled: config.enabled,
        })
        .then(() => {
          mutate("/integrations/edr/huntress");
          onSuccess();
        }),
      loadingMessage: translate("integrations.edrUpdatingLoading"),
    });
  };

  const { hasChanges } = useHasChanges([
    apiSecret,
    apiKey,
    matchAttributes,
    groups,
    lastSyncedInterval,
    syncInterval,
    staleGraceEnabled,
    staleGrace,
    staleGraceNewPeers,
  ]);
  const canSave =
    hasChanges &&
    groups.length &&
    isValidSyncInterval(syncInterval) &&
    isValidStaleGrace(staleGraceEnabled, staleGrace);

  return (
    <ModalContent
      maxWidthClass={cn("relative max-w-[650px]")}
      showClose={true}
      className={""}
      autoFocus={false}
    >
      <GradientFadedBackground />

      <IntegrationModalHeader
        image={integrationImage}
        title={translate("integrations.edrConfigurationTitle", { name: "Huntress" })}
        description={translate("integrations.edrHuntressConfigDescription")}
      />

      <Tabs
        defaultValue={tab}
        onValueChange={(v) => setTab(v)}
        className={"mt-6"}
      >
        <TabsList justify={"start"} className={"px-8"}>
          <TabsTrigger value={"peer-approval"}>
            <FolderGit2
              size={14}
              className={
                "text-nb-gray-500 group-data-[state=active]/trigger:text-netbird transition-all"
              }
            />
            {translate("common.peerApproval")}
          </TabsTrigger>
          <TabsTrigger value={"compliance"}>
            <ShieldCheckIcon
              size={14}
              className={
                "text-nb-gray-500 group-data-[state=active]/trigger:text-netbird transition-all"
              }
            />
            {translate("integrations.edrCompliance")}
          </TabsTrigger>
          <TabsTrigger value={"settings"}>
            <Cog
              size={14}
              className={
                "text-nb-gray-500 group-data-[state=active]/trigger:text-netbird transition-all"
              }
            />
            {translate("common.settings")}
          </TabsTrigger>
          <TabsTrigger value={"danger"}>
            <AlertOctagon
              size={14}
              className={
                "text-nb-gray-500 group-data-[state=active]/trigger:text-netbird transition-all"
              }
            />
            {translate("common.dangerZoneTitle")}
          </TabsTrigger>
        </TabsList>

        <TabsContent value={"peer-approval"} className={"px-8"}>
          <div>
            <Label>
              <div className={"flex gap-2 items-center"}>
                <FolderGit2 size={14} />
                {translate("common.groups")}
              </div>
            </Label>
            <HelpText className={"mt-2"}>
              {translate("integrations.edrSelectGroupsFor", { name: "Huntress" })}
            </HelpText>

            <PeerGroupSelector values={groups} onChange={setGroups} />
          </div>
        </TabsContent>

        <TabsContent value={"compliance"} className={"px-8"}>
          <div className={""}>
            <Label>
              <div className={"flex gap-2 items-center"}>
                {translate("integrations.edrRequirements")}
              </div>
            </Label>
            <HelpText className={"mt-2"}>
              {translate.rich("integrations.edrHuntressComplianceHelp", {
                link: (chunks) => (
                  <InlineLink
                    href={HUNTRESS_DOCUMENTATION_URL}
                    target={"_blank"}
                  >
                    {chunks}
                    <ExternalLinkIcon size={12} />
                  </InlineLink>
                ),
              })}
            </HelpText>

            <HuntressMatchSettings
              value={matchAttributes}
              dispatch={dispatchMatchAttributes}
            />
          </div>
        </TabsContent>

        <TabsContent value={"settings"} className={"px-8 text-sm"}>
          <div className={"mb-3 flex flex-row gap-3 w-full justify-between"}>
            <div>
              <Label>
                <div className={"flex gap-2 items-center"}>
                  <RefreshCcw size={14} />
                  {translate("integrations.edrSyncWindowLabel")}
                </div>
              </Label>
              <FullTooltip
                interactive={false}
                content={
                  <div className={"max-w-xs text-xs"}>
                    {translate("integrations.edrSyncWindowExample", {
                      name: "Huntress",
                    })}
                  </div>
                }
              >
                <HelpText className={"max-w-sm mt-1"}>
                  {translate("integrations.edrSyncWindowHelp", {
                    name: "Huntress",
                  })}
                  <IconInfoCircle
                    size={14}
                    className={"relative inline ml-1 -top-[1px]"}
                  />
                </HelpText>
              </FullTooltip>
            </div>

            <Input
              placeholder={"24"}
              min={24}
              max={336}
              className={"w-full min-w-[130px] ml-auto"}
              value={lastSyncedInterval}
              type={"number"}
              onChange={(e) => setLastSyncedInterval(e.target.value)}
              customSuffix={translate("integrations.edrHours")}
            />
          </div>

          <div className={"flex-col gap-3 flex"}>
            <Input
              autoCorrect={"off"}
              type={"text"}
              className={"w-full"}
              customPrefix={
                <div className={"min-w-[165px] flex gap-2 items-center"}>
                  <KeyRound size={16} />
                  {translate("integrations.edrApiKey")}
                </div>
              }
              placeholder={"hk_30813a372c41f72f1892"}
              value={apiKey}
              onFocus={(e) => {
                if (e.target.value == secretPlaceholder) {
                  e.target.value = "";
                }
              }}
              onBlur={(e) => {
                if (!e.target.value.length) {
                  e.target.value = secretPlaceholder;
                }
              }}
              onChange={(e) => setApiKey(e.target.value)}
            />
            <Input
              autoCorrect={"off"}
              type={"text"}
              className={"w-full"}
              customPrefix={
                <div className={"min-w-[165px] flex gap-2 items-center"}>
                  <KeyRound size={16} />
                  {translate("integrations.edrApiSecret")}
                </div>
              }
              placeholder={"hs_3b80d8e463aeb037ac211fafb7fc59c1"}
              value={apiSecret}
              onFocus={(e) => {
                if (e.target.value == secretPlaceholder) {
                  e.target.value = "";
                }
              }}
              onBlur={(e) => {
                if (!e.target.value.length) {
                  e.target.value = secretPlaceholder;
                }
              }}
              onChange={(e) => setApiSecret(e.target.value)}
            />
          </div>

          <EDRSyncIntervalInput
            name={"Huntress"}
            value={syncInterval}
            onChange={setSyncInterval}
            className={"mt-6"}
          />
          <EDRStaleGraceInput
            name={"Huntress"}
            enabled={staleGraceEnabled}
            onEnabledChange={setStaleGraceEnabled}
            value={staleGrace}
            onChange={setStaleGrace}
            newPeers={staleGraceNewPeers}
            onNewPeersChange={setStaleGraceNewPeers}
            className={"mt-6"}
          />
        </TabsContent>

        <TabsContent value={"danger"} className={"px-8"}>
          <div>
            <Label>
              <div className={"flex gap-2 items-center"}>
                <AlertOctagon size={14} />
                {translate("common.deleteIntegration")}
              </div>
            </Label>
            <HelpText className={"max-w-lg mt-2"}>
              {translate("integrations.edrDeleteIdpWarning")}
            </HelpText>
          </div>
          <Button
            variant={"danger"}
            size={"xs"}
            className={"mt-3"}
            onClick={deleteIntegration}
          >
            {translate("common.deleteIntegration")}
          </Button>
        </TabsContent>
      </Tabs>
      <div className={"h-6"}></div>

      <ModalFooter className={"items-center gap-4"}>
        <div className={"w-full"}>
          <Paragraph className={"text-sm mt-auto"}>
            {translate.rich("integrations.edrLearnMoreAbout", {
              name: translate("integrations.edrIntegrationTitle", {
                name: "Huntress",
              }),
              link: (chunks) => (
                <InlineLink
                  href={HUNTRESS_NETBIRD_DOCUMENTATION_URL}
                  target={"_blank"}
                >
                  {chunks}
                  <ExternalLinkIcon size={12} />
                </InlineLink>
              ),
            })}
          </Paragraph>
        </div>
        <div className={"flex gap-4"}>
          <ModalClose asChild={true}>
            <Button variant={"secondary"} className={"w-full"}>
              {translate("common.cancel")}
            </Button>
          </ModalClose>

          <Button
            variant={"primary"}
            className={"w-full"}
            disabled={!canSave}
            onClick={updateIntegration}
          >
            {translate("common.saveChanges")}
          </Button>
        </div>
      </ModalFooter>
    </ModalContent>
  );
}
