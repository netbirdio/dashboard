import Button from "@components/Button";
import ButtonGroup from "@components/ButtonGroup";
import { Checkbox } from "@components/Checkbox";
import FullTooltip from "@components/FullTooltip";
import { NoPeersGettingStarted } from "@components/NoPeersGettingStarted";
import { DataTable } from "@components/table/DataTable";
import DataTableHeader from "@components/table/DataTableHeader";
import DataTableRefreshButton from "@components/table/DataTableRefreshButton";
import DataTableResetFilterButton from "@components/table/DataTableResetFilterButton";
import {
  CheckboxListPicker,
  CheckboxOption,
  formatCheckboxChip,
} from "@components/table/filters/CheckboxListPicker";
import {
  formatGroupsChip,
  GroupsPicker,
} from "@components/table/filters/GroupsPicker";
import {
  formatStatusChip,
  StatusPicker,
} from "@components/table/filters/StatusPicker";
import {
  formatUsersChip,
  UserOption,
  UsersPicker,
} from "@components/table/filters/UsersPicker";
import {
  TableFilterChips,
  TableFilterDef,
  TableFiltersButton,
} from "@components/table/TableFilters";
import AddPeerDropdown from "@components/ui/AddPeerDropdown";
import { NotificationCountBadge } from "@components/ui/NotificationCountBadge";
import {
  ColumnDef,
  RowSelectionState,
  SortingState,
} from "@tanstack/react-table";
import { trim, uniqBy } from "lodash";
import { AlertTriangle, MonitorDotIcon, ShieldCheck } from "lucide-react";
import { useBypassedPeers } from "@/cloud/edr/useBypass";
import { useTranslations } from "@/i18n/LocaleProvider";
import { useIntegrations } from "@/modules/integrations/edr/useIntegrations";
import { usePathname } from "next/navigation";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useSWRConfig } from "swr";
import PeerProvider from "@/contexts/PeerProvider";
import { usePermissions } from "@/contexts/PermissionsProvider";
import { useLoggedInUser } from "@/contexts/UsersProvider";
import { useLocalStorage } from "@/hooks/useLocalStorage";
import { getOperatingSystem } from "@/hooks/useOperatingSystem";
import { Group } from "@/interfaces/Group";
import { OperatingSystem } from "@/interfaces/OperatingSystem";
import { Peer, peerMacAddresses } from "@/interfaces/Peer";
import PeerActionCell from "@/modules/peers/PeerActionCell";
import PeerAddressCell from "@/modules/peers/PeerAddressCell";
import PeerGroupCell from "@/modules/peers/PeerGroupCell";
import PeerLastSeenCell from "@/modules/peers/PeerLastSeenCell";
import { PeerMultiSelect } from "@/modules/peers/PeerMultiSelect";
import PeerNameCell from "@/modules/peers/PeerNameCell";
import { PeerOSCell } from "@/modules/peers/PeerOSCell";
import PeerStatusCell from "@/modules/peers/PeerStatusCell";
import PeerVersionCell from "@/modules/peers/PeerVersionCell";
import { removeAllSpaces } from "@utils/helpers";

// Stable key per OS family for the filter column. Mirrors the icon
// selection in PeerOSCell so the chip label and the displayed OS icon
// always agree.
function peerOsKey(os: string | undefined): string {
  const kind = getOperatingSystem(os || "");
  switch (kind) {
    case OperatingSystem.WINDOWS:
      return "windows";
    case OperatingSystem.APPLE:
      return "mac";
    case OperatingSystem.ANDROID:
      return "android";
    case OperatingSystem.IOS:
      return "ios";
    default:
      return "linux";
  }
}

