import { DataTable } from "@components/table/DataTable";
import DataTableHeader from "@components/table/DataTableHeader";
import { ColumnDef, SortingState } from "@tanstack/react-table";
import React, { createContext, useContext, useState } from "react";
import { useTranslations } from "@/i18n/LocaleProvider";
import { DNSRecord, DNSZone } from "@/interfaces/DNS";
import { DNSRecordActionCell } from "@/modules/dns/zones/records/DNSRecordActionCell";
import { DNSRecordContentCell } from "@/modules/dns/zones/records/DNSRecordContentCell";
import { DNSRecordNameCell } from "@/modules/dns/zones/records/DNSRecordNameCell";
import { DNSRecordTimeToLiveCell } from "@/modules/dns/zones/records/DNSRecordTimeToLiveCell";
import { DNSRecordTypeCell } from "@/modules/dns/zones/records/DNSRecordTypeCell";

type Props = {
  zone: DNSZone;
};

export const DNSRecordsTableColumns: ColumnDef<DNSRecord>[] = [
  {
    accessorKey: "type",
    header: ({ column }) => {
      return <DataTableHeader column={column} labelId="common.type" />;
    },
    cell: ({ row }) => <DNSRecordTypeCell record={row.original} />,
  },
  {
    accessorKey: "name",
    header: ({ column }) => {
      return <DataTableHeader column={column} labelId="common.hostname" />;
    },
    meta: { minWidth: 200 },
    cell: ({ row }) => <DNSRecordNameCell record={row.original} />,
  },
  {
    accessorKey: "content",
    header: ({ column }) => {
      return <DataTableHeader column={column} labelId="dns.recordContent" />;
    },
    meta: { minWidth: 200 },
    cell: ({ row }) => <DNSRecordContentCell record={row.original} />,
  },
  {
    accessorKey: "ttl",
    header: ({ column }) => {
      return <DataTableHeader column={column}>TTL</DataTableHeader>;
    },
    cell: ({ row }) => <DNSRecordTimeToLiveCell record={row.original} />,
  },
  {
    accessorKey: "id",
    header: "",
    meta: { fit: true },
    cell: ({ row }) => <DNSRecordActionCell record={row.original} />,
  },
];

const ZoneContext = createContext({} as DNSZone);

export default function DNSRecordsTable({ zone }: Props) {
  const t = useTranslations();
  const [sorting, setSorting] = useState<SortingState>([]);

  return (
    <ZoneContext.Provider value={zone}>
      <DataTable
        id="dns-zone-records"
        showColumnSettings
        uniqueKey={zone.id}
        keepStateInLocalStorage={false}
        tableClassName={"mt-0"}
        minimal={true}
        showSearchAndFilters={false}
        rowClassName={"last:pb-10"}
        className={"bg-nb-gray-960 py-2"}
        inset={true}
        text={t("dns.dnsRecords")}
        initialPageSize={zone?.records?.length}
        manualPagination={true}
        sorting={sorting}
        columnVisibility={{}}
        setSorting={setSorting}
        columns={DNSRecordsTableColumns}
        data={zone.records}
      />
    </ZoneContext.Provider>
  );
}

export const useDNSZone = () => useContext(ZoneContext);
