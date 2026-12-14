import { stopRowClick } from "@components/table/DataTable";
import DataTableHeader from "@components/table/DataTableHeader";
import { ENABLED_COLUMN_ID } from "@components/table/disabledRowCells";
import { ENABLED_COLUMN_CLASS } from "@components/table/enabledColumnClass";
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
  formatRadioChip,
  RadioOption,
  RadioPicker,
} from "@components/table/filters/RadioPicker";
import { TableFilterDef } from "@components/table/TableFilters";
import { ColumnDef } from "@tanstack/react-table";
import { cn, removeAllSpaces } from "@utils/helpers";
import * as React from "react";
import { useMemo } from "react";
import {
  isResourceTargetType,
  useReverseProxies,
} from "@/contexts/ReverseProxiesProvider";
import { Group } from "@/interfaces/Group";
import {
  Network,
  NetworkResource,
  NetworkResourceWithNetwork,
} from "@/interfaces/Network";
import { ResourceActionCell } from "@/modules/networks/resources/ResourceActionCell";
import ResourceAddressCell from "@/modules/networks/resources/ResourceAddressCell";
import { ResourceEnabledCell } from "@/modules/networks/resources/ResourceEnabledCell";
import {
  ResourceExposeServiceCell,
  useExposeResource,
} from "@/modules/networks/resources/ResourceExposeServiceCell";
import { ResourceGroupCell } from "@/modules/networks/resources/ResourceGroupCell";
import ResourceNameCell from "@/modules/networks/resources/ResourceNameCell";
import { ResourceNetworkCell } from "@/modules/networks/resources/ResourceNetworkCell";
import { ResourcePolicyCell } from "@/modules/networks/resources/ResourcePolicyCell";

/** Resources no network lists are left out: row actions need the network. */
export const resourcesWithNetwork = (
  resources?: NetworkResource[],
  networks?: Network[],
): NetworkResourceWithNetwork[] => {
  if (!resources || !networks) return [];
  const networkByResourceId = new Map<string, Network>();
  for (const network of networks) {
    for (const resourceId of network.resources ?? []) {
      networkByResourceId.set(resourceId, network);
    }
  }
  return resources.flatMap((resource) => {
    const network = networkByResourceId.get(resource.id);
    return network ? [{ ...resource, network }] : [];
  });
};

export const networkOf = (resource: NetworkResource): Network | undefined =>
  (resource as Partial<NetworkResourceWithNetwork>).network;

/** The columns that only help filtering and searching, never shown. */
export const RESOURCE_HIDDEN_COLUMNS = {
  description: false,
  id: false,
  group_names: false,
  exposed: false,
  network_id: false,
};

/** Only as wide as its content, so the rest of the cell still clicks the row. */
const ownClicks = (cell: React.ReactNode, className?: string) => (
  <div
    className={cn("w-fit max-w-full min-w-0", className)}
    onClick={stopRowClick}
  >
    {cell}
  </div>
);

/** The row menu, with Expose for screens that hide the Expose column. */
const ResourceRowActions = ({ resource }: { resource: NetworkResource }) => {
  const expose = useExposeResource(resource);
  return <ResourceActionCell resource={resource} onExpose={expose} />;
};

type ColumnOptions = {
  /** Insets the name cell like the Networks table, for full-page tables. */
  inset?: boolean;
  /** Without it there is no Services column and no Expose in the row menu. */
  expose?: boolean;
};