const PeersTableColumns: ColumnDef<Peer>[] = [
  {
    id: "select",
    meta: { fit: true },
    header: ({ table }) => (
      <div className={"min-w-[20px] max-w-[20px]"}>
        <Checkbox
          checked={table.getIsAllPageRowsSelected()}
          onCheckedChange={(value) => table.toggleAllRowsSelected(!!value)}
          ariaLabelId="tables.selectAll"
        />
      </div>
    ),
    cell: ({ row }) => (
      <div className={"min-w-[20px] max-w-[20px]"}>
        <Checkbox
          checked={row.getIsSelected()}
          variant={"tableCell"}
          onCheckedChange={(value) => row.toggleSelected(!!value)}
          ariaLabelId="tables.selectRow"
        />
      </div>
    ),
    enableSorting: false,
    enableHiding: false,
  },
  {
    id: "name",
    accessorFn: (peer) => `${peer?.name}${peer?.dns_label}`,
    header: ({ column }) => {
      return <DataTableHeader column={column} labelId="common.name" />;
    },
    sortingFn: "text",
    meta: { minWidth: 280, className: "group/name-cell" },
    cell: ({ row }) => <PeerNameCell peer={row.original} fluid={true} />,
  },
  {
    id: "approval_required",
    accessorKey: "approval_required",
    sortingFn: "basic",
    accessorFn: (peer) => peer.approval_required,
  },
  {
    id: "force_approved",
    accessorKey: "force_approved",
    accessorFn: (peer) => peer.force_approved,
  },
  {
    id: "connected",
    accessorKey: "connected",
    accessorFn: (peer) => peer.connected,
  },
  {
    accessorKey: "ip",
    sortingFn: "text",
  },
  {
    id: "user_name",
    accessorFn: (peer) => (peer.user ? peer.user?.name : "Unknown"),
  },
  {
    id: "user_email",
    accessorFn: (peer) => (peer.user ? peer.user?.email : "Unknown"),
    filterFn: "equalsString",
  },
  {
    id: "dns_label",
    accessorKey: "dns_label",
    header: ({ column }) => {
      return <DataTableHeader column={column} labelId="common.address" />;
    },
    // The cell content brings its own hover padding,
    // so the cell padding on the left is trimmed to give the columns more room.
    meta: { minWidth: 300, className: "pl-1" },
    cell: ({ row }) => <PeerAddressCell peer={row.original} fluid={true} />,
  },
  {
    accessorKey: "group_name_strings",
    accessorFn: (peer) => peer.groups?.map((g) => g?.name || "").join(", "),
    sortingFn: "text",
  },
  {
    accessorKey: "group_names",
    accessorFn: (peer) => peer.groups?.map((g) => g?.name || ""),
    sortingFn: "text",
    filterFn: "arrIncludesSome",
  },
  {
    accessorFn: (peer) => peer.groups?.length,
    id: "groups",
    header: ({ column }) => {
      return <DataTableHeader column={column} labelId="common.groups" />;
    },
    cell: ({ row }) => (
      <PeerProvider peer={row.original}>
        <PeerGroupCell />
      </PeerProvider>
    ),
  },
  {
    accessorKey: "last_seen",
    header: ({ column, table }) => {
      return (
        <DataTableHeader
          column={column}
          onSort={() => {
            const desc = column.getIsSorted() === "desc";
            table.setSorting([{ id: "last_seen", desc: !desc }]);
          }}
          labelId="tables.lastSeen"
        />
      );
    },
    sortingFn: "datetime",
    cell: ({ row }) => <PeerLastSeenCell peer={row.original} />,
  },
  {
    id: "os",
    accessorFn: (peer) => removeAllSpaces(peer?.os),
    header: ({ column }) => {
      return (
        <DataTableHeader column={column} labelId="tables.operatingSystem" />
      );
    },
    cell: ({ row }) => (
      <PeerOSCell os={row.original.os} serial={row.original.serial_number} />
    ),
  },
  {
    id: "os_kind",
    accessorFn: (peer) => peerOsKey(peer.os),
    filterFn: "arrIncludesSome",
  },
  {
    id: "serial",
    header: ({ column }) => {
      return <DataTableHeader column={column} labelId="tables.serialNumber" />;
    },
    accessorFn: (peer) => peer.serial_number,
    sortingFn: "text",
  },
  {
    accessorKey: "version",
    meta: { minWidth: 150 },
    header: ({ column }) => {
      return <DataTableHeader column={column} labelId="common.version" />;
    },
    cell: ({ row }) => (
      <PeerVersionCell
        version={row.original.version}
        os={row.original.os}
        serial={row.original.serial_number}
        ephemeral={row.original.ephemeral}
      />
    ),
  },
  {
    id: "status",
    meta: { fit: true },
    accessorFn: (peer) => {
      let statusCount = 0;
      if (peer.login_expired) statusCount++;
      if (peer.approval_required) statusCount++;
      return statusCount;
    },
    header: () => {
      return "";
    },
    sortingFn: "text",
    cell: ({ row }) => (
      <PeerProvider peer={row.original}>
        <PeerStatusCell peer={row.original} />
      </PeerProvider>
    ),
  },
  {
    id: "actions",
    meta: { fit: true },
    accessorKey: "id",
    header: "",
    cell: ({ row }) => (
      <PeerProvider peer={row.original}>
        <PeerActionCell />
      </PeerProvider>
    ),
  },
  {
    id: "ipv6",
    accessorFn: (row) => row.ipv6,
  },
  {
    id: "mac",
    accessorFn: (peer) => peerMacAddresses(peer).join(", "),
  },
];

