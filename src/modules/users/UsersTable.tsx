import Button from "@components/Button";
import Card from "@components/Card";
import FullTooltip from "@components/FullTooltip";
import InlineLink from "@components/InlineLink";
import SquareIcon from "@components/SquareIcon";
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
import { NotificationCountBadge } from "@components/ui/NotificationCountBadge";
import {
  ColumnDef,
  Row,
  RowSelectionState,
  SortingState,
  Table,
} from "@tanstack/react-table";
import useFetchApi from "@utils/api";
import { isNetBirdCloud } from "@utils/netbird";
import dayjs from "dayjs";
import { ExternalLinkIcon, Link2, MailPlus } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import React, { useMemo, useState } from "react";
import { useSWRConfig } from "swr";
import TeamIcon from "@/assets/icons/TeamIcon";
import { useGroups } from "@/contexts/GroupsProvider";
import { usePermissions } from "@/contexts/PermissionsProvider";
import { useLocalStorage } from "@/hooks/useLocalStorage";
import { useTranslations } from "@/i18n/LocaleProvider";
import { Group } from "@/interfaces/Group";
import { User, UserInvite } from "@/interfaces/User";
import { useAccount } from "@/modules/account/useAccount";
import { useAgentNetworkMode } from "@/modules/agent-network/useAgentNetworkMode";
import LastTimeRow from "@/modules/common-table-rows/LastTimeRow";
import { PendingApprovalFilter } from "@/modules/users/PendingApprovalFilter";
import UserActionCell from "@/modules/users/table-cells/UserActionCell";
import UserGroupCell from "@/modules/users/table-cells/UserGroupCell";
import UserNameCell from "@/modules/users/table-cells/UserNameCell";
import UserRoleCell from "@/modules/users/table-cells/UserRoleCell";
import UserStatusCell from "@/modules/users/table-cells/UserStatusCell";
import UserInviteModal from "@/modules/users/UserInviteModal";
import UserInvitesTable from "@/modules/users/UserInvitesTable";

export const UsersTableColumns: ColumnDef<User>[] = [
  {
    accessorKey: "name",
    header: ({ column }) => {
      return <DataTableHeader column={column} labelId="common.name" />;
    },
    accessorFn: (row) => row.name + " " + row.email,
    sortingFn: "text",
    meta: { minWidth: 260 },
    cell: ({ row }) => <UserNameCell user={row.original} fluid={true} />,
  },
  {
    accessorKey: "is_current",
    sortingFn: "basic",
  },
  {
    accessorKey: "role",
    header: ({ column }) => {
      return <DataTableHeader column={column} labelId="common.role" />;
    },
    sortingFn: "text",
    cell: ({ row }) => <UserRoleCell user={row.original} />,
  },
  {
    id: "status",
    // Derive a semantic status that matches what UserStatusCell renders so
    // the filter and the visible label stay in sync. `pending_approval`
    // is a separate bucket from `invited` (the cell renders the former as
    // "Pending" and the latter as "Invited").
    accessorFn: (row) => {
      if (row.pending_approval) return "pending";
      if (row.status === "invited") return "invited";
      return row.status ?? "";
    },
    header: ({ column }) => {
      return <DataTableHeader column={column} labelId="common.status" />;
    },
    sortingFn: "text",
    cell: ({ row }) => <UserStatusCell user={row.original} />,
  },

  {
    accessorKey: "auto_groups",
    header: ({ column }) => {
      return <DataTableHeader column={column} labelId="common.groups" />;
    },
    sortingFn: "text",
    cell: ({ row }) => <UserGroupCell user={row.original} />,
  },

  {
    accessorKey: "last_login",
    header: ({ column }) => {
      return <DataTableHeader column={column} labelId="tables.lastLogin" />;
    },
    sortingFn: "text",
    cell: ({ row }) => (
      <LastTimeRow
        date={dayjs(row.original.last_login).toDate()}
        textId="tables.lastLoginOn"
      />
    ),
  },
  {
    id: "approval_required",
    accessorKey: "approval_required",
    sortingFn: "basic",
    accessorFn: (u) => u?.pending_approval,
  },
  {
    id: "role_filter",
    accessorFn: (u) => [u?.role],
    filterFn: "arrIncludesSome",
  },
  {
    id: "group_names_filter",
    accessorFn: (row) =>
      (row as User & { _group_names?: string[] })._group_names ?? [],
    filterFn: "arrIncludesSome",
  },
  {
    accessorKey: "id",
    header: "",
    sortingFn: "text",
    meta: { fit: true },
    cell: ({ row }) => <UserActionCell user={row.original} />,
  },
];

