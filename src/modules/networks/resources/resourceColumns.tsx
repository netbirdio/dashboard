import { stopRowClick } from "@components/table/DataTable";
import DataTableHeader from "@components/table/DataTableHeader";
import { ENABLED_COLUMN_ID } from "@components/table/disabledRowCells";
import { ENABLED_COLUMN_CLASS } from "@components/table/enabledColumnClass";
import { ColumnDef } from "@tanstack/react-table";
import { cn, removeAllSpaces } from "@utils/helpers";
import * as React from "react";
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

/**
 * A cell whose controls act on their own.
 * It is only as wide as its content,
 * so the rest of the cell still counts as a click on the row.
 */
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
    meta: { minWidth: 280 },
    header: ({ column }) => {
      return <DataTableHeader column={column}>Resource</DataTableHeader>;
    },
    cell: ({ row }) => {
      return ownClicks(
        <ResourceNameCell
          resource={row.original}
          inClickableRow
          inset={inset}
          fluid
        />,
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
    meta: { fit: true },
    accessorKey: "address",
    header: ({ column }) => {
      return <DataTableHeader column={column}>Address</DataTableHeader>;
    },
    cell: ({ row }) => {
      return ownClicks(<ResourceAddressCell resource={row.original} />);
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
    meta: { className: ENABLED_COLUMN_CLASS.xl, fit: true },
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
    header: ({ column }) => {
      return <DataTableHeader column={column}>Groups</DataTableHeader>;
    },
    cell: ({ row }) => {
      return ownClicks(<ResourceGroupCell resource={row.original} />);
    },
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
    meta: { fit: true },
    accessorKey: "id",
    header: ({ column }) => {
      return <DataTableHeader column={column}>Policies</DataTableHeader>;
    },
    cell: ({ row }) => {
      return ownClicks(<ResourcePolicyCell resource={row.original} />);
    },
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
          meta: { fit: true, className: ENABLED_COLUMN_CLASS.xl },
          cell: ({ row }) => {
            return ownClicks(
              <ResourceExposeServiceCell resource={row.original} />,
            );
          },
        } satisfies ColumnDef<NetworkResource>,
      ]
    : []),
  {
    id: "network",
    meta: { fit: true },
    accessorFn: (resource) => networkOf(resource)?.name ?? "",
    header: ({ column }) => {
      return <DataTableHeader column={column}>Network</DataTableHeader>;
    },
    cell: ({ row }) => {
      const network = networkOf(row.original);
      return network
        ? ownClicks(<ResourceNetworkCell network={network} />)
        : null;
    },
  },
  {
    id: "actions",
    accessorKey: "id",
    header: "",
    // Takes the spare width, so the columns before it sit close together.
    meta: { fill: true },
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
