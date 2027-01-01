"use client";

import Breadcrumbs from "@components/Breadcrumbs";
import Button from "@components/Button";
import Card from "@components/Card";
import HelpText from "@components/HelpText";
import { Label } from "@components/Label";
import { Modal, ModalTrigger } from "@components/modal/Modal";
import { notify } from "@components/Notification";
import Paragraph from "@components/Paragraph";
import { PeerGroupSelector } from "@components/PeerGroupSelector";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@components/Tabs";
import FullScreenLoading from "@components/ui/FullScreenLoading";
import LoginExpiredBadge from "@components/ui/LoginExpiredBadge";
import { PageNotFound } from "@components/ui/PageNotFound";
import { RestrictedAccess } from "@components/ui/RestrictedAccess";
import TextWithTooltip from "@components/ui/TextWithTooltip";
import useRedirect from "@hooks/useRedirect";
import { IconDirectionSign } from "@tabler/icons-react";
import useFetchApi from "@utils/api";
import { formatDateTooltip, formatRelativeDate } from "@/i18n/date-time";
import { useDashboardLocale } from "@/i18n/LocaleProvider";
import { isEmpty } from "lodash";
import {
  ArrowRightIcon,
  Barcode,
  CalendarDays,
  Cpu,
  FlagIcon,
  Globe,
  History,
  ListIcon,
  MapPin,
  MonitorSmartphoneIcon,
  NetworkIcon,
  PencilIcon,
  RadioTowerIcon,
} from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "@/i18n/LocaleProvider";
import { EditPeerNameModal } from "@/modules/peers/EditPeerNameModal";
import React, { useMemo, useState } from "react";
import Skeleton from "react-loading-skeleton";
import { useSWRConfig } from "swr";
import {
  TrafficEventsPeerTabContent,
  TrafficEventsPeerTabTrigger,
} from "@/cloud/traffic-events/TrafficEventsPeerTabContent";
import RoundedFlag from "@/assets/countries/RoundedFlag";
import CircleIcon from "@/assets/icons/CircleIcon";
import NetBirdIcon from "@/assets/icons/NetBirdIcon";
import PeerIcon from "@/assets/icons/PeerIcon";
import ReverseProxyIcon from "@/assets/icons/ReverseProxyIcon";
import { useCountries } from "@/contexts/CountryProvider";
import PeerProvider, { usePeer } from "@/contexts/PeerProvider";
import { usePermissions } from "@/contexts/PermissionsProvider";
import RoutesProvider from "@/contexts/RoutesProvider";
import { useHasChanges } from "@/hooks/useHasChanges";
import type { Group } from "@/interfaces/Group";
import { type Peer, peerMacAddresses } from "@/interfaces/Peer";
import type { User } from "@/interfaces/User";
import PageContainer from "@/layouts/PageContainer";
import useGroupHelper from "@/modules/groups/useGroupHelper";
import { AccessiblePeersSection } from "@/modules/peer/AccessiblePeersSection";
import { PeerNetworkRoutesSection } from "@/modules/peer/PeerNetworkRoutesSection";
import { PeerExitNodeSection } from "@/modules/exit-nodes/PeerExitNodeSection";
import { useExitNodePermissions } from "@/modules/exit-nodes/useExitNodePermissions";
import { PeerRemoteJobsSection } from "@/modules/peer/PeerRemoteJobsSection";
import ReverseProxiesProvider, {
  flattenReverseProxies,
  useReverseProxies,
} from "@/contexts/ReverseProxiesProvider";
import { ReverseProxyFlatTargetsTabContent } from "@/modules/reverse-proxy/targets/flat/ReverseProxyFlatTargetsTabContent";
import { PeerEditIPModal } from "@/modules/peer/PeerEditIPModal";
import { PeerSSHToggle } from "@/modules/peer/PeerSSHToggle";
import { isSSHSupportedOnOS } from "@/modules/remote-access/osSupport";
import { RDPButton } from "@/modules/remote-access/rdp/RDPButton";
import { SSHButton } from "@/modules/remote-access/ssh/SSHButton";
import { VNCButton } from "@/modules/remote-access/vnc/VNCButton";
import { PeerExpirationSettings } from "@/modules/peer/PeerExpirationSettings";

