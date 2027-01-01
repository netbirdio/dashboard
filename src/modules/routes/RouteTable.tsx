import { DataTable } from "@components/table/DataTable";
import DataTableHeader from "@components/table/DataTableHeader";
import {
  ENABLED_COLUMN_ID,
  fadeDisabledRowCells,
} from "@components/table/disabledRowCells";
import { ENABLED_COLUMN_CLASS } from "@components/table/enabledColumnClass";
import { ColumnDef, SortingState } from "@tanstack/react-table";
import React, { useMemo, useState } from "react";
import { useGroups } from "@/contexts/GroupsProvider";
import { useTranslations } from "@/i18n/LocaleProvider";
import { GroupedRoute, Route } from "@/interfaces/Route";
import RouteAccessControlGroups from "@/modules/routes/RouteAccessControlGroups";
import RouteActionCell from "@/modules/routes/RouteActionCell";
import RouteActiveCell from "@/modules/routes/RouteActiveCell";
import RouteAutoApplyCell from "@/modules/routes/RouteAutoApplyCell";
import RouteDistributionGroupsCell from "@/modules/routes/RouteDistributionGroupsCell";
import RouteMetricCell from "@/modules/routes/RouteMetricCell";
import RoutePeerCell from "@/modules/routes/RoutePeerCell";

type Props = {
  row: GroupedRoute;
};
export const RouteTableColumns: ColumnDef<Route>[] = [
  {
    accessorKey: "network_id",
    header: ({ column }) => {
      return <DataTableHeader column={column} labelId="common.name" />;
    },
    sortingFn: "text",
    meta: { minWidth: 240 },
    cell: ({ row }) => <RoutePeerCell route={row.original} />,
  },
  {
    accessorKey: "description",
    sortingFn: "text",
  },
  {
    accessorKey: "domain_search",
    sortingFn: "text",
  },
  {
    accessorKey: "network",
  },
  {
    id: "domains",
    accessorFn: (row) => {
      return row.domains?.map((name) => name).join(", ");
    },
  },
  {
    accessorKey: "metric",
    header: ({ column }) => {
      return <DataTableHeader column={column} labelId="networks.metric" />;
    },
    cell: ({ row }) => <RouteMetricCell metric={row.original.metric} />,
    sortingFn: "alphanumeric",
  },
  {
    id: ENABLED_COLUMN_ID,
    accessorKey: "enabled",
    enableSorting: false,
    // The grouped route rows are the widest table in the dashboard, so the
    // toggle column waits for a larger viewport than in the other tables.
    meta: { className: ENABLED_COLUMN_CLASS["2xl"], fit: true },
    header: ({ column }) => (
      <DataTableHeader
        column={column}
        sorting={false}
        labelId="common.active"
      />
    ),
    cell: ({ row }) => <RouteActiveCell route={row.original} />,
  },
  {
    id: "groups",
    accessorFn: (r) => r.groups?.length,
    header: ({ column }) => {
      return (
        <DataTableHeader column={column} labelId="routes.distributionGroups" />
      );
    },
    cell: ({ row }) => <RouteDistributionGroupsCell route={row.original} />,
  },
  {
    id: "access_control_groups",
    accessorFn: (r) => r?.access_control_groups?.length,
    header: ({ column }) => {
      return (
        <DataTableHeader column={column} labelId="routes.accessControlGroups" />
      );
    },
    cell: ({ row }) => <RouteAccessControlGroups route={row.original} />,
  },
  {
    id: "skipAutoApply",
    accessorKey: "skip_auto_apply",
    header: ({ column }) => {
      return <DataTableHeader column={column} labelId="routes.autoApply" />;
    },
    cell: ({ row }) => <RouteAutoApplyCell route={row.original} />,
    sortingFn: "basic",
  },
  {
    id: "group_names",
    accessorFn: (row) => {
      return row.group_names?.map((name) => name).join(", ");
    },
  },
  {
    id: "actions",
    accessorKey: "id",
    header: "",
    meta: { fit: true },
    cell: ({ row }) => <RouteActionCell route={row.original} />,
  },
];

export default function RouteTable({ row }: Props) {
  const t = useTranslations();
  const { groups } = useGroups();

  // Default sorting state of the table
  const [sorting, setSorting] = useState<SortingState>([
    {
      id: "network_id",
      desc: true,
    },
    {
      id: "metric",
      desc: true,
    },
  ]);

  const hasAtLeastOneExitNode = useMemo(() => {
    return row.routes?.some((route) => route.network === "0.0.0.0/0");
  }, [row.routes]);

  const data = useMemo(() => {
    if (!row.routes) return [];
    // Get the group names for better search results
    return row.routes.map((route) => {
      const distributionGroupNames =
        route.groups?.map((id) => {
          return groups?.find((g) => g.id === id)?.name || "";
        }) || [];
      const peerGroupNames =
        route.peer_groups?.map((id) => {
          return groups?.find((g) => g.id === id)?.name || "";
        }) || [];
      const allGroupNames = [...distributionGroupNames, ...peerGroupNames];
      const domainString = route?.domains?.join(", ") || "";
      return {
        ...route,
        group_names: allGroupNames,
        domain_search: domainString,
      } as Route;
    });
  }, [row.routes, groups]);

  return (
    <>
      <DataTable
        id="network-route-group-routes"
        showColumnSettings
        tableClassName={"mt-0"}
        tableHeadClassName={"px-4"}
        tableCellClassName={"px-4"}
        minimal={true}
        showSearchAndFilters={false}
        className={"bg-nb-gray-960 py-2"}
        inset={true}
        text={t("common.networkRoutes")}
        manualPagination={true}
        sorting={sorting}
        columnVisibility={{
          group_names: false,
          description: false,
          domains: false,
          domain_search: false,
          network: false,
          skipAutoApply: !!hasAtLeastOneExitNode,
        }}
        cellClassName={fadeDisabledRowCells}
        setSorting={setSorting}
        columns={RouteTableColumns}
        data={data}
      />
    </>
  );
}
