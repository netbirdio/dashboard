import Badge from "@components/Badge";
import Button from "@components/Button";
import Code from "@components/Code";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@components/DropdownMenu";
import InlineLink from "@components/InlineLink";
import { Modal, ModalContent, ModalFooter } from "@components/modal/Modal";
import { notify } from "@components/Notification";
import Paragraph from "@components/Paragraph";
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
import MultipleGroups from "@components/ui/MultipleGroups";
import { ColumnDef, SortingState } from "@tanstack/react-table";
import useFetchApi, { useApiCall } from "@utils/api";
import { getAvatarStyle } from "@utils/avatar";
import { cn, generateColorFromString } from "@utils/helpers";
import { isNetBirdCloud } from "@utils/netbird";
import dayjs from "dayjs";
import { MoreVertical, RefreshCw } from "lucide-react";
import {
  Cog,
  CopyIcon,
  CreditCardIcon,
  ExternalLinkIcon,
  EyeIcon,
  GaugeIcon,
  Link2,
  MailPlus,
  NetworkIcon,
  Trash2,
  User2,
} from "lucide-react";
import { usePathname } from "next/navigation";
import React, { useMemo, useState } from "react";
import Skeleton from "react-loading-skeleton";
import { useSWRConfig } from "swr";
import AgentNetworkIcon from "@/assets/icons/AgentNetworkIcon";
import NetBirdIcon from "@/assets/icons/NetBirdIcon";
import { useDialog } from "@/contexts/DialogProvider";
import { useGroups } from "@/contexts/GroupsProvider";
import { usePermissions } from "@/contexts/PermissionsProvider";
import useCopyToClipboard from "@/hooks/useCopyToClipboard";
import { useLocalStorage } from "@/hooks/useLocalStorage";
import { formatDateTooltip } from "@/i18n/date-time";
import { useDashboardLocale, useTranslations } from "@/i18n/LocaleProvider";
import { defaultLocale } from "@/i18n/locales";
import { Group } from "@/interfaces/Group";
import {
  Role,
  UserInvite,
  UserInviteRegenerateResponse,
} from "@/interfaces/User";
import { useAccount } from "@/modules/account/useAccount";
import { useAgentNetworkMode } from "@/modules/agent-network/useAgentNetworkMode";
import UserInviteModal from "@/modules/users/UserInviteModal";

// Name cell for invites - same styling as UserNameCell but for invites
function InviteNameCell({ invite }: { invite: UserInvite }) {
  return (
    <div
      className={cn("flex gap-4 px-2 py-1 items-center")}
      data-testid={"invite-name-cell"}
    >
      <div
        className={
          "initials-avatar w-10 h-10 rounded-full relative flex items-center justify-center text-neutral-700 dark:text-white uppercase text-md font-medium bg-nb-gray-900"
        }
        style={getAvatarStyle(
          generateColorFromString(invite.name || invite.email),
        )}
      >
        {invite?.name?.charAt(0) || invite?.email?.charAt(0)}
      </div>
      <div className={"flex flex-col justify-center"}>
        <span className={cn("text-base font-medium flex items-center gap-3")}>
          {invite.name}
        </span>
        <span className={cn("text-sm text-nb-gray-400")}>{invite.email}</span>
      </div>
    </div>
  );
}

// Role cell for invites - same styling as UserRoleCell but for invites
function InviteRoleCell({ invite }: { invite: UserInvite }) {
  const t = useTranslations();
  const role = invite.role as Role;

  return (
    <div className={cn("flex gap-3 items-center text-nb-gray-200")}>
      <Badge variant={role === "owner" ? "netbird" : "gray"}>
        {role === Role.User && (
          <>
            <User2 size={14} />
            {t("users.user")}
          </>
        )}
        {role === Role.Admin && (
          <>
            <Cog size={14} />
            {t("users.admin")}
          </>
        )}
        {role === Role.Owner && (
          <>
            <NetBirdIcon size={14} />
            {t("users.owner")}
          </>
        )}
        {role === Role.BillingAdmin && (
          <>
            <CreditCardIcon size={14} />
            {t("users.billingAdmin")}
          </>
        )}
        {role === Role.Auditor && (
          <>
            <EyeIcon size={14} />
            {t("users.auditor")}
          </>
        )}
        {role === Role.NetworkAdmin && (
          <>
            <NetworkIcon size={14} />
            {t("users.networkAdmin")}
          </>
        )}
        {role === Role.AgentNetworkAdmin && (
          <>
            <AgentNetworkIcon size={14} />
            {t("common.agentNetworkAdmin")}
          </>
        )}
        {role === Role.UsageViewer && (
          <>
            <GaugeIcon size={14} />
            {t("users.usageViewer")}
          </>
        )}
      </Badge>
    </div>
  );
}