export default function PeerPage() {
  const t = useTranslations();
  const queryParameter = useSearchParams();
  const { isRestricted } = usePermissions();
  const peerId = queryParameter.get("id");
  const {
    data: peer,
    isLoading,
    error,
  } = useFetchApi<Peer>("/peers/" + peerId, true);

  useRedirect("/peers", false, !peerId || isRestricted);

  if (isRestricted) {
    return (
      <PageContainer>
        <RestrictedAccess page={t("peer.informationPage")} />
      </PageContainer>
    );
  }

  if (error)
    return (
      <PageNotFound
        title={error?.message}
        description={t("peer.peerNotFoundDescription")}
      />
    );

  return peer && peer.id && !isLoading ? (
    <ReverseProxiesProvider initialPeer={peer}>
      <PeerProvider peer={peer} key={peerId} isPeerDetailPage={true}>
        <PeerOverview key={peer?.id} />
      </PeerProvider>
    </ReverseProxiesProvider>
  ) : (
    <FullScreenLoading />
  );
}

// Linking to the matching list view avoids the legacy /peers redirect.
function peerListPath(user: User | undefined): string {
  const hasRealUser = !!user && !user.is_service_user;
  return hasRealUser ? "/peers/users" : "/peers/servers";
}

function PeerOverview() {
  const t = useTranslations();
  const { peer, user } = usePeer();

  return (
    <PageContainer>
      <RoutesProvider>
        <PeerSettingsProvider>
          <div className={"p-default py-6 pb-0"}>
            <Breadcrumbs>
              <Breadcrumbs.Item
                href={peerListPath(user)}
                label={t("common.peers")}
                icon={<PeerIcon size={13} />}
              />
              <Breadcrumbs.Item label={peer.ip} active />
            </Breadcrumbs>
            <PeerHeader />
          </div>
          <PeerOverviewTabs />
        </PeerSettingsProvider>
      </RoutesProvider>
    </PageContainer>
  );
}

type PeerSettingsContextType = {
  selectedGroups: Group[];
  setSelectedGroups: React.Dispatch<React.SetStateAction<Group[]>>;
  hasChanges: boolean;
  updatePeer: (newName?: string) => Promise<void>;
  name: string;
  setName: (name: string) => void;
  tab: string;
  setTab: (tab: string) => void;
};

const PeerSettingsContext = React.createContext<PeerSettingsContextType | null>(
  null,
);

const usePeerSettings = () => {
  const context = React.useContext(PeerSettingsContext);
  if (!context) {
    throw new Error("usePeerSettings must be used within PeerSettingsProvider");
  }
  return context;
};

type PeerTabGate = (
  permission: ReturnType<typeof usePermissions>["permission"],
) => boolean;

const PEER_TAB_GATES = new Map<string, PeerTabGate>([
  ["overview", () => true],
  ["network-routes", (permission) => !!permission.routes.read],
  ["accessible-peers", () => true],
  ["reverse-proxies", (permission) => !!permission.services?.read],
  ["peer-job", (permission) => !!permission.peers.delete],
  ["traffic-events", (permission) => !!permission.events.read],
]);

const PeerSettingsProvider = ({ children }: { children: React.ReactNode }) => {
  const t = useTranslations();
  const { mutate } = useSWRConfig();
  const { peer, peerGroups, update } = usePeer();
  const { permission } = usePermissions();
  const [name, setName] = useState(peer.name);
  const requestedTab = useSearchParams().get("tab") ?? "";
  const linkedTab = PEER_TAB_GATES.get(requestedTab)?.(permission)
    ? requestedTab
    : "";
  const [tab, setTab] = useState(linkedTab || "overview");
  const [appliedLinkedTab, setAppliedLinkedTab] = useState(linkedTab);
  if (linkedTab !== appliedLinkedTab) {
    setAppliedLinkedTab(linkedTab);
    if (linkedTab) setTab(linkedTab);
  }
  const [selectedGroups, setSelectedGroups, { getAllGroupCalls }] =
    useGroupHelper({
      initial: peerGroups?.filter((g) => g?.name !== "All"),
      peer,
    });

  const { hasChanges, updateRef: updateHasChangedRef } = useHasChanges([
    selectedGroups,
  ]);

  const updatePeer = async (newName?: string) => {
    let batchCall: Promise<any>[] = [];
    const groupCalls = getAllGroupCalls();

    if (permission.peers.update) {
      const updateRequest = update({
        name: newName ?? name,
      });
      batchCall = groupCalls ? [...groupCalls, updateRequest] : [updateRequest];
    } else {
      batchCall = [...groupCalls];
    }

    notify({
      title: name,
      description: t("peer.peerSaved"),
      promise: Promise.all(batchCall).then(() => {
        mutate("/peers/" + peer.id);
        mutate("/groups");
        updateHasChangedRef([selectedGroups]);
      }),
      loadingMessage: t("peer.peerSaving"),
    });
  };

  return (
    <PeerSettingsContext.Provider
      value={{
        selectedGroups,
        setSelectedGroups,
        hasChanges,
        updatePeer,
        name,
        setName,
        tab,
        setTab,
      }}
    >
      {children}
    </PeerSettingsContext.Provider>
  );
};

