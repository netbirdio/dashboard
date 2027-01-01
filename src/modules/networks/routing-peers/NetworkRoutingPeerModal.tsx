"use client";

import Button from "@components/Button";
import FancyToggleSwitch from "@components/FancyToggleSwitch";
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
import { notify } from "@components/Notification";
import Paragraph from "@components/Paragraph";
import { PeerGroupSelector } from "@components/PeerGroupSelector";
import { PeerSelector } from "@components/PeerSelector";
import {
  isDraftPeerId,
  isPlaceholderPeer,
} from "@/modules/control-center/utils/helpers";
import { SegmentedTabs } from "@components/SegmentedTabs";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@components/Tabs";
import { getOperatingSystem } from "@hooks/useOperatingSystem";
import useFetchApi, { useApiCall } from "@utils/api";
import { cn } from "@utils/helpers";
import { uniqBy } from "lodash";
import {
  ArrowDownWideNarrow,
  DownloadIcon,
  ExternalLinkIcon,
  FolderGit2,
  Loader2,
  MonitorSmartphoneIcon,
  PlusCircle,
  Power,
  Settings2,
  Share2Icon,
} from "lucide-react";
import React, { useEffect, useMemo, useState } from "react";
import { useSWRConfig } from "swr";
import { useDialog } from "@/contexts/DialogProvider";
import { useTranslations } from "@/i18n/LocaleProvider";
import { Group } from "@/interfaces/Group";
import { Network, NetworkRouter } from "@/interfaces/Network";
import { OperatingSystem } from "@/interfaces/OperatingSystem";
import { Peer } from "@/interfaces/Peer";
import { SetupKey } from "@/interfaces/SetupKey";
import useGroupHelper from "@/modules/groups/useGroupHelper";
import { RoutingPeerMasqueradeSwitch } from "@/modules/networks/routing-peers/RoutingPeerMasqueradeSwitch";
import SetupModal from "@/modules/setup-netbird-modal/SetupModal";

type Props = {
  network: Network;
  open?: boolean;
  setOpen?: (open: boolean) => void;
  onCreated?: (r: NetworkRouter) => void;
  onUpdated?: (r: NetworkRouter) => void;
  router?: NetworkRouter;
};

export default function NetworkRoutingPeerModal({
  network,
  open,
  setOpen,
  onCreated,
  onUpdated,
  router,
}: Props) {
  return (
    <Modal open={open} onOpenChange={setOpen}>
      <RoutingPeerModalContent
        network={network}
        router={router}
        onCreated={onCreated}
        onUpdated={onUpdated}
        key={open ? "1" : "0"}
      />
    </Modal>
  );
}

export type RoutingPeerModalResult = {
  peer?: Peer;
  peerGroups: Group[];
  metric: number;
  masquerade: boolean;
  enabled: boolean;
};

type ContentProps = {
  network: Network;
  router?: NetworkRouter;
  onCreated?: (r: NetworkRouter) => void;
  onUpdated?: (r: NetworkRouter) => void;
  // false → no API calls; the data comes back via onSaved (draft mode).
  useSave?: boolean;
  onSaved?: (r: RoutingPeerModalResult) => void;
  additionalPeers?: Peer[];
  // Peers taken by routers the API does not list yet (draft mode).
  assignedPeers?: string[];
};