type Props = {
  users?: User[];
  isLoading?: boolean;
  headingTarget?: HTMLHeadingElement | null;
  minimal?: boolean;
  rightSide?: (table: Table<User>) => React.ReactNode;
  getStartedCard?: React.ReactNode;
  columns?: ColumnDef<User>[];
  selectedRows?: RowSelectionState;
  setSelectedRows?: (updater: React.SetStateAction<RowSelectionState>) => void;
  onRowClick?: (row: Row<User>) => void;
  keepStateInLocalStorage?: boolean;
};

export default function UsersTable({
  users,
  isLoading,
  headingTarget,
  minimal,
  rightSide,
  getStartedCard,
  columns = UsersTableColumns,
  selectedRows,
  setSelectedRows,
  onRowClick,
  keepStateInLocalStorage = true,
}: Readonly<Props>) {
  const translate = useTranslations();
  useFetchApi("/groups");
  const { groups } = useGroups();
  const { mutate } = useSWRConfig();
  const path = usePathname();
  const account = useAccount();

  const isCloud = isNetBirdCloud();
  const embeddedIdpEnabled = account?.settings.embedded_idp_enabled;
  const showInvitesToggle = !isCloud && embeddedIdpEnabled;

  const { data: invites } = useFetchApi<UserInvite[]>(
    "/users/invites",
    false,
    true,
    showInvitesToggle,
  );
  const validInvitesCount = invites?.filter((i) => !i.expired).length ?? 0;

  const [showInvites, setShowInvites] = useState(false);

  // Default sorting state of the table
  const [sorting, setSorting] = useLocalStorage<SortingState>(
    "netbird-table-sort" + path,
    [
      {
        id: "is_current",
        desc: true,
      },
      {
        id: "name",
        desc: true,
      },
    ],
    keepStateInLocalStorage,
  );

  const router = useRouter();
  const { permission } = usePermissions();
  const { enabled: agentNetworkEnabled } = useAgentNetworkMode();

  const usersWithGroupNames = useMemo(() => {
    if (!users) return undefined;
    const stable = [...users].sort((a, b) => a.id.localeCompare(b.id));
    return stable.map((u) => ({
      ...u,
      _group_names: (u.auto_groups ?? [])
        .map((id) => groups?.find((g) => g.id === id)?.name)
        .filter((n): n is string => !!n),
    }));
  }, [users, groups]);

  const tableGroups = useMemo(() => {
    const map = new Map<string, { id?: string; name: string }>();
    for (const u of usersWithGroupNames ?? []) {
      for (const name of u._group_names) {
        if (name && !map.has(name)) map.set(name, { name });
      }
    }
    return Array.from(map.values());
  }, [usersWithGroupNames]);

  const statusOptions = useMemo<RadioOption<string | undefined>[]>(
    () => [
      {
        value: undefined,
        id: "all",
        label: translate("common.all"),
        dotClass: "bg-nb-gray-500",
      },
      {
        value: "active",
        id: "active",
        label: translate("users.activeStatus"),
        dotClass: "bg-green-500",
      },
      {
        value: "pending",
        id: "pending",
        label: translate("common.pending"),
        dotClass: "bg-netbird",
      },
      {
        value: "invited",
        id: "invited",
        label: translate("common.invited"),
        dotClass: "bg-yellow-400",
      },
      {
        value: "blocked",
        id: "blocked",
        label: translate("common.blocked"),
        dotClass: "bg-red-500",
      },
    ],
    [translate],
  );

  const roleOptions = useMemo<CheckboxOption<string>[]>(
    () => [
      { value: "owner", label: translate("users.owner") },
      { value: "admin", label: translate("users.admin") },
      { value: "user", label: translate("users.user") },
      { value: "network_admin", label: translate("users.networkAdmin") },
      // Agent Network roles can only be assigned where the surface exists, so
      // don't offer them as filters elsewhere.
      ...(agentNetworkEnabled
        ? [
            {
              value: "agent_network_admin",
              label: translate("common.agentNetworkAdmin"),
            },
            { value: "usage_viewer", label: translate("users.usageViewer") },
          ]
        : []),
      { value: "billing_admin", label: translate("users.billingAdmin") },
      { value: "auditor", label: translate("users.auditor") },
    ],
    [agentNetworkEnabled, translate],
  );

  const filterDefs = useMemo<TableFilterDef[]>(
    () => [
      {
        id: "status",
        label: translate("common.status"),
        renderPicker: (p) => (
          <RadioPicker
            value={p.value as string | undefined}
            onChange={p.onChange}
            close={p.close}
            options={statusOptions}
          />
        ),
        formatChip: (v) =>
          formatRadioChip(v as string | undefined, statusOptions),
      },
      {
        id: "role_filter",
        label: translate("common.role"),
        renderPicker: (p) => (
          <CheckboxListPicker
            value={p.value as string[] | undefined}
            onChange={p.onChange}
            close={p.close}
            options={roleOptions}
          />
        ),
        formatChip: (v) =>
          formatCheckboxChip(v as string[] | undefined, roleOptions, (count) =>
            translate("tables.roleCount", { count }),
          ),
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
    [statusOptions, roleOptions, tableGroups, translate],
  );

  if (showInvites) {
    return (
      <UserInvitesTable
        headingTarget={headingTarget}
        onShowUsers={() => setShowInvites(false)}
      />
    );
  }

  // Filter the consolidated filter defs to only those whose backing column
  // exists in the current `columns` set. Callers can override `columns`
  // (e.g. GroupUsersSection), so a hardcoded filter for `role_filter` /
  // `group_names_filter` would silently no-op when those columns aren't
  // registered.
  const columnIds = new Set<string>();
  for (const c of columns) {
    const id =
      (c as { id?: string }).id ?? (c as { accessorKey?: string }).accessorKey;
    if (id) columnIds.add(String(id));
  }
  const activeFilterDefs = filterDefs.filter((f) => columnIds.has(f.id));

  return (
    <DataTable
      id={minimal ? "group-users" : "users"}
      showColumnSettings
      headingTarget={headingTarget}
      isLoading={isLoading}
      keepStateInLocalStorage={keepStateInLocalStorage}
      text={translate("common.users")}
      sorting={sorting}
      setSorting={setSorting}
      columns={columns}
      wrapperComponent={minimal ? Card : undefined}
      wrapperProps={minimal && { className: "mt-6 w-full" }}
      minimal={minimal}
      data={usersWithGroupNames}
      rowSelection={selectedRows}
      setRowSelection={setSelectedRows}
      tableClassName={minimal ? "mt-0" : ""}
      initialPageSize={25}
      showResetFilterButton={false}
      aboveTable={(table) => (
        <TableFilterChips table={table} filters={activeFilterDefs} />
      )}
      columnVisibility={{
        select: permission?.groups?.update,
        is_current: false,
        approval_required: false,
        role_filter: false,
        group_names_filter: false,
      }}
      onRowClick={
        !onRowClick
          ? (row) => {
              router.push(`/team/user?id=${row.original.id}`);
            }
          : onRowClick
      }
      searchPlaceholder={translate("users.searchByNameEmailOrRole")}
      getStartedCard={
        !getStartedCard ? (
          <GetStartedTest
            icon={
              <SquareIcon
                icon={<TeamIcon className={"fill-nb-gray-200"} size={20} />}
                color={"gray"}
                size={"large"}
              />
            }
            title={translate("users.addNewUsers")}
            description={translate("users.addNewUsersDescription")}
            button={
              <div className={"flex flex-col items-center justify-center"}>
                <InviteUserButton show={true} />
              </div>
            }
            learnMore={
              <>
                {translate("common.learnMoreAbout")}
                <InlineLink
                  href={
                    "https://docs.netbird.io/how-to/add-users-to-your-network"
                  }
                  target={"_blank"}
                >
                  {translate("common.users")}
                  <ExternalLinkIcon size={12} />
                </InlineLink>
              </>
            }
          />
        ) : (
          getStartedCard
        )
      }
      rightSide={
        !rightSide
          ? () => (
              <InviteUserButton
                show={users && users?.length > 0}
                className={"ml-auto"}
              />
            )
          : rightSide
      }
    >
      {(table) => {
        return (
          <>
            {activeFilterDefs.length > 0 && (
              <TableFiltersButton
                table={table}
                filters={activeFilterDefs}
                disabled={users?.length == 0}
              />
            )}
            <PendingApprovalFilter
              table={table}
              data={users}
              count={users?.filter((u) => u?.pending_approval)?.length}
            />
            <DataTableRefreshButton
              isDisabled={users?.length == 0}
              onClick={() => {
                mutate("/users?service_user=false").then();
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
            {showInvitesToggle && (
              <Button
                variant={"secondary"}
                onClick={() => setShowInvites(true)}
              >
                <Link2 size={14} />
                {translate("users.showInvites")}
                <NotificationCountBadge count={validInvitesCount} />
              </Button>
            )}
          </>
        );
      }}
    </DataTable>
  );
}

type InviteUserButtonProps = {
  show?: boolean;
  className?: string;
  groups?: Group[];
};

export const InviteUserButton = ({
  show = false,
  className,
  groups,
}: InviteUserButtonProps) => {
  const t = useTranslations();
  const { permission } = usePermissions();
  const account = useAccount();

  if (!show) return null;

  // On cloud: always show "Invite User"
  // On self-hosted: only show when embedded_idp_enabled is true
  const isCloud = isNetBirdCloud();
  const embeddedIdpEnabled = account?.settings.embedded_idp_enabled;
  const localAuthDisabled = account?.settings.local_auth_disabled;

  if (!isCloud && !embeddedIdpEnabled) return null;

  const isDisabled = !permission.users.create || localAuthDisabled;

  const button = (
    <Button variant={"primary"} className={className} disabled={isDisabled}>
      <MailPlus size={16} />
      {isCloud ? t("common.inviteUser") : t("users.addUser")}
    </Button>
  );

  if (localAuthDisabled) {
    return (
      <FullTooltip
        className={className}
        interactive={true}
        content={
          <div className={"flex flex-col"}>
            <p className={"max-w-[200px] text-xs"}>
              {t("users.localAuthDisabled")}
            </p>
            <div className={"text-xs mt-1.5"}>
              <InlineLink
                href={
                  "https://docs.netbird.io/selfhosted/identity-providers/disable-local-authentication"
                }
                target={"_blank"}
                className={"flex gap-1 items-center"}
              >
                {t("common.learnMore")}
                <ExternalLinkIcon size={12} />
              </InlineLink>
            </div>
          </div>
        }
      >
        {button}
      </FullTooltip>
    );
  }

  return <UserInviteModal groups={groups}>{button}</UserInviteModal>;
};