const PeerHeader = () => {
  const t = useTranslations();
  const router = useRouter();
  const { peer, user } = usePeer();
  const { permission } = usePermissions();
  const { name, setName, hasChanges, updatePeer, tab } = usePeerSettings();
  const [showEditNameModal, setShowEditNameModal] = useState(false);
  const isOverviewTab = tab === "overview";

  return (
    <>
      <div className={"flex justify-between max-w-6xl items-start"}>
        <div>
          <div className={"flex items-center gap-3"}>
            <h1 className={"flex items-center gap-3"}>
              <CircleIcon
                active={peer.connected}
                size={12}
                className={"mb-[3px] shrink-0"}
              />
              <TextWithTooltip text={name} maxChars={30} />

              {permission.peers.update && (
                <Modal
                  open={showEditNameModal}
                  onOpenChange={setShowEditNameModal}
                >
                  <ModalTrigger>
                    <div
                      className={
                        "flex h-8 w-8 items-center justify-center gap-2 text-nb-gray-400 dark:text-neutral-300 hover:text-nb-gray-100 dark:hover:text-neutral-100 transition-all hover:bg-nb-gray-800/60 rounded-md cursor-pointer"
                      }
                    >
                      <PencilIcon size={16} />
                    </div>
                  </ModalTrigger>
                  <EditPeerNameModal
                    onSuccess={(newName) => {
                      updatePeer(newName).then(() => {
                        setName(newName);
                        setShowEditNameModal(false);
                      });
                    }}
                    peer={peer}
                    initialName={name}
                    key={showEditNameModal ? 1 : 0}
                  />
                </Modal>
              )}
            </h1>
            <LoginExpiredBadge loginExpired={peer.login_expired} />
          </div>
          {(user?.id || user?.email) && (
            <div className={"flex items-center gap-8"}>
              <Paragraph className={"flex items-center"}>
                <Link
                  href={`/team/user?id=${user?.id}`}
                  className={
                    "hover:text-nb-gray-200 transition-all flex items-center gap-1"
                  }
                >
                  {user?.email || user?.id}
                  <ArrowRightIcon size={14} />
                </Link>
              </Paragraph>
            </div>
          )}
        </div>
        {isOverviewTab && (
          <div className={"flex gap-4"}>
            <Button
              variant={"default"}
              className={"w-full"}
              onClick={() => router.push(peerListPath(user))}
            >
              {t("common.cancel")}
            </Button>
            <Button
              variant={"primary"}
              className={"w-full"}
              onClick={() => updatePeer()}
              disabled={
                !hasChanges ||
                !permission.peers.update ||
                !permission.groups.update
              }
            >
              {t("common.saveChanges")}
            </Button>
          </div>
        )}
      </div>
    </>
  );
};