export function RoutingPeerModalContent({
  network,
  router,
  onCreated,
  onUpdated,
  useSave = true,
  onSaved,
  additionalPeers,
  assignedPeers,
}: ContentProps) {
  const translate = useTranslations();
  const isRoutingPeer = router ? router.peer != "" : true;

  const [tab, setTab] = useState("router");
  const [type, setType] = useState(isRoutingPeer ? "peer" : "group");

  const create = useApiCall<NetworkRouter>(
    `/networks/${network.id}/routers`,
  ).post;
  const update = useApiCall<NetworkRouter>(
    `/networks/${network.id}/routers/${router?.id}`,
  ).put;

  const presetIsDraft = isDraftPeerId(router?.peer);
  const { data: peer, isLoading: peerLoading } = useFetchApi<Peer>(
    "/peers/" + router?.peer,
    true,
    false,
    router ? router.peer != "" && !presetIsDraft : false,
  );

  const { data: networkRouters } = useFetchApi<NetworkRouter[]>(
    `/networks/${network.id}/routers`,
    true,
    false,
    !!network.id,
  );

  // The router being edited keeps its own peer selectable.
  const assignedPeerIds = useMemo(
    () => [
      ...(networkRouters ?? [])
        .filter((r) => r.id !== router?.id && !!r.peer)
        .map((r) => r.peer as string),
      ...(assignedPeers ?? []),
    ],
    [networkRouters, router?.id, assignedPeers],
  );

  const [selectedPeer, setSelectedPeer] = useState<Peer | undefined | null>(
    null,
  );
  const presetPeer = presetIsDraft
    ? additionalPeers?.find((p) => p.id === router?.peer)
    : peer;
  const routingPeer = selectedPeer === null ? presetPeer : selectedPeer;

  const [
    routingPeerGroups,
    setRoutingPeerGroups,
    { getGroupsToUpdate: getAllRoutingGroupsToUpdate },
  ] = useGroupHelper({
    initial: router?.peer_groups || [],
  });

  const [masquerade, setMasquerade] = useState<boolean>(
    router ? router.masquerade : true,
  );
  const [enabled, setEnabled] = useState<boolean>(
    router ? router.enabled : true,
  );

  const [metric, setMetric] = useState(
    router?.metric ? router.metric.toString() : "9999",
  );

  const isNonLinuxRoutingPeer = useMemo(() => {
    if (!routingPeer) return false;
    // A placeholder's OS is unknown; non-Linux would lock masquerade on.
    if (isPlaceholderPeer(routingPeer)) return false;
    return getOperatingSystem(routingPeer.os) != OperatingSystem.LINUX;
  }, [routingPeer]);

  useEffect(() => {
    if (isNonLinuxRoutingPeer) setMasquerade(true);
  }, [isNonLinuxRoutingPeer]);

  const addRouter = async () => {
    const g1 = getAllRoutingGroupsToUpdate();
    const createOrUpdateGroups = uniqBy([...g1], "name").map((g) => g.promise);
    const createdGroups = await Promise.all(
      createOrUpdateGroups.map((call) => call()),
    );

    const isRoutingPeer = type === "peer";

    notify({
      title: translate("networks.networkRoutingPeer"),
      description: translate("networks.routingPeerAdded"),
      loadingMessage: translate("networks.addingRoutingPeer"),
      promise: create({
        peer: isRoutingPeer ? routingPeer?.id : undefined,
        peer_groups: !isRoutingPeer
          ? createdGroups.map((g) => g.id)
          : undefined,
        metric: parseInt(metric),
        enabled,
        masquerade: isRoutingPeer && isNonLinuxRoutingPeer ? true : masquerade,
      }).then((r) => {
        onCreated?.(r);
      }),
    });
  };

  const updateRouter = async () => {
    const g1 = getAllRoutingGroupsToUpdate();
    const createOrUpdateGroups = uniqBy([...g1], "name").map((g) => g.promise);
    const createdGroups = await Promise.all(
      createOrUpdateGroups.map((call) => call()),
    );

    const isRoutingPeer = type === "peer";

    notify({
      title: translate("networks.networkRoutingPeer"),
      description: translate("networks.routingPeerUpdated"),
      loadingMessage: translate("networks.updatingRoutingPeer"),
      promise: update({
        peer: isRoutingPeer ? routingPeer?.id : undefined,
        peer_groups: !isRoutingPeer
          ? createdGroups.map((g) => g.id)
          : undefined,
        metric: parseInt(metric),
        enabled,
        masquerade: isRoutingPeer && isNonLinuxRoutingPeer ? true : masquerade,
      }).then((r) => {
        onUpdated?.(r);
      }),
    });
  };

  const canContinue = routingPeer !== undefined || routingPeerGroups.length > 0;

  // Group creation and the API call happen later, on deploy.
  const saveDraft = () => {
    onSaved?.({
      peer: type === "peer" ? routingPeer : undefined,
      peerGroups: type === "peer" ? [] : routingPeerGroups,
      metric: parseInt(metric),
      masquerade: type === "peer" && isNonLinuxRoutingPeer ? true : masquerade,
      enabled,
    });
  };

  return (
    <ModalContent
      flow={useSave ? "network_router" : undefined}
      maxWidthClass={"max-w-xl"}
    >
      <ModalHeader
        icon={<Share2Icon size={16} />}
        title={
          router
            ? translate("networks.updateRoutingPeer")
            : translate("networks.addRoutingPeer")
        }
        description={translate("networks.routeTrafficTo", {
          name: network.name,
        })}
        color={"netbird"}
      />

      <Tabs defaultValue={tab} onValueChange={(v) => setTab(v)} value={tab}>
        <TabsList justify={"between"} className={"px-8 justify-between w-full"}>
          <TabsTrigger value={"router"}>
            <Share2Icon
              size={16}
              className={
                "text-nb-gray-500 group-data-[state=active]/trigger:text-netbird transition-all"
              }
            />
            {translate("common.routingPeers")}
          </TabsTrigger>

          <TabsTrigger value={"settings"} className={"ml-auto"}>
            <Settings2
              size={16}
              className={
                "text-nb-gray-500 group-data-[state=active]/trigger:text-netbird transition-all"
              }
            />
            {translate("networks.advancedSettings")}
          </TabsTrigger>
        </TabsList>
        <TabsContent value={"router"} className={"pb-6"}>
          <div className={"flex flex-col gap-4 px-8"}>
            <div className={"relative "}>
              <SegmentedTabs
                value={type}
                onChange={(state) => {
                  setType(state);
                  setSelectedPeer(undefined);
                  setRoutingPeerGroups([]);
                }}
              >
                <SegmentedTabs.List>
                  <SegmentedTabs.Trigger
                    value={"peer"}
                    data-testid="routing-peer-tab-peer"
                  >
                    <MonitorSmartphoneIcon size={16} />
                    {translate("common.routingPeers")}
                  </SegmentedTabs.Trigger>

                  <SegmentedTabs.Trigger
                    value={"group"}
                    data-testid="routing-peer-tab-group"
                  >
                    <FolderGit2 size={16} />
                    {translate("networks.peerGroup")}
                  </SegmentedTabs.Trigger>
                </SegmentedTabs.List>
                <SegmentedTabs.Content value={"peer"}>
                  <div>
                    <HelpText>
                      {translate("networks.assignRoutingPeersHelp")}
                    </HelpText>
                    <PeerSelector
                      onChange={setSelectedPeer}
                      value={routingPeer}
                      additionalPeers={additionalPeers}
                      disabled={peerLoading}
                      disabledPeers={assignedPeerIds}
                      disabledPeerReason={translate(
                        "networks.peerAlreadyRouting",
                      )}
                    />
                  </div>
                </SegmentedTabs.Content>
                <SegmentedTabs.Content value={"group"}>
                  <div>
                    <HelpText>
                      {translate("networks.assignRoutingPeerGroupHelp")}
                    </HelpText>
                    <PeerGroupSelector
                      max={1}
                      onChange={setRoutingPeerGroups}
                      values={routingPeerGroups}
                    />
                  </div>
                </SegmentedTabs.Content>
              </SegmentedTabs>
            </div>

            <div className={cn("flex justify-between items-center mt-3")}>
              <div>
                <Label>{translate("networks.noRoutingPeer")}</Label>
                <HelpText className={""}>
                  {translate("networks.installRoutingPeerHelp")}
                </HelpText>
              </div>
              <InstallNetBirdWithSetupKeyButton
                name={`Routing Peer (${network.name})`}
              />
            </div>
          </div>
        </TabsContent>

        <TabsContent value={"settings"} className={"pb-4"}>
          <div className={"px-8 flex flex-col gap-6"}>
            <FancyToggleSwitch
              value={enabled}
              onChange={setEnabled}
              label={
                <>
                  <Power size={15} />
                  {translate("networks.enableRoutingPeer")}
                </>
              }
              helpText={translate("networks.enableRoutingPeerHelp")}
            />

            <RoutingPeerMasqueradeSwitch
              value={masquerade}
              onChange={setMasquerade}
              disabled={isNonLinuxRoutingPeer}
              routingPeerGroupId={routingPeerGroups?.[0]?.id}
              data-testid="toggle-masquerade"
            />

            <div className={cn("flex justify-between")}>
              <div>
                <Label>{translate("networks.metric")}</Label>
                <HelpText className={"max-w-[200px]"}>
                  {translate("routes.lowerMetricHelp")}
                </HelpText>
              </div>

              <Input
                min={1}
                max={9999}
                maxWidthClass={"max-w-[200px]"}
                value={metric}
                data-testid={"metric"}
                errorTooltip={true}
                type={"number"}
                onChange={(e) => setMetric(e.target.value)}
                customPrefix={
                  <ArrowDownWideNarrow
                    size={16}
                    className={"text-nb-gray-300"}
                  />
                }
              />
            </div>
          </div>
        </TabsContent>
      </Tabs>

      <ModalFooter className={"items-center"}>
        <div className={"w-full"}>
          <Paragraph className={"text-sm mt-auto"}>
            {translate("common.learnMoreAbout")}
            <InlineLink
              href={"https://docs.netbird.io/how-to/networks#routing-peers"}
              target={"_blank"}
            >
              {translate("common.routingPeers")}
              <ExternalLinkIcon size={12} />
            </InlineLink>
          </Paragraph>
        </div>
        <div className={"flex gap-3 w-full justify-end"}>
          {tab == "router" && (
            <>
              <ModalClose asChild={true}>
                <Button variant={"secondary"}>
                  {translate("common.cancel")}
                </Button>
              </ModalClose>
              <Button
                variant={"primary"}
                onClick={() => setTab("settings")}
                disabled={!canContinue}
                data-testid="routing-peer-continue"
              >
                {translate("common.continue")}
              </Button>
            </>
          )}
          {tab == "settings" && (
            <>
              <Button variant={"secondary"} onClick={() => setTab("router")}>
                {translate("common.back")}
              </Button>

              <Button
                variant={"primary"}
                disabled={
                  routingPeer == undefined && routingPeerGroups.length <= 0
                }
                onClick={
                  !useSave ? saveDraft : router ? updateRouter : addRouter
                }
                data-testid="submit-routing-peer"
              >
                {router ? (
                  <>{translate("common.saveChanges")}</>
                ) : (
                  <>
                    <PlusCircle size={16} />
                    {translate("networks.addRoutingPeer")}
                  </>
                )}
              </Button>
            </>
          )}
        </div>
      </ModalFooter>
    </ModalContent>
  );
}