export type PeersTableKind = "users" | "servers";

type Props = {
  peers?: Peer[];
  isLoading: boolean;
  headingTarget?: HTMLHeadingElement | null;
  // The active subset, URL-backed by the page so it survives remounts (e.g.
  // SWR revalidate-on-focus). undefined = show all; the in-toolbar switch
  // flips it via onKindChange.
  kind?: PeersTableKind;
  onKindChange?: (kind: PeersTableKind | undefined) => void;
};

// Peers split into two kinds:
//   users   – owner is a real (non-service) user, typically added via SSO
//   servers – no owner, or owner is a service user, typically enrolled via setup key
const matchesKind = (peer: Peer, kind?: PeersTableKind) => {
  if (!kind) return true;
  const hasRealUser = !!peer.user && !peer.user.is_service_user;
  return kind === "users" ? hasRealUser : !hasRealUser;
};

export default function PeersTable({
  peers,
  isLoading,
  headingTarget,
  kind,
  onKindChange,
}: Readonly<Props>) {
  const translate = useTranslations();
  const { mutate } = useSWRConfig();
  const { permission } = usePermissions();
  const path = usePathname();

  // Default sorting state of the table
  const [sorting, setSorting] = useLocalStorage<SortingState>(
    "netbird-table-sort" + path,
    [
      {
        id: "last_seen",
        desc: true,
      },
      {
        id: "name",
        desc: false,
      },
    ],
  );

  const kindFilteredPeers = useMemo(
    () => peers?.filter((p) => matchesKind(p, kind)),
    [peers, kind],
  );

  const pendingApprovalCount =
    kindFilteredPeers?.filter((p) => p.approval_required).length || 0;

  const { bypassedPeerIds } = useBypassedPeers();
  const bypassedCount = bypassedPeerIds.size;

  const { isAnyIntegrationEnabled } = useIntegrations();

  const tableGroups =
    (uniqBy(
      kindFilteredPeers?.map((p) => p.groups?.map((g) => g)).flatMap((g) => g),
      "name",
    ) as Group[]) || ([] as Group[]);

  // Users derived from the current kind-filtered set, so the Users
  // filter offers only owners that actually appear in the table.
  const tableUsers = useMemo<UserOption[]>(() => {
    if (!kindFilteredPeers) return [];
    const map = new Map<string, UserOption>();
    kindFilteredPeers.forEach((p) => {
      if (!p.user || !p.user.email) return;
      map.set(p.user.id, {
        id: p.user.id,
        name: p.user.name || p.user.email,
        email: p.user.email,
      });
    });
    return Array.from(map.values());
  }, [kindFilteredPeers]);

  const { isUser } = useLoggedInUser();

  const [selectedRows, setSelectedRows] = useState<RowSelectionState>({});

  const resetSelectedRows = () => {
    if (Object.keys(selectedRows).length > 0) {
      setSelectedRows({});
    }
  };

  // Clear any selection carried over from the previous subset so hidden peers
  // aren't acted on by bulk actions when the kind changes.
  useEffect(() => {
    setSelectedRows({});
  }, [kind]);

  const [showBrowserPeers, setShowBrowserPeers] = useState(false);

  const withBrowserPeers = useCallback(
    (condition: boolean) => {
      const isWebClient = (peer: Peer) => {
        return trim(peer?.os) == "js" || peer.kernel_version === "wasm";
      };

      return (
        kindFilteredPeers?.filter((peer) =>
          condition ? isWebClient(peer) : !isWebClient(peer),
        ) ?? []
      );
    },
    [kindFilteredPeers],
  );

  const browserPeers = useMemo(() => {
    return withBrowserPeers(true);
  }, [withBrowserPeers]);

  const regularPeers = useMemo(() => {
    return withBrowserPeers(false);
  }, [withBrowserPeers]);

  useEffect(() => {
    if (showBrowserPeers && browserPeers?.length === 0) {
      setShowBrowserPeers(false);
    }
  }, [showBrowserPeers, browserPeers]);

  // Operating system options. Same set as the OS icons rendered in
  // PeerOSCell — we don't expose FreeBSD / Docker as separate filter
  // entries since they fold into Linux for the chosen icon.
  const osOptions = useMemo<CheckboxOption<string>[]>(
    () => [
      { value: "linux", label: "Linux" },
      { value: "windows", label: "Windows" },
      { value: "mac", label: "macOS" },
      { value: "android", label: "Android" },
      { value: "ios", label: "iOS" },
    ],
    [],
  );

  // Filter definitions powering the consolidated `Filters` button +
  // chip row. The Users filter is only meaningful for the User Devices
  // view; servers (no real owner) skip it.
  const filterDefs = useMemo<TableFilterDef[]>(() => {
    const defs: TableFilterDef[] = [
      {
        id: "connected",
        label: translate("common.status"),
        renderPicker: (p) => (
          <StatusPicker
            value={p.value as boolean | undefined}
            onChange={p.onChange}
            close={p.close}
          />
        ),
        formatChip: (v) =>
          formatStatusChip(v as boolean | undefined, translate),
      },
      {
        id: "os_kind",
        label: translate("tables.operatingSystem"),
        renderPicker: (p) => (
          <CheckboxListPicker
            value={p.value as string[] | undefined}
            onChange={p.onChange}
            close={p.close}
            options={osOptions}
          />
        ),
        formatChip: (v) =>
          formatCheckboxChip(v as string[] | undefined, osOptions, (count) =>
            translate("tables.platformCount", { count }),
          ),
      },
    ];
    if (!isUser) {
      defs.push({
        id: "group_names",
        label: translate("common.groups"),
        renderPicker: (p) => (
          <GroupsPicker
            value={p.value as string[] | undefined}
            onChange={p.onChange}
            close={p.close}
            groups={tableGroups}
          />
        ),
        formatChip: (v) =>
          formatGroupsChip(v as string[] | undefined, translate),
      });
    }
    if (kind === "users" && !isUser && tableUsers.length > 0) {
      defs.push({
        id: "user_email",
        label: translate("common.users"),
        renderPicker: (p) => (
          <UsersPicker
            value={p.value as string | undefined}
            onChange={p.onChange}
            close={p.close}
            options={tableUsers}
          />
        ),
        formatChip: (v) => formatUsersChip(v as string | undefined, tableUsers),
      });
    }
    return defs;
  }, [isUser, kind, osOptions, tableGroups, tableUsers, translate]);

  return (
    <>
      <PeerMultiSelect
        selectedPeers={selectedRows}
        onCanceled={() => setSelectedRows({})}
      />
      <DataTable
        id="peers"
        showColumnSettings
        headingTarget={headingTarget}
        rowSelection={selectedRows}
        setRowSelection={setSelectedRows}
        useRowId={true}
        text={translate("common.peers")}
        sorting={sorting}
        setSorting={setSorting}
        initialPageSize={25}
        showResetFilterButton={false}
        columns={PeersTableColumns}
        data={showBrowserPeers ? browserPeers : regularPeers}
        searchPlaceholder={translate("peers.searchWithMac")}
        columnVisibility={{
          select: permission.groups.read,
          connected: false,
          approval_required: false,
          force_approved: false,
          group_name_strings: false,
          group_names: false,
          ip: false,
          serial: false,
          user_name: false,
          user_email: false,
          actions: permission.peers.update,
          groups: permission.groups.read,
          os: false,
          os_kind: false,
          ipv6: false,
          mac: false,
        }}
        isLoading={isLoading}
        // Treat a selected kind as an active filter: when peers exist but the
        // chosen kind has none, render the table's normal "Could not find any
        // results" empty state (with column headers) instead of the
        // "Get Started" card. With no peers at all (kind unselected), the card
        // still shows.
        hasServerSideFilters={kind !== undefined && (peers?.length ?? 0) > 0}
        getStartedCard={<NoPeersGettingStarted showBackground={true} />}
        rightSide={() => (
          <>{peers && peers.length > 0 && <AddPeerDropdown />}</>
        )}
        aboveTable={(table) => (
          <TableFilterChips table={table} filters={filterDefs} />
        )}
      >
        {(table) => (
          <>
            <TableFiltersButton
              table={table}
              filters={filterDefs}
              disabled={peers?.length == 0}
            />

            <ButtonGroup disabled={isLoading}>
              <ButtonGroup.Button
                variant={kind === "users" ? "tertiary" : "secondary"}
                onClick={() => {
                  // Reset to the first page: the new subset may have fewer
                  // pages than the current index, which would show an empty
                  // table (page index doesn't auto-reset on data change).
                  table.setPageIndex(0);
                  onKindChange?.(kind === "users" ? undefined : "users");
                }}
              >
                {translate("peers.userDevices")}
              </ButtonGroup.Button>
              <ButtonGroup.Button
                // Drop the left border so it doesn't stack with the first
                // button's right border into a doubled divider.
                className={"!border-l-0"}
                variant={kind === "servers" ? "tertiary" : "secondary"}
                onClick={() => {
                  table.setPageIndex(0);
                  onKindChange?.(kind === "servers" ? undefined : "servers");
                }}
              >
                {translate("peers.servers")}
              </ButtonGroup.Button>
            </ButtonGroup>

            {pendingApprovalCount > 0 && (
              <FullTooltip
                content={
                  <div className={"text-xs max-w-xs"}>
                    {isAnyIntegrationEnabled
                      ? translate("peers.nonCompliantDescription")
                      : translate("peers.pendingApprovalsDescription")}
                  </div>
                }
              >
                <Button
                  disabled={peers?.length == 0}
                  onClick={() => {
                    table.setPageIndex(0);
                    let current =
                      table.getColumn("approval_required")?.getFilterValue() ===
                      undefined
                        ? true
                        : undefined;
                    let connectedFilter = table
                      .getColumn("connected")
                      ?.getFilterValue();
                    let groupFilters = table
                      .getColumn("group_names")
                      ?.getFilterValue();

                    table.setColumnFilters([
                      {
                        id: "connected",
                        value: connectedFilter,
                      },
                      {
                        id: "approval_required",
                        value: current,
                      },
                      {
                        id: "force_approved",
                        value: undefined,
                      },
                      {
                        id: "group_names",
                        value: groupFilters ?? [],
                      },
                    ]);

                    resetSelectedRows();
                  }}
                  variant={
                    table.getColumn("approval_required")?.getFilterValue() ===
                    true
                      ? "tertiary"
                      : "secondary"
                  }
                >
                  {isAnyIntegrationEnabled ? (
                    <>
                      <AlertTriangle size={16} />
                      {translate("peers.nonCompliant")}
                    </>
                  ) : (
                    translate("peers.pendingApprovals")
                  )}
                  <NotificationCountBadge count={pendingApprovalCount} />
                </Button>
              </FullTooltip>
            )}

            {bypassedCount > 0 && (
              <FullTooltip
                content={
                  <div className={"text-xs max-w-xs"}>
                    {translate("peers.bypassedDescription")}
                  </div>
                }
              >
                <Button
                  disabled={peers?.length == 0}
                  onClick={() => {
                    table.setPageIndex(0);
                    let current =
                      table.getColumn("force_approved")?.getFilterValue() ===
                      undefined
                        ? true
                        : undefined;
                    let connectedFilter = table
                      .getColumn("connected")
                      ?.getFilterValue();
                    let groupFilters = table
                      .getColumn("group_names")
                      ?.getFilterValue();

                    table.setColumnFilters([
                      {
                        id: "connected",
                        value: connectedFilter,
                      },
                      {
                        id: "approval_required",
                        value: undefined,
                      },
                      {
                        id: "force_approved",
                        value: current,
                      },
                      {
                        id: "group_names",
                        value: groupFilters ?? [],
                      },
                    ]);

                    resetSelectedRows();
                  }}
                  variant={
                    table.getColumn("force_approved")?.getFilterValue() === true
                      ? "tertiary"
                      : "secondary"
                  }
                >
                  <ShieldCheck size={16} />
                  {translate("peers.bypassed")}
                  <NotificationCountBadge count={bypassedCount} />
                </Button>
              </FullTooltip>
            )}

            {browserPeers?.length > 0 && (
              <FullTooltip
                content={
                  <div className={"max-w-sm text-xs"}>
                    {translate("peers.browserPeerTooltip")}
                  </div>
                }
              >
                <Button
                  className={"h-[42px]"}
                  variant={showBrowserPeers ? "tertiary" : "secondary"}
                  onClick={() => {
                    setShowBrowserPeers(!showBrowserPeers);
                  }}
                >
                  <MonitorDotIcon size={16} />
                </Button>
              </FullTooltip>
            )}

            <DataTableRefreshButton
              isDisabled={peers?.length == 0}
              onClick={() => {
                if (!isUser) mutate("/groups").then();
                mutate("/users").then();
                mutate("/peers").then();
              }}
            />

            <DataTableResetFilterButton
              table={table}
              onClick={() => {
                table.setPageIndex(0);
                table.resetColumnFilters();
                table.resetGlobalFilter();
                resetSelectedRows();
              }}
            />
          </>
        )}
      </DataTable>
    </>
  );
}