const PeerOverviewTabs = () => {
  const t = useTranslations();
  const { peer } = usePeer();
  const { permission } = usePermissions();
  const { reverseProxies, isLoading: isServicesLoading } = useReverseProxies();
  const { tab, setTab } = usePeerSettings();
  const exitNodePermission = useExitNodePermissions();

  const flatTargets = useMemo(
    () => flattenReverseProxies({ reverseProxies, peer }),
    [reverseProxies, peer],
  );

  return (
    <Tabs
      defaultValue={tab}
      onValueChange={setTab}
      value={tab}
      className={"pt-4 pb-0 mb-0"}
    >
      <TabsList justify={"start"} className={"px-8"}>
        <TabsTrigger value={"overview"}>
          <ListIcon size={16} />
          {t("peer.tabOverview")}
        </TabsTrigger>

        {peer?.id && exitNodePermission?.read && (
          <TabsTrigger value={"exit-node"}>
            <IconDirectionSign size={16} />
            {t("common.exitNode")}
          </TabsTrigger>
        )}

        {peer?.id && (
          <TabsTrigger value={"accessible-peers"}>
            <MonitorSmartphoneIcon size={16} />
            {t("peer.tabAccessiblePeers")}
          </TabsTrigger>
        )}

        {peer?.id && permission.services?.read && (
          <TabsTrigger value={"reverse-proxies"}>
            <ReverseProxyIcon
              size={16}
              className="fill-nb-gray-400 group-data-[state=active]/trigger:fill-netbird"
            />
            {t("peer.tabServices", { count: flatTargets.length })}
          </TabsTrigger>
        )}

        {peer?.id && permission.peers.delete && (
          <TabsTrigger value={"peer-job"}>
            <RadioTowerIcon size={16} />
            {t("peer.tabRemoteJobs")}
          </TabsTrigger>
        )}

        {permission.events.read && <TrafficEventsPeerTabTrigger />}

        {permission.routes.read && (
          <TabsTrigger value={"network-routes"}>
            <NetworkIcon size={16} />
            {t("common.networkRoutes")}
          </TabsTrigger>
        )}
      </TabsList>

      <TabsContent value={"overview"} className={"pb-8"}>
        <PeerOverviewTabContent />
      </TabsContent>

      {peer?.id && exitNodePermission?.read && (
        <TabsContent value={"exit-node"} className={"pb-8"}>
          <PeerExitNodeSection peer={peer} />
        </TabsContent>
      )}

      {peer?.id && (
        <TabsContent value={"accessible-peers"} className={"pb-8"}>
          <AccessiblePeersSection peerID={peer.id} />
        </TabsContent>
      )}

      {peer?.id && permission.services?.read && (
        <TabsContent value={"reverse-proxies"} className={"pb-8"}>
          <ReverseProxyFlatTargetsTabContent
            targets={flatTargets}
            isLoading={isServicesLoading}
            hideResourceColumn
            emptyTableTitle={t("peer.noServicesTitle")}
            emptyTableDescription={t("peer.noServicesDescription")}
          />
        </TabsContent>
      )}

      {peer.id && permission.peers.delete && (
        <TabsContent value={"peer-job"} className={"pb-8"}>
          <PeerRemoteJobsSection peerID={peer.id} />
        </TabsContent>
      )}

      {permission.events.read && (
        <TabsContent value={"traffic-events"} className={"pb-8"}>
          <TrafficEventsPeerTabContent />
        </TabsContent>
      )}

      {permission.routes.read && (
        <TabsContent value={"network-routes"} className={"pb-8"}>
          <PeerNetworkRoutesSection peer={peer} />
        </TabsContent>
      )}
    </Tabs>
  );
};