// Groups cell for invites - read-only display of auto_groups
function InviteGroupCell({ invite }: { invite: UserInvite }) {
  const t = useTranslations();
  const { groups, isLoading } = useGroups();

  const foundGroups = useMemo(() => {
    if (isLoading || !groups) return [];
    return (invite.auto_groups || [])
      .map((groupId) => groups.find((g) => g?.id === groupId))
      .filter((g): g is Group => g !== undefined);
  }, [invite.auto_groups, groups, isLoading]);

  if (isLoading) {
    return (
      <div className={"flex gap-2"}>
        <Skeleton height={34} width={90} />
        <Skeleton height={34} width={45} />
      </div>
    );
  }

  return (
    <MultipleGroups
      groups={foundGroups}
      label={t("users.autoAssignedGroups")}
      countOnly={true}
    />
  );
}

// Status cell for invites - shows Valid/Expired based on expired field
function InviteStatusCell({ invite }: { invite: UserInvite }) {
  const t = useTranslations();
  const isExpired = invite.expired;
  const text = isExpired ? t("common.expired") : t("common.valid");
  const color = isExpired ? "bg-red-500" : "bg-green-500";

  return (
    <div
      className={cn("flex gap-2.5 items-center text-nb-gray-300 text-sm")}
      data-cy={"invite-status-cell"}
    >
      <span className={cn("h-2 w-2 rounded-full", color)}></span>
      {text}
    </div>
  );
}