type InstallNetBirdWithSetupKeyButtonProps = {
  name?: string;
};

const InstallNetBirdWithSetupKeyButton = ({
  name,
}: InstallNetBirdWithSetupKeyButtonProps) => {
  const t = useTranslations();
  const setupKeyRequest = useApiCall<SetupKey>("/setup-keys", true);
  const { mutate } = useSWRConfig();
  const { confirm } = useDialog();

  const [installModal, setInstallModal] = useState(false);
  const [setupKey, setSetupKey] = useState<SetupKey>();
  const [isLoading, setIsLoading] = useState(false);

  const createSetupKey = async () => {
    const choice = await confirm({
      title: t("networks.createSetupKeyTitle"),
      description: t("networks.createSetupKeyDescription"),
      confirmText: t("common.continue"),
      cancelText: t("common.cancel"),
      type: "default",
    });
    if (!choice) return;

    const loadingTimeout = setTimeout(() => setIsLoading(true), 1000);

    await setupKeyRequest
      .post({
        name,
        type: "one-off",
        expires_in: 24 * 60 * 60, // 1 day expiration in seconds
        revoked: false,
        auto_groups: [],
        usage_limit: 1,
        ephemeral: false,
        allow_extra_dns_labels: false,
      })
      .then((setupKey) => {
        setInstallModal(true);
        setSetupKey(setupKey);
        mutate("/setup-keys");
      })
      .finally(() => {
        setIsLoading(false);
        clearTimeout(loadingTimeout);
      });
  };

  return (
    <>
      <Button
        variant={"secondary"}
        size={"xs"}
        className={"ml-8"}
        onClick={createSetupKey}
        disabled={isLoading}
      >
        {isLoading ? (
          <Loader2 size={14} className={"animate-spin delay-1000"} />
        ) : (
          <DownloadIcon size={14} />
        )}
        {t("networks.installNetBird")}
      </Button>
      {setupKey && (
        <Modal
          open={installModal}
          onOpenChange={setInstallModal}
          key={setupKey.key}
        >
          <SetupModal
            showClose={true}
            setupKey={setupKey.key}
            showOnlyRoutingPeerOS={true}
          />
        </Modal>
      )}
    </>
  );
};