const PeerOverviewTabContent = () => {
  const t = useTranslations();
  const { peer } = usePeer();
  const { permission } = usePermissions();
  const { selectedGroups, setSelectedGroups } = usePeerSettings();
  const isSSHSupported = isSSHSupportedOnOS(peer?.os);
  // Named in the order the buttons appear below, and only the ones that do.
  // RDP and VNC are unconditional: those servers need not be ours, so any
  // system may be running one.
  const remoteAccessMethods = [isSSHSupported && "SSH", "RDP", "VNC"]
    .filter(Boolean)
    .join(", ");

  return (
    <div className={"px-8"}>
      <div
        className={
          "flex-wrap xl:flex-nowrap flex gap-10 w-full items-start pt-2 max-w-6xl"
        }
      >
        <PeerInformationCard peer={peer} />

        <div className={"flex flex-col gap-8 lg:w-1/2 transition-all"}>
          <PeerExpirationSettings />
          {permission.groups.read && (
            <div>
              <Label>{t("peer.assignedGroups")}</Label>
              <HelpText>{t("peer.assignedGroupsHelp")}</HelpText>
              <PeerGroupSelector
                disabled={!permission.groups.update}
                onChange={setSelectedGroups}
                values={selectedGroups}
                hideAllGroup={true}
                peer={peer}
              />
            </div>
          )}

          {isSSHSupported && <PeerSSHToggle />}

          <div>
            <Label>{t("peer.remoteAccess")}</Label>
            <HelpText>
              {t("peer.remoteAccessDescription", {
                methods: remoteAccessMethods,
              })}
            </HelpText>
            <div className="flex gap-3">
              <SSHButton peer={peer} />
              <RDPButton peer={peer} />
              <VNCButton peer={peer} />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

function PeerInformationCard({ peer }: Readonly<{ peer: Peer }>) {
  const t = useTranslations();
  const { locale } = useDashboardLocale();
  const { isLoading, getRegionByPeer } = useCountries();
  const { update } = usePeer();
  const { mutate } = useSWRConfig();
  const [showEditIPModal, setShowEditIPModal] = useState(false);
  const [showEditIPv6Modal, setShowEditIPv6Modal] = useState(false);
  const { permission } = usePermissions();

  const countryText = useMemo(() => {
    return getRegionByPeer(peer);
  }, [getRegionByPeer, peer]);

  const handleSaveIP = (newIP: string) => {
    notify({
      title: peer.name,
      description: t("peer.peerIpUpdated"),
      promise: update({ ip: newIP }).then(() => {
        mutate("/peers/" + peer.id);
        setShowEditIPModal(false);
      }),
      loadingMessage: t("peer.peerIpUpdating"),
    });
  };

  const handleSaveIPv6 = (newIPv6: string) => {
    notify({
      title: peer.name,
      description: t("peer.peerIpv6Updated"),
      promise: update({ ipv6: newIPv6 }).then(() => {
        mutate("/peers/" + peer.id);
        setShowEditIPv6Modal(false);
      }),
      loadingMessage: t("peer.peerIpv6Updating"),
    });
  };

  return (
    <>
      <PeerEditIPModal
        version="v4"
        currentIP={peer.ip}
        open={showEditIPModal}
        onOpenChange={setShowEditIPModal}
        onSave={handleSaveIP}
        key={showEditIPModal ? "v4-open" : "v4-closed"}
      />
      <PeerEditIPModal
        version="v6"
        currentIP={peer.ipv6 || ""}
        open={showEditIPv6Modal}
        onOpenChange={setShowEditIPv6Modal}
        onSave={handleSaveIPv6}
        key={showEditIPv6Modal ? "v6-open" : "v6-closed"}
      />
      <Card className={"w-full xl:w-1/2"}>
        <Card.List>
          <Card.ListItem
            copy
            tooltip={false}
            copyText={t("peer.netbirdIpAddress")}
            label={
              <>
                <MapPin size={16} className={"shrink-0"} />
                {t("peer.netbirdIpAddress")}
              </>
            }
            valueToCopy={peer.ip}
            value={
              <EditableValue
                value={peer.ip}
                canEdit={permission.peers.update}
                onEdit={() => setShowEditIPModal(true)}
              />
            }
          />

          {peer.ipv6 && (
            <Card.ListItem
              copy
              tooltip={false}
              copyText={t("peer.netbirdIpv6Address")}
              label={
                <>
                  <MapPin size={16} className={"shrink-0"} />
                  {t("peer.netbirdIpv6Address")}
                </>
              }
              valueToCopy={peer.ipv6}
              value={
                <EditableValue
                  value={peer.ipv6}
                  canEdit={permission.peers.update}
                  onEdit={() => setShowEditIPv6Modal(true)}
                />
              }
            />
          )}

          <Card.ListItem
            copy
            copyText={t("peer.publicIpAddress")}
            label={
              <>
                <NetworkIcon size={16} className={"shrink-0"} />
                {t("peer.publicIpAddress")}
              </>
            }
            value={peer.connection_ip}
          />

          <Card.ListItem
            copy
            copyText={t("peer.dnsLabel")}
            label={
              <>
                <Globe size={16} className={"shrink-0"} />
                {t("peer.domainName")}
              </>
            }
            className={
              peer?.extra_dns_labels && peer.extra_dns_labels.length > 0
                ? "items-start"
                : ""
            }
            value={peer.dns_label}
            extraText={peer?.extra_dns_labels}
          />

          <Card.ListItem
            copy
            copyText={t("common.hostname")}
            label={
              <>
                <MonitorSmartphoneIcon size={16} className={"shrink-0"} />
                {t("common.hostname")}
              </>
            }
            value={peer.hostname}
          />

          <Card.ListItem
            label={
              <>
                <FlagIcon size={16} className={"shrink-0"} />
                {t("peer.region")}
              </>
            }
            tooltip={false}
            value={
              isEmpty(peer.country_code) ? (
                t("common.unknown")
              ) : (
                <>
                  {isLoading ? (
                    <Skeleton width={140} />
                  ) : (
                    <div className={"flex gap-2 items-center"}>
                      <div
                        className={"border-0 border-nb-gray-800 rounded-full"}
                      >
                        <RoundedFlag country={peer.country_code} size={12} />
                      </div>
                      {countryText}
                    </div>
                  )}
                </>
              )
            }
          />

          <Card.ListItem
            label={
              <>
                <Cpu size={16} className={"shrink-0"} />
                {t("peer.operatingSystemLabel")}
              </>
            }
            value={peer.os}
          />

          {peer.serial_number && peer.serial_number !== "" && (
            <Card.ListItem
              label={
                <>
                  <Barcode size={16} className={"shrink-0"} />
                  {t("common.serialNumber")}
                </>
              }
              value={peer.serial_number}
            />
          )}

          {peerMacAddresses(peer).length > 0 && (
            <Card.ListItem
              copy
              copyText={t("peer.macAddress")}
              label={
                <>
                  <NetworkIcon size={16} className={"shrink-0"} />
                  {t("peer.macAddress")}
                </>
              }
              className={
                peerMacAddresses(peer).length > 1 ? "items-start" : ""
              }
              value={peerMacAddresses(peer)[0]}
              extraText={peerMacAddresses(peer).slice(1)}
            />
          )}

          {peer.created_at && (
            <Card.ListItem
              label={
                <>
                  <CalendarDays size={16} className={"shrink-0"} />
                  {t("peer.registeredOn")}
                </>
              }
              value={t("peer.absoluteWithRelative", {
                absolute: formatDateTooltip(
                  new Date(peer.created_at),
                  locale,
                ),
                relative: formatRelativeDate(
                  new Date(peer.created_at),
                  locale,
                ),
              })}
            />
          )}

          <Card.ListItem
            label={
              <>
                <History size={16} className={"shrink-0"} />
                {t("tables.lastSeen")}
              </>
            }
            value={
              peer.connected
                ? t("peers.justNow")
                : t("peer.absoluteWithRelative", {
                    absolute: formatDateTooltip(
                      new Date(peer.last_seen),
                      locale,
                    ),
                    relative: formatRelativeDate(
                      new Date(peer.last_seen),
                      locale,
                    ),
                  })
            }
          />

          <Card.ListItem
            label={
              <>
                <NetBirdIcon size={16} className={"shrink-0"} />
                {t("peer.agentVersion")}
              </>
            }
            value={peer.version}
          />

          {peer.ui_version && (
            <Card.ListItem
              label={
                <>
                  <NetBirdIcon size={16} className={"shrink-0"} />
                  {t("peer.uiVersion")}
                </>
              }
              value={peer.ui_version?.replace("netbird-desktop-ui/", "")}
            />
          )}
        </Card.List>
      </Card>
    </>
  );
}

function EditableValue({
  value,
  canEdit,
  onEdit,
}: {
  value: string;
  canEdit: boolean;
  onEdit: () => void;
}) {
  return (
    <div className="flex items-center gap-2 justify-between w-full">
      <span>{value}</span>
      {canEdit && (
        <button
          className="flex w-7 h-7 items-center justify-center gap-2 text-nb-gray-400 hover:text-nb-gray-100 dark:hover:text-neutral-100 transition-all hover:bg-nb-gray-800/60 rounded-md cursor-pointer"
          onClick={(e) => {
            e.stopPropagation();
            onEdit();
          }}
        >
          <PencilIcon size={14} />
        </button>
      )}
    </div>
  );
}