// Action cell for invites - regenerate + delete in a dropdown menu
function InviteActionCell({ invite }: { invite: UserInvite }) {
  const { locale, t } = useDashboardLocale();
  const { confirm } = useDialog();
  const { permission } = usePermissions();
  const inviteRequest = useApiCall<UserInvite>("/users/invites");
  const regenerateRequest = useApiCall<UserInviteRegenerateResponse>(
    `/users/invites/${invite.id}/regenerate`,
  );
  const { mutate } = useSWRConfig();

  const [modalOpen, setModalOpen] = useState(false);
  const [regeneratedData, setRegeneratedData] =
    useState<UserInviteRegenerateResponse | null>(null);

  const getInviteFullUrl = () => {
    if (!regeneratedData) return "";
    const origin = typeof window !== "undefined" ? window.location.origin : "";
    return `${origin}/invite?token=${regeneratedData.invite_token}`;
  };

  const [, copyToClipboard] = useCopyToClipboard(getInviteFullUrl());

  const handleRegenerate = async () => {
    notify({
      title: t("users.regenerateInvite"),
      description: t("users.regeneratingNamed", { name: invite.name }),
      promise: regenerateRequest.post({}).then((response) => {
        setRegeneratedData(response);
        setModalOpen(true);
        mutate("/users/invites");
      }),
      loadingMessage: t("users.regenerating"),
    });
  };

  const handleCopyAndClose = () => {
    copyToClipboard(t("users.inviteLinkCopiedMessage")).then(() => {
      setRegeneratedData(null);
      setModalOpen(false);
    });
  };

  const deleteInvite = async () => {
    const name = invite.name || invite.email || "Invite";
    notify({
      title: `'${name}' deleted`,
      description: t("users.inviteDeletedDesc"),
      promise: inviteRequest.del("", `/${invite.id}`).then(() => {
        mutate("/users/invites");
      }),
      loadingMessage: t("users.deletingInvite"),
    });
  };

  const openDeleteConfirm = async () => {
    const name = invite.name || invite.email || t("users.invite");
    const choice = await confirm({
      title: t("users.deleteInviteTitle", { name }),
      description: t("users.deleteInviteDesc"),
      confirmText: t("common.delete"),
      cancelText: t("common.cancel"),
      maxWidthClass: "max-w-md",
      type: "danger",
    });
    if (!choice) return;
    deleteInvite().then();
  };

  return (
    <>
      <div className={"flex justify-end pr-4 items-center gap-2"}>
        <DropdownMenu modal={false}>
          <DropdownMenuTrigger
            asChild={true}
            onClick={(e) => {
              e.stopPropagation();
              e.preventDefault();
            }}
          >
            <Button
              variant={"secondary"}
              className={"!px-3"}
              aria-label={t("users.inviteActions")}
            >
              <MoreVertical size={16} className={"shrink-0"} />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent className={"w-auto"} align={"end"}>
            <DropdownMenuItem
              onClick={handleRegenerate}
              disabled={!permission.users.update}
              data-cy={"regenerate-invite"}
            >
              <div className={"flex gap-3 items-center"}>
                <RefreshCw size={14} className={"shrink-0"} />
                {t("users.regenerateButton")}
              </div>
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onClick={openDeleteConfirm}
              disabled={!permission.users.delete}
              variant={"danger"}
              data-cy={"delete-invite"}
            >
              <div className={"flex gap-3 items-center"}>
                <Trash2 size={14} className={"shrink-0"} />
                {t("common.delete")}
              </div>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <Modal
        open={modalOpen}
        onOpenChange={(open) => {
          if (!open) {
            setRegeneratedData(null);
          }
          setModalOpen(open);
        }}
      >
        <ModalContent
          maxWidthClass={"max-w-xl"}
          className={"mt-20"}
          showClose={true}
        >
          <div className={"pb-6 px-8"}>
            <div className={"flex flex-col items-center justify-center gap-3"}>
              <div>
                <h2 className={"text-2xl text-center mb-2"}>
                  {t("users.inviteLinkRegenerated")}
                </h2>
                <Paragraph className={"mt-0 text-sm text-center"}>
                  {t("users.inviteLinkShareInfo")}
                </Paragraph>
              </div>
            </div>
          </div>

          <div className={"px-8 pb-6"}>
            <Code
              message={t("users.inviteLinkCopied")}
              codeToCopy={getInviteFullUrl()}
            >
              <span className="break-all whitespace-normal block">
                {getInviteFullUrl()}
              </span>
            </Code>
            {regeneratedData && (
              <Paragraph
                className={"mt-3 text-xs text-nb-gray-400 text-center"}
              >
                {t("users.inviteExpiresAt", {
                  date: new Date(
                    regeneratedData.invite_expires_at,
                  ).toLocaleString(
                    locale === defaultLocale ? undefined : locale,
                  ),
                })}
              </Paragraph>
            )}
          </div>
          <ModalFooter className={"items-center"}>
            <Button
              variant={"primary"}
              className={"w-full"}
              onClick={handleCopyAndClose}
            >
              <CopyIcon size={14} />
              {t("users.copyAndClose")}
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>
    </>
  );
}

export function useInvitesTableColumns(): ColumnDef<UserInvite>[] {
  const { locale } = useDashboardLocale();
  return [
    {
      accessorKey: "name",
      header: ({ column }) => {
        return <DataTableHeader column={column} labelId="common.name" />;
      },
      accessorFn: (row) => row.name + " " + row.email,
      sortingFn: "text",
      cell: ({ row }) => <InviteNameCell invite={row.original} />,
    },
    {
      accessorKey: "role",
      header: ({ column }) => {
        return <DataTableHeader column={column} labelId="common.role" />;
      },
      sortingFn: "text",
      cell: ({ row }) => <InviteRoleCell invite={row.original} />,
    },
    {
      accessorKey: "expired",
      header: ({ column }) => {
        return <DataTableHeader column={column} labelId="common.status" />;
      },
      sortingFn: "basic",
      cell: ({ row }) => <InviteStatusCell invite={row.original} />,
    },
    {
      accessorKey: "auto_groups",
      header: ({ column }) => {
        return <DataTableHeader column={column} labelId="common.groups" />;
      },
      sortingFn: "text",
      cell: ({ row }) => <InviteGroupCell invite={row.original} />,
    },
    {
      accessorKey: "expires_at",
      header: ({ column }) => {
        return <DataTableHeader column={column} labelId="tables.expires" />;
      },
      sortingFn: "datetime",
      cell: ({ row }) => (
        <span className="text-nb-gray-400">
          {formatDateTooltip(new Date(row.original.expires_at), locale)}
        </span>
      ),
    },
    {
      id: "role_filter",
      accessorFn: (row) => [row.role],
      filterFn: "arrIncludesSome",
    },
    {
      id: "group_names_filter",
      accessorFn: (row) =>
        (row as UserInvite & { _group_names?: string[] })._group_names ?? [],
      filterFn: "arrIncludesSome",
    },
    {
      accessorKey: "id",
      header: "",
      sortingFn: "text",
      cell: ({ row }) => <InviteActionCell invite={row.original} />,
    },
  ];
}