// Every data column but Groups is `fill`: Groups already reserves room for its badges.
export const resourceColumns = ({
  inset = false,
  expose = true,
}: ColumnOptions = {}): ColumnDef<NetworkResource>[] => [
  {
    id: "id",
    accessorKey: "id",
    filterFn: "exactMatch",
  },
  {
    id: "name",
    accessorKey: "name",
    meta: { minWidth: 280, fill: true },
    header: ({ column }) => (
      <DataTableHeader column={column}>Resource</DataTableHeader>
    ),
    cell: ({ row }) => {
      return ownClicks(
        <ResourceNameCell resource={row.original} inset={inset} fluid />,
      );
    },
  },
  {
    id: "description",
    accessorKey: "description",
    accessorFn: (resource) =>
      removeAllSpaces(resource?.description || "").toLowerCase(),
  },
  {
    id: "address",
    meta: { fit: true, fill: true },
    accessorKey: "address",
    header: ({ column }) => (
      <DataTableHeader column={column}>Address</DataTableHeader>
    ),
    cell: ({ row }) =>
      ownClicks(<ResourceAddressCell resource={row.original} />),
  },
  {
    id: "network",
    // Hidden below 2xl, where the table has no room for it;
    // the Network filter and the row's network page still tell them apart.
    meta: { fit: true, fill: true, className: "hidden 2xl:table-cell" },
    accessorFn: (resource) => networkOf(resource)?.name ?? "",
    header: ({ column }) => (
      <DataTableHeader column={column}>Network</DataTableHeader>
    ),
    cell: ({ row }) => {
      const network = networkOf(row.original);
      return network
        ? ownClicks(<ResourceNetworkCell network={network} />)
        : null;
    },
  },
  {
    id: "network_id",
    accessorFn: (resource) => {
      const id = networkOf(resource)?.id;
      return id ? [id] : [];
    },
    filterFn: "arrIncludesSome",
  },
  {
    id: ENABLED_COLUMN_ID,
    accessorKey: "enabled",
    enableSorting: false,
    meta: { className: ENABLED_COLUMN_CLASS.xl, fit: true, fill: true },
    header: ({ column }) => {
      return (
        <DataTableHeader column={column} sorting={false}>
          Active
        </DataTableHeader>
      );
    },
    cell: ({ row }) =>
      ownClicks(<ResourceEnabledCell resource={row.original} />),
  },
  {
    id: "groups",
    accessorFn: (resource) => {
      let groups = (resource?.groups ?? []) as Group[];
      return groups.map((group) => group.name).join(", ");
    },
    header: ({ column }) => (
      <DataTableHeader column={column}>Groups</DataTableHeader>
    ),
    cell: ({ row }) => ownClicks(<ResourceGroupCell resource={row.original} />),
  },
  {
    id: "group_names",
    accessorFn: (resource) => {
      const groups = (resource?.groups ?? []) as Group[];
      return groups.map((g) => g.name).filter((n): n is string => !!n);
    },
    filterFn: "arrIncludesSome",
  },
  {
    id: "policies",
    meta: { fit: true, fill: true },
    accessorKey: "id",
    header: ({ column }) => (
      <DataTableHeader column={column}>Policies</DataTableHeader>
    ),
    cell: ({ row }) =>
      ownClicks(<ResourcePolicyCell resource={row.original} />),
  },
  ...(expose
    ? [
        {
          id: "expose_service",
          accessorKey: "id",
          enableSorting: false,
          header: ({ column }) => {
            return (
              <DataTableHeader column={column} sorting={false}>
                Services
              </DataTableHeader>
            );
          },
          // Leaves with the Active column; the row menu offers Expose instead.
          meta: { fit: true, fill: true, className: ENABLED_COLUMN_CLASS.xl },
          cell: ({ row }) => {
            return ownClicks(
              <ResourceExposeServiceCell resource={row.original} />,
            );
          },
        } satisfies ColumnDef<NetworkResource>,
      ]
    : []),
  {
    id: "actions",
    accessorKey: "id",
    header: "",
    cell: ({ row }) => {
      return ownClicks(
        expose ? (
          <ResourceRowActions resource={row.original} />
        ) : (
          <ResourceActionCell resource={row.original} />
        ),
        "ml-auto",
      );
    },
  },
];

type Options = {
  resources?: NetworkResource[];
  /** Set on the account-wide list: adds the Network filter. */
  networks?: Network[];
};

