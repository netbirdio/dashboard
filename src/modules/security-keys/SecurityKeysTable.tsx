import Badge from "@components/Badge";
import Card from "@components/Card";
import { DataTable } from "@components/table/DataTable";
import DataTableHeader from "@components/table/DataTableHeader";
import NoResults from "@components/ui/NoResults";
import { ColumnDef, SortingState } from "@tanstack/react-table";
import useFetchApi from "@utils/api";
import { UsbIcon } from "lucide-react";
import { usePathname } from "next/navigation";
import React from "react";
import UserProvider from "@/contexts/UserProvider";
import { useLocalStorage } from "@/hooks/useLocalStorage";
import { SecurityKey } from "@/interfaces/SecurityKey";
import { User } from "@/interfaces/User";
import EmptyRow from "@/modules/common-table-rows/EmptyRow";
import LastTimeRow from "@/modules/common-table-rows/LastTimeRow";
import SecurityKeyActionCell from "@/modules/security-keys/SecurityKeyActionCell";
import SecurityKeyUserCell from "@/modules/security-keys/SecurityKeyUserCell";

type Props = {
  user: User;
};

const SecurityKeysTableColumns: ColumnDef<SecurityKey>[] = [
  {
    accessorKey: "name",
    header: ({ column }) => {
      return <DataTableHeader column={column}>Name</DataTableHeader>;
    },
    sortingFn: "text",
    cell: ({ row }) => (
      <span
        className={
          "font-medium truncate max-w-[260px] inline-block text-nb-gray-200 dark:text-neutral-200"
        }
      >
        {row.original.name || "Unnamed key"}
      </span>
    ),
  },
  {
    accessorKey: "approved",
    header: ({ column }) => {
      return <DataTableHeader column={column}>Status</DataTableHeader>;
    },
    cell: ({ row }) => (
      <div className={"flex"}>
        <Badge variant={row.original.approved ? "green" : "yellow"}>
          {row.original.approved ? "Active" : "Pending approval"}
        </Badge>
      </div>
    ),
  },
  {
    accessorKey: "created_by",
    header: ({ column }) => {
      return <DataTableHeader column={column}>Registered by</DataTableHeader>;
    },
    cell: ({ row }) => <SecurityKeyUserCell userId={row.original.created_by} />,
  },
  {
    accessorKey: "created_at",
    header: ({ column }) => {
      return <DataTableHeader column={column}>Registered</DataTableHeader>;
    },
    sortingFn: "datetime",
    cell: ({ row }) => (
      <LastTimeRow date={row.original.created_at} text={"Registered on"} />
    ),
  },
  {
    accessorKey: "last_proven_at",
    header: ({ column }) => {
      return <DataTableHeader column={column}>Last proven</DataTableHeader>;
    },
    sortingFn: "datetime",
    cell: ({ row }) =>
      row.original.last_proven_at ? (
        <LastTimeRow
          date={row.original.last_proven_at}
          text={"Last proven on"}
        />
      ) : (
        <EmptyRow />
      ),
  },
  {
    accessorKey: "id",
    header: "",
    cell: ({ row }) => <SecurityKeyActionCell securityKey={row.original} />,
  },
];

export default function SecurityKeysTable({ user }: Readonly<Props>) {
  const { data: keys } = useFetchApi<SecurityKey[]>(
    `/users/${user.id}/security-keys`,
    true,
  );

  const path = usePathname();

  const [sorting, setSorting] = useLocalStorage<SortingState>(
    "netbird-table-sort-security-keys" + path,
    [
      {
        id: "name",
        desc: true,
      },
    ],
  );

  return (
    <UserProvider user={user}>
      <Card className={"mt-5 w-full"}>
        {keys && keys.length > 0 ? (
          <DataTable
            id="security-keys"
            text={"Security Keys"}
            tableClassName={"mt-0"}
            minimal={true}
            showSearchAndFilters={false}
            inset={false}
            sorting={sorting}
            setSorting={setSorting}
            columns={SecurityKeysTableColumns}
            data={keys}
          />
        ) : (
          <div className={"bg-nb-gray-950 overflow-hidden"}>
            <NoResults
              className={"py-3"}
              title={"No security keys"}
              description={
                "No security keys are registered to this user yet. Approved keys satisfy security key posture checks on this user's peers."
              }
              icon={<UsbIcon size={20} className={"text-nb-gray-300"} />}
            />
          </div>
        )}
      </Card>
    </UserProvider>
  );
}