type Props = {
  headingTarget?: HTMLHeadingElement | null;
  onShowUsers?: () => void;
};

export default function UserInvitesTable({
  headingTarget,
  onShowUsers,
}: Readonly<Props>) {
  const translate = useTranslations();
  const columns = useInvitesTableColumns();
  useFetchApi("/groups");
  const { groups } = useGroups();
  const { data: invites, isLoading } =
    useFetchApi<UserInvite[]>("/users/invites");
  const { mutate } = useSWRConfig();
  const path = usePathname();

  // Default sorting state of the table
  const [sorting, setSorting] = useLocalStorage<SortingState>(
    "netbird-table-sort-invites" + path,
    [
      {
        id: "name",
        desc: true,
      },
    ],
  );

  const { enabled: agentNetworkEnabled } = useAgentNetworkMode();

  const invitesWithGroupNames = useMemo(() => {
    if (!invites) return undefined;
    return invites.map((invite) => ({
      ...invite,
      _group_names: (invite.auto_groups ?? [])
        .map((id) => groups?.find((g) => g.id === id)?.name)
        .filter((n): n is string => !!n),
    }));
  }, [invites, groups]);

  const tableGroups = useMemo(() => {
    const map = new Map<string, { id?: string; name: string }>();
    for (const inv of invitesWithGroupNames ?? []) {
      for (const name of inv._group_names) {
        if (name && !map.has(name)) map.set(name, { name });
      }
    }
    return Array.from(map.values());
  }, [invitesWithGroupNames]);

  const statusOptions = useMemo<RadioOption<boolean | undefined>[]>(
    () => [
      {
        value: undefined,
        id: "all",
        label: translate("common.all"),
        dotClass: "bg-nb-gray-500",
      },
      {
        value: false,
        id: "valid",
        label: translate("common.valid"),
        dotClass: "bg-green-500",
      },
      {
        value: true,
        id: "expired",
        label: translate("common.expired"),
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
        id: "expired",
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

  return (
    <DataTable
      headingTarget={headingTarget}
      isLoading={isLoading}
      text={translate("users.invites")}
      sorting={sorting}
      setSorting={setSorting}
      columns={columns}
      data={invitesWithGroupNames}
      initialPageSize={25}
      showResetFilterButton={false}
      searchPlaceholder={translate("users.searchByNameOrEmail")}
      aboveTable={(table) => (
        <TableFilterChips table={table} filters={filterDefs} />
      )}
      columnVisibility={{
        role_filter: false,
        group_names_filter: false,
      }}
      getStartedCard={
        <GetStartedTest
          icon={
            <SquareIcon
              icon={<Link2 className={"text-nb-gray-200"} size={20} />}
              color={"gray"}
              size={"large"}
            />
          }
          title={translate("users.noPendingInvites")}
          description={translate("users.noPendingInvitesDesc")}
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
      }
      rightSide={() => (
        <InviteUserButton
          show={invites && invites?.length > 0}
          className={"ml-auto"}
        />
      )}
    >
      {(table) => {
        return (
          <>
            <TableFiltersButton
              table={table}
              filters={filterDefs}
              disabled={invites?.length == 0}
            />
            <DataTableRefreshButton
              isDisabled={invites?.length == 0}
              onClick={() => {
                mutate("/users/invites");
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
            <Button variant={"secondary"} onClick={onShowUsers}>
              <User2 size={14} />
              {translate("users.showUsers")}
            </Button>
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

  if (!isCloud && !embeddedIdpEnabled) return null;

  return (
    <UserInviteModal groups={groups}>
      <Button
        variant={"primary"}
        className={className}
        disabled={!permission.users.create}
      >
        <MailPlus size={16} />
        {isCloud ? t("common.inviteUser") : t("users.addUser")}
      </Button>
    </UserInviteModal>
  );
};
