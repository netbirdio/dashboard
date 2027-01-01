import Button from "@components/Button";
import Card from "@components/Card";
import InlineLink from "@components/InlineLink";
import SquareIcon from "@components/SquareIcon";
import { DataTable } from "@components/table/DataTable";
import DataTableHeader from "@components/table/DataTableHeader";
import DataTableRefreshButton from "@components/table/DataTableRefreshButton";
import DataTableResetFilterButton from "@components/table/DataTableResetFilterButton";
import {
  formatGroupsChip,
  GroupsPicker,
} from "@components/table/filters/GroupsPicker";
import {
  formatRadioChip,
  RadioOption,
  RadioPicker,
} from "@components/table/filters/RadioPicker";
import {
  TableFilterChips,
  TableFilterDef,
  TableFiltersButton,
} from "@components/table/TableFilters";
import GetStartedTest from "@components/ui/GetStartedTest";
import NoResults from "@components/ui/NoResults";
import { ColumnDef, SortingState } from "@tanstack/react-table";
import { ExternalLinkIcon, PlusCircle } from "lucide-react";
import { usePathname } from "next/navigation";
import React, { useMemo } from "react";
import { useSWRConfig } from "swr";
import { usePermissions } from "@/contexts/PermissionsProvider";
import { useLocalStorage } from "@/hooks/useLocalStorage";
import { useTranslations } from "@/i18n/LocaleProvider";
import { DNS_ZONE_DOCS_LINK, DNSZone } from "@/interfaces/DNS";
import { useDNSZones } from "@/modules/dns/zones/DNSZonesProvider";
import DNSRecordsTable from "@/modules/dns/zones/records/DNSRecordsTable";
import { DNSZonesActionCell } from "@/modules/dns/zones/table/DNSZonesActionCell";
import { DNSZonesGroupCell } from "@/modules/dns/zones/table/DNSZonesGroupCell";
import { DNSZonesNameCell } from "@/modules/dns/zones/table/DNSZonesNameCell";
import { DNSZonesRecordsCell } from "@/modules/dns/zones/table/DNSZonesRecordsCell";
import { DNSZonesSearchDomainCell } from "@/modules/dns/zones/table/DNSZonesSearchDomainCell";
import { Group } from "@/interfaces/Group";
import DNSZoneIcon from "@/assets/icons/DNSZoneIcon";
import { useGroups } from "@/contexts/GroupsProvider";

export const DNSZonesColumns: ColumnDef<DNSZone>[] = [
  {
    accessorKey: "domain",
    header: ({ column }) => (
      <DataTableHeader column={column} labelId="dns.zone" />
    ),
    sortingFn: "text",
    meta: { minWidth: 240 },
    cell: ({ row }) => <DNSZonesNameCell zone={row.original} fluid={true} />,
  },
  {
    accessorKey: "enabled",
  },
  {
    accessorKey: "records",
    header: ({ column }) => (
      <DataTableHeader column={column} labelId="dns.records" />
    ),
    sortingFn: "text",
    cell: ({ row }) => <DNSZonesRecordsCell zone={row.original} />,
  },
  {
    accessorKey: "distribution_groups",
    header: ({ column }) => (
      <DataTableHeader column={column} labelId="common.groups" />
    ),
    cell: ({ row }) => <DNSZonesGroupCell zone={row.original} />,
  },
  {
    id: "group_names_filter",
    accessorFn: (row) =>
      (row as DNSZone & { _group_names?: string[] })._group_names ?? [],
    filterFn: "arrIncludesSome",
  },
  {
    accessorKey: "enable_search_domain",
    header: ({ column }) => (
      <DataTableHeader column={column} labelId="dns.searchDomain" />
    ),
    meta: { fit: true },
    cell: ({ row }) => <DNSZonesSearchDomainCell zone={row.original} />,
  },
  {
    accessorKey: "id",
    header: () => "",
    meta: { fit: true },
    cell: ({ row }) => <DNSZonesActionCell zone={row.original} />,
  },
  {
    id: "searchString",
    accessorFn: (row) => {
      return [
        row?.groups_search,
        row?.name,
        row?.domain,
        row?.records?.map((r) => r.name).join(""),
        row?.records?.map((r) => r.content).join(""),
        row?.records?.map((r) => r.type).join(""),
      ]?.join("");
    },
  },
];

type Props = {
  isLoading: boolean;
  data?: DNSZone[];
  headingTarget?: HTMLHeadingElement | null;
  isGroupPage?: boolean;
  distributionGroups?: Group[];
};

