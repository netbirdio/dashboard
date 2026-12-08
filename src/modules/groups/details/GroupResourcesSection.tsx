import Button from "@components/Button";
import Card from "@components/Card";
import { DataTable } from "@components/table/DataTable";
import { DataTableRowsPerPage } from "@components/table/DataTableRowsPerPage";
import NoResults from "@components/ui/NoResults";
import { SortingState } from "@tanstack/react-table";
import { ArrowUpRightIcon, Layers3Icon } from "lucide-react";
import { useRouter } from "next/navigation";
import React, { useState } from "react";
import { useSWRConfig } from "swr";
import { usePermissions } from "@/contexts/PermissionsProvider";
import { NetworkResourceWithNetwork } from "@/interfaces/Network";
import { GroupDetailsTableContainer } from "@/modules/groups/details/GroupDetailsTableContainer";
import { NetworkAccessControlProvider } from "@/modules/networks/NetworkAccessControlProvider";
import {
  NetworkProvider,
  useNetworksContext,
} from "@/modules/networks/NetworkProvider";
import {
  networkOf,
  RESOURCE_HIDDEN_COLUMNS,
  resourceColumns,
} from "@/modules/networks/resources/useResourceTable";

const GroupResourcesColumns = resourceColumns({ expose: false });

type Props = {
  resources?: NetworkResourceWithNetwork[];
  isLoading?: boolean;
};

/**
 * The provider around the table opens a resource on row click;
 * each row has its own inside, bound to that row's network, for its cells.
 */
export const GroupResourcesSection = (props: Props) => (
  <NetworkAccessControlProvider>
    <NetworkProvider>
      <GroupResourcesTable {...props} />
    </NetworkProvider>
  </NetworkAccessControlProvider>
);

const GroupResourcesTable = ({ resources, isLoading = true }: Props) => {
  const [sorting, setSorting] = useState<SortingState>([]);
  const { permission } = usePermissions();
  const router = useRouter();
  const { mutate } = useSWRConfig();
  const { openResourceModal } = useNetworksContext();

  return (
    <GroupDetailsTableContainer>
      <DataTable
        wrapperComponent={Card}
        wrapperProps={{ className: "mt-6 pb-2 w-full" }}
        sorting={sorting}
        setSorting={setSorting}
        minimal={true}
        isLoading={isLoading}
        showSearchAndFilters={true}
        onRowClick={
          permission.networks.update
            ? (row) => {
                const network = networkOf(row.original);
                if (network) openResourceModal(network, row.original);
              }
            : undefined
        }
        renderRow={(row, children) => {
          const network = networkOf(row);
          return (
            <NetworkProvider
              key={`${network?.id}-${row.id}`}
              network={network}
              onResourceUpdate={() => mutate("/networks/resources")}
              onResourceDelete={() => mutate("/networks/resources")}
            >
              {children}
            </NetworkProvider>
          );
        }}
        inset={false}
        tableClassName={"mt-0"}
        text={"Resources"}
        columns={GroupResourcesColumns}
        keepStateInLocalStorage={false}
        data={resources}
        searchPlaceholder={"Search by name, address, network or group..."}
        getStartedCard={
          <NoResults
            className={"py-4"}
            title={"This group has no assigned resources"}
            description={
              "Assign this group to your resources inside your networks to see them listed here."
            }
            icon={<Layers3Icon size={20} className={"text-nb-gray-300"} />}
          >
            {permission?.networks?.create && (
              <>
                <Button
                  variant={"primary"}
                  className={"mt-4"}
                  onClick={() => router.push("/networks")}
                >
                  Go to Networks
                  <ArrowUpRightIcon size={16} />
                </Button>
              </>
            )}
          </NoResults>
        }
        columnVisibility={RESOURCE_HIDDEN_COLUMNS}
        paginationPaddingClassName={"px-0 pt-8"}
      >
        {(table) => (
          <DataTableRowsPerPage
            table={table}
            disabled={!resources || resources?.length == 0}
          />
        )}
      </DataTable>
    </GroupDetailsTableContainer>
  );
};