export const useResourceTable = ({ resources, networks }: Options) => {
  const { reverseProxies } = useReverseProxies();
  const acrossNetworks = !!networks;

  const exposedResourceIds = useMemo(() => {
    const ids = new Set<string>();
    if (!reverseProxies) return ids;
    for (const proxy of reverseProxies) {
      for (const target of proxy.targets ?? []) {
        if (isResourceTargetType(target.target_type) && target.target_id) {
          ids.add(target.target_id);
        }
      }
    }
    return ids;
  }, [reverseProxies]);

  const tableGroups = useMemo(() => {
    if (!resources) return [];
    const map = new Map<string, { id?: string; name: string }>();
    for (const resource of resources) {
      const groups = (resource?.groups ?? []) as Group[];
      for (const g of groups) {
        if (g?.name && !map.has(g.name)) {
          map.set(g.name, { id: g.id, name: g.name });
        }
      }
    }
    return Array.from(map.values());
  }, [resources]);

  // Kept apart from the exposed ids: new cell renderers would remount every cell.
  const baseColumns = useMemo(
    () => resourceColumns({ inset: acrossNetworks }),
    [acrossNetworks],
  );
  const columns = useMemo<ColumnDef<NetworkResource>[]>(
    () => [
      ...baseColumns,
      {
        id: "exposed",
        accessorFn: (resource) =>
          resource?.id ? exposedResourceIds.has(resource.id) : false,
      },
    ],
    [baseColumns, exposedResourceIds],
  );

  const statusOptions = useMemo<RadioOption<boolean | undefined>[]>(
    () => [
      { value: undefined, label: "All", dotClass: "bg-nb-gray-500" },
      { value: true, label: "Active", dotClass: "bg-green-500" },
      { value: false, label: "Inactive", dotClass: "bg-nb-gray-700" },
    ],
    [],
  );

  const exposedOptions = useMemo<RadioOption<boolean | undefined>[]>(
    () => [
      { value: undefined, label: "All" },
      { value: true, label: "Exposed" },
      { value: false, label: "Not Exposed" },
    ],
    [],
  );

  const networkOptions = useMemo<CheckboxOption<string>[]>(
    () =>
      (networks ?? []).map((network) => ({
        value: network.id,
        label: network.name,
      })),
    [networks],
  );

  const filterDefs = useMemo<TableFilterDef[]>(
    () => [
      ...(acrossNetworks
        ? [
            {
              id: "network_id",
              label: "Network",
              renderPicker: (p) => (
                <CheckboxListPicker
                  value={p.value as string[] | undefined}
                  onChange={p.onChange}
                  close={p.close}
                  options={networkOptions}
                />
              ),
              formatChip: (v) =>
                formatCheckboxChip(
                  v as string[] | undefined,
                  networkOptions,
                  "networks",
                ),
            } satisfies TableFilterDef,
          ]
        : []),
      {
        id: "enabled",
        label: "Status",
        renderPicker: (p) => (
          <RadioPicker
            value={p.value as boolean | undefined}
            onChange={p.onChange}
            close={p.close}
            options={statusOptions}
          />
        ),
        formatChip: (v) =>
          formatRadioChip(v as boolean | undefined, statusOptions),
      },
      {
        id: "group_names",
        label: "Groups",
        renderPicker: (p) => (
          <GroupsPicker
            value={p.value as string[] | undefined}
            onChange={p.onChange}
            close={p.close}
            groups={tableGroups}
          />
        ),
        formatChip: (v) => formatGroupsChip(v as string[] | undefined),
      },
      {
        id: "exposed",
        label: "Service",
        renderPicker: (p) => (
          <RadioPicker
            value={p.value as boolean | undefined}
            onChange={p.onChange}
            close={p.close}
            options={exposedOptions}
          />
        ),
        formatChip: (v) =>
          formatRadioChip(v as boolean | undefined, exposedOptions),
      },
    ],
    [
      statusOptions,
      exposedOptions,
      tableGroups,
      acrossNetworks,
      networkOptions,
    ],
  );

  return { columns, filterDefs };
};
