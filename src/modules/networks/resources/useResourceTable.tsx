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
import * as React from "react";
import { useMemo } from "react";
import {
  isResourceTargetType,
  useReverseProxies,
} from "@/contexts/ReverseProxiesProvider";
import { Group } from "@/interfaces/Group";
import { Network, NetworkResource } from "@/interfaces/Network";
import { resourceColumns } from "@/modules/networks/resources/resourceColumns";

type Options = {
  resources?: NetworkResource[];
  /**
   * Set on the account-wide list, whose rows are `NetworkResourceWithNetwork`:
   * adds the Network filter.
   */
  networks?: Network[];
};

/**
 * The columns and filters of the resources tables that can expose services.
 * The "network" column is for the account-wide list;
 * a table inside one network hides it through `columnVisibility`.
 */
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

  const columns = useMemo<ColumnDef<NetworkResource>[]>(
    () => [
      ...resourceColumns({ inset: acrossNetworks }),
      {
        id: "exposed",
        accessorFn: (resource) =>
          resource?.id ? exposedResourceIds.has(resource.id) : false,
      },
    ],
    [exposedResourceIds, acrossNetworks],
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