export default function DNSZonesTable({
  data,
  isLoading,
  headingTarget,
  isGroupPage = false,
  distributionGroups,
}: Props) {
  const translate = useTranslations();
  const { mutate } = useSWRConfig();
  const path = usePathname();
  const { groups } = useGroups();

  // Default sorting state of the table
  const [sorting, setSorting] = useLocalStorage<SortingState>(
    "netbird-table-sort" + path,
    [
      {
        id: "domain",
        desc: true,
      },
      {
        id: "id",
        desc: true,
      },
    ],
    !isGroupPage,
  );

  const zonesWithGroups = useMemo(() => {
    return (
      data?.map((zone) => {
        const groupNames = (zone?.distribution_groups ?? [])
          .map((id) => groups?.find((g) => g.id === id)?.name)
          .filter((n): n is string => !!n);
        return {
          ...zone,
          _group_names: groupNames,
          groups_search: groupNames.join(""),
        } as DNSZone & { _group_names: string[] };
      }) ?? []
    );
  }, [data, groups]);

  const tableGroups = useMemo(() => {
    const map = new Map<string, { id?: string; name: string }>();
    for (const zone of zonesWithGroups) {
      for (const name of zone._group_names ?? []) {
        if (name && !map.has(name)) map.set(name, { name });
      }
    }
    return Array.from(map.values());
  }, [zonesWithGroups]);

  const statusOptions = useMemo<RadioOption<boolean | undefined>[]>(
    () => [
      {
        value: undefined,
        id: "all",
        label: translate("common.all"),
        dotClass: "bg-nb-gray-500",
      },
      {
        value: true,
        id: "active",
        label: translate("common.active"),
        dotClass: "bg-green-500",
      },
      {
        value: false,
        id: "inactive",
        label: translate("common.inactive"),
        dotClass: "bg-nb-gray-700",
      },
    ],
    [translate],
  );

  const filterDefs = useMemo<TableFilterDef[]>(
    () => [
      {
        id: "enabled",
        label: translate("common.status"),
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
        id: "group_names_filter",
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
      },
    ],
    [statusOptions, tableGroups, translate],
  );

  return (
    <DataTable
      id={isGroupPage ? "group-dns-zones" : "dns-zones"}
      showColumnSettings
      headingTarget={headingTarget}
      isLoading={isLoading}
      text={translate("dns.dnsZones")}
      sorting={sorting}
      setSorting={setSorting}
      columns={DNSZonesColumns}
      data={zonesWithGroups}
      useRowId={true}
      wrapperComponent={isGroupPage ? Card : undefined}
      wrapperProps={isGroupPage ? { className: "mt-6 w-full" } : undefined}
      paginationPaddingClassName={isGroupPage ? "px-0 pt-8" : undefined}
      tableClassName={isGroupPage ? "mt-0 mb-2" : undefined}
      inset={false}
      minimal={isGroupPage}
      keepStateInLocalStorage={!isGroupPage}
      initialPageSize={25}
      showResetFilterButton={false}
      searchPlaceholder={translate("dns.searchZonePlaceholder")}
      aboveTable={(table) => (
        <TableFilterChips table={table} filters={filterDefs} />
      )}
      columnVisibility={{
        searchString: false,
        group_names_filter: false,
        enabled: false,
      }}
      renderExpandedRow={(zone) => {
        const hasRecords = (zone?.records?.length ?? 0) > 0;
        if (!hasRecords) return;
        return (
          <div className={"w-0 min-w-full"}>
            <DNSRecordsTable zone={zone} />
            <div className={"h-2 w-full bg-nb-gray-960"}></div>
          </div>
        );
      }}
      getStartedCard={
        isGroupPage ? (
          <NoResults
            icon={<DNSZoneIcon className={"fill-nb-gray-200"} size={24} />}
            className={"py-4"}
            contentClassName={"max-w-lg"}
            title={translate("dns.noZonesGroupTitle")}
            description={translate("dns.noZonesGroupDesc")}
          >
            <div className={"gap-x-4 flex items-center justify-center mt-4"}>
              <AddZoneButton distributionGroups={distributionGroups} />
            </div>
          </NoResults>
        ) : (
          <GetStartedTest
            icon={
              <SquareIcon
                icon={<DNSZoneIcon className={"fill-nb-gray-200"} size={24} />}
                color={"gray"}
                size={"large"}
              />
            }
            title={translate("dns.createNewZone")}
            description={translate("dns.noZonesGetStartedDesc")}
            button={
              <div className={"gap-x-4 flex items-center justify-center"}>
                <AddZoneButton distributionGroups={distributionGroups} />
              </div>
            }
            learnMore={translate.rich("dns.learnMoreAbout", {
              topic: translate("dns.dnsZones"),
              link: (chunks) => (
                <InlineLink href={DNS_ZONE_DOCS_LINK} target={"_blank"}>
                  {chunks}
                  <ExternalLinkIcon size={12} />
                </InlineLink>
              ),
            })}
          />
        )
      }
      rightSide={() => (
        <>
          {data && data?.length > 0 && (
            <div className={"gap-x-4 ml-auto flex"}>
              <AddZoneButton distributionGroups={distributionGroups} />
            </div>
          )}
        </>
      )}
    >
      {(table) => (
        <>
          <TableFiltersButton
            table={table}
            filters={filterDefs}
            disabled={data?.length == 0}
          />
          <DataTableRefreshButton
            isDisabled={data?.length == 0}
            onClick={() => {
              mutate("/dns/zones").then();
              mutate("/groups").then();
            }}
          />
          <DataTableResetFilterButton
            table={table}
            onClick={() => {
              table.setPageIndex(0);
              table.resetColumnFilters();
              table.resetGlobalFilter();
            }}
          />
        </>
      )}
    </DataTable>
  );
}

type AddZoneButtonProps = {
  distributionGroups?: Group[];
};

const AddZoneButton = ({ distributionGroups }: AddZoneButtonProps) => {
  const t = useTranslations();
  const { permission } = usePermissions();
  const { openZoneModal } = useDNSZones();

  return (
    <Button
      variant={"primary"}
      className={""}
      disabled={!permission?.dns?.create}
      onClick={() => openZoneModal(undefined, distributionGroups)}
      data-testid="add-dns-zone"
    >
      <PlusCircle size={16} />
      {t("dns.addZone")}
    </Button>
  );
};
