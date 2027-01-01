"use client";

import Badge from "@components/Badge";
import Button from "@components/Button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@components/DropdownMenu";
import FullTooltip from "@components/FullTooltip";
import InlineLink from "@components/InlineLink";
import SquareIcon from "@components/SquareIcon";
import { DataTable } from "@components/table/DataTable";
import DataTableHeader from "@components/table/DataTableHeader";
import {
  CheckboxListPicker,
  formatCheckboxChip,
} from "@components/table/filters/CheckboxListPicker";
import {
  formatGroupsChip,
  GroupsPicker,
} from "@components/table/filters/GroupsPicker";
import {
  TableFilterChips,
  TableFilterDef,
  TableFiltersButton,
} from "@components/table/TableFilters";
import DescriptionWithTooltip from "@components/ui/DescriptionWithTooltip";
import GetStartedTest from "@components/ui/GetStartedTest";
import MultipleGroups from "@components/ui/MultipleGroups";
import { IconCirclePlus } from "@tabler/icons-react";
import { ColumnDef, SortingState } from "@tanstack/react-table";
import { cn } from "@utils/helpers";
import {
  Copy,
  ExternalLinkIcon,
  Gauge,
  MoreVertical,
  PencilLineIcon,
  PlusCircle,
  Power,
  Trash2,
  Wallet,
} from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import React, { useMemo, useState } from "react";
import AccessControlIcon from "@/assets/icons/AccessControlIcon";
import { useDialog } from "@/contexts/DialogProvider";
import { useGroups } from "@/contexts/GroupsProvider";
import { usePermissions } from "@/contexts/PermissionsProvider";
import { useLocalStorage } from "@/hooks/useLocalStorage";
import { useTranslations } from "@/i18n/LocaleProvider";
import { Group } from "@/interfaces/Group";
import { useAgentNetworkText } from "@/modules/agent-network/agentNetworkText";
import { duplicateAgentPolicy } from "@/modules/agent-network/agentPolicyDuplicate";
import AgentPolicyModal from "@/modules/agent-network/AgentPolicyModal";
import AIProviderLogo from "@/modules/agent-network/AIProviderLogo";
import { useAIProviders } from "@/modules/agent-network/AIProvidersProvider";
import {
  AgentGuardrail,
  AgentPolicy,
  MOCK_GROUPS,
  PolicyBudgetLimit,
  PolicyTokenLimit,
} from "@/modules/agent-network/data/mockData";
import ActiveInactiveRow from "@/modules/common-table-rows/ActiveInactiveRow";
import EmptyRow from "@/modules/common-table-rows/EmptyRow";

function NameCell({ policy }: { policy: AgentPolicy }) {
  return (
    <ActiveInactiveRow
      active={policy.enabled}
      inactiveDot={"gray"}
      text={policy.name}
      data-testid={policy.name}
      fluid={true}
    >
      <DescriptionWithTooltip
        className={"mt-1"}
        text={policy.description}
        fluid={true}
      />
    </ActiveInactiveRow>
  );
}

function SourceCell({ policy }: { policy: AgentPolicy }) {
  const { tr } = useAgentNetworkText();
  const { groups: realGroups } = useGroups();
  if (policy.sourceGroups.length === 0) return <EmptyRow />;
  const groups: Group[] = policy.sourceGroups.map((id) => {
    const real = realGroups?.find((g) => g.id === id);
    if (real) return real;
    const mock = MOCK_GROUPS.find((g) => g.id === id);
    return { id, name: mock?.name ?? id, peers_count: 0 } as Group;
  });
  return (
    <MultipleGroups
      groups={groups}
      label={tr("agentNetwork.sourceGroups")}
      description={tr("agentNetwork.sourceGroupsDesc")}
    />
  );
}

function ProviderCell({ policy }: { policy: AgentPolicy }) {
  const { providers } = useAIProviders();
  if (policy.destinationProviderIds.length === 0) return <EmptyRow />;
  const items = policy.destinationProviderIds
    .map((id) => providers.find((p) => p.id === id))
    .filter((p): p is NonNullable<typeof p> => Boolean(p));
  if (items.length === 0) return <EmptyRow />;
  const first = items[0];
  const rest = items.slice(1);
  return (
    <div className={"flex"}>
      <div className={"inline-flex items-center gap-2 z-0"}>
        <Badge
          variant={"gray-ghost"}
          useHover={true}
          className={"transition-all whitespace-nowrap"}
        >
          <AIProviderLogo providerId={first.providerId} size={12} />
          {first.name}
        </Badge>
        {rest.length > 0 && (
          <Badge
            variant={"gray-ghost"}
            useHover={true}
            className={"px-3 gap-2 whitespace-nowrap"}
          >
            + {rest.length}
          </Badge>
        )}
      </div>
    </div>
  );
}

// A policy restricts models only through the guardrails attached to it: each
// guardrail with an enabled model_allowlist narrows the policy to the models
// it names, and a policy whose guardrails carry none can call every model the
// destination providers offer.
function allowlistModels(
  policy: AgentPolicy,
  guardrails: AgentGuardrail[],
): string[] {
  const models = policy.guardrailIds
    .map((id) => guardrails.find((g) => g.id === id))
    .filter((g): g is AgentGuardrail => Boolean(g))
    .filter((g) => g.checks.model_allowlist.enabled)
    .flatMap((g) => g.checks.model_allowlist.models);
  return Array.from(new Set(models));
}

// How many models the tooltip spells out before it just counts the rest.
const TOOLTIP_MODELS = 10;

function ModelsCell({
  policy,
  onClickAdd,
}: {
  policy: AgentPolicy;
  onClickAdd: () => void;
}) {
  const t = useTranslations();
  const { tr } = useAgentNetworkText();
  const { guardrails } = useAIProviders();
  const models = allowlistModels(policy, guardrails);

  // No enabled allowlist means every model the providers offer is callable;
  // the way to narrow it is a guardrail, so the badge opens that tab.
  if (models.length === 0) {
    return (
      <div className={"flex"}>
        <Badge
          variant={"gray"}
          useHover={true}
          onClick={(e) => {
            e.stopPropagation();
            onClickAdd();
          }}
        >
          <IconCirclePlus size={14} />
          {tr("agentNetwork.restrict")}
        </Badge>
      </div>
    );
  }

  // A single model fits in the cell; past that only the count does, with the
  // names on hover.
  if (models.length === 1) {
    return (
      <div className={"flex"}>
        <Badge
          variant={"gray-ghost"}
          className={"transition-all whitespace-nowrap"}
        >
          {models[0]}
        </Badge>
      </div>
    );
  }

  const listed = models.slice(0, TOOLTIP_MODELS);
  const rest = models.length - listed.length;

  return (
    <div className={"flex"}>
      <FullTooltip
        content={
          <div className={"text-xs space-y-0.5"}>
            <div className={"font-semibold"}>
              {tr("agentNetwork.modelAllowlist")}
            </div>
            {listed.map((model) => (
              <div key={model}>· {model}</div>
            ))}
            {rest > 0 && (
              <div>· {tr("agentNetwork.andMore", { count: rest })}</div>
            )}
          </div>
        }
      >
        <Badge
          variant={"gray-ghost"}
          useHover={true}
          className={"px-3 gap-2 whitespace-nowrap"}
        >
          {models.length}
          {" " + t("common.models")}
        </Badge>
      </FullTooltip>
    </div>
  );
}

function LimitsCell({
  policy,
  onClickAdd,
}: {
  policy: AgentPolicy;
  onClickAdd: () => void;
}) {
  const { tr } = useAgentNetworkText();
  const tokenOn = policy.limits.tokenLimit.enabled;
  const budgetOn = policy.limits.budgetLimit.enabled;

  if (!tokenOn && !budgetOn) {
    return (
      <div className={"flex"}>
        <Badge
          variant={"gray"}
          useHover={true}
          onClick={(e) => {
            e.stopPropagation();
            onClickAdd();
          }}
        >
          <IconCirclePlus size={14} />
          {tr("agentNetwork.addLimit")}
        </Badge>
      </div>
    );
  }
  const tl = policy.limits.tokenLimit;
  const bl = policy.limits.budgetLimit;
  return (
    <div className={"flex gap-1.5 flex-wrap"}>
      {tokenOn && (
        <FullTooltip
          content={
            <div className={"text-xs space-y-0.5"}>
              <div className={"font-semibold"}>
                {tr("agentNetwork.tokenLimit")}
              </div>
              <div>
                ·{" "}
                {tr("agentNetwork.groupCapValue", {
                  value: capDisplay(tl.groupCap, false),
                })}
              </div>
              <div>
                ·{" "}
                {tr("agentNetwork.individualCapValue", {
                  value: capDisplay(tl.userCap, false),
                })}
              </div>
              <div>
                ·{" "}
                {tr("agentNetwork.resetsEvery", {
                  window: formatLimitWindow(tl.windowSeconds, tr),
                })}
              </div>
            </div>
          }
        >
          <Badge variant={"gray"} useHover={true}>
            <Gauge size={14} className={"text-indigo-400"} />
            {formatTokenLimit(tl)}
          </Badge>
        </FullTooltip>
      )}
      {budgetOn && (
        <FullTooltip
          content={
            <div className={"text-xs space-y-0.5"}>
              <div className={"font-semibold"}>
                {tr("agentNetwork.budgetLimit")}
              </div>
              <div>
                ·{" "}
                {tr("agentNetwork.groupCapValue", {
                  value: capDisplay(bl.groupCapUsd, true),
                })}
              </div>
              <div>
                ·{" "}
                {tr("agentNetwork.individualCapValue", {
                  value: capDisplay(bl.userCapUsd, true),
                })}
              </div>
              <div>
                ·{" "}
                {tr("agentNetwork.resetsEvery", {
                  window: formatLimitWindow(bl.windowSeconds, tr),
                })}
              </div>
            </div>
          }
        >
          <Badge variant={"gray"} useHover={true}>
            <Wallet size={14} className={"text-amber-400"} />
            {formatBudgetLimit(bl)}
          </Badge>
        </FullTooltip>
      )}
    </div>
  );
}

function formatTokenLimit(l: PolicyTokenLimit): string {
  return `${capDisplay(l.groupCap, false)} · ${capDisplay(l.userCap, false)}`;
}

function formatBudgetLimit(l: PolicyBudgetLimit): string {
  return `${capDisplay(l.groupCapUsd, true)} · ${capDisplay(
    l.userCapUsd,
    true,
  )}`;
}

function capDisplay(value: number, isUsd: boolean): string {
  if (!value) return "—";
  const compact = new Intl.NumberFormat("en", {
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(value);
  return isUsd ? `$${compact}` : compact;
}

function formatLimitWindow(
  seconds: number,
  tr: ReturnType<typeof useAgentNetworkText>["tr"],
): string {
  if (seconds <= 0) return "—";
  if (seconds < 3600) {
    const minutes = Math.round(seconds / 60);
    return tr("agentNetwork.minuteCount", { count: minutes });
  }
  if (seconds < 86_400) {
    const hours = Math.round(seconds / 3600);
    return tr("agentNetwork.hourCount", { count: hours });
  }
  const days = Math.floor(seconds / 86_400);
  const remHours = Math.round((seconds % 86_400) / 3600);
  if (remHours === 0) return tr("agentNetwork.dayCount", { count: days });
  return tr("agentNetwork.daysAndHours", { days, hours: remHours });
}

function ActionsCell({
  policy,
  onEdit,
  onDuplicate,
}: {
  policy: AgentPolicy;
  onEdit: (p: AgentPolicy) => void;
  onDuplicate: (p: AgentPolicy) => void;
}) {
  const t = useTranslations();
  const { tr } = useAgentNetworkText();
  const { confirm } = useDialog();
  const { togglePolicy, deletePolicy } = useAIProviders();
  const { permission } = usePermissions();
  const canCreate = !!permission?.["agent_network.policies"]?.create;

  const onDelete = async () => {
    const ok = await confirm({
      title: tr("agentNetwork.deleteNamed", { name: policy.name }),
      description: t("agentNetwork.deletePolicyDesc"),
      confirmText: t("common.delete"),
      cancelText: t("common.cancel"),
      type: "danger",
    });
    if (!ok) return;
    deletePolicy(policy.id);
  };

  return (
    <div className={"flex justify-end pr-4"}>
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
            aria-label={t("agentNetwork.policyActions")}
            data-testid={"agent-policy-actions"}
          >
            <MoreVertical size={16} className={"shrink-0"} />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent className={"w-auto"} align={"end"}>
          <DropdownMenuItem onClick={() => onEdit(policy)}>
            <div className={"flex gap-3 items-center"}>
              <PencilLineIcon size={14} className={"shrink-0"} />
              {t("agentNetwork.edit")}
            </div>
          </DropdownMenuItem>
          <DropdownMenuItem
            onClick={() => onDuplicate(policy)}
            disabled={!canCreate}
            data-testid={"duplicate-agent-policy"}
          >
            <div className={"flex gap-3 items-center"}>
              <Copy size={14} className={"shrink-0"} />
              {tr("agentNetwork.duplicate")}
            </div>
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => togglePolicy(policy.id)}>
            <div className={"flex gap-3 items-center"}>
              <Power size={14} className={"shrink-0"} />
              {policy.enabled ? t("common.disable") : t("common.enable")}
            </div>
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={onDelete} variant={"danger"}>
            <div className={"flex gap-3 items-center"}>
              <Trash2 size={14} className={"shrink-0"} />
              {t("common.delete")}
            </div>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

type Props = {
  headingTarget?: HTMLHeadingElement | null;
};

export default function AgentPoliciesTable({ headingTarget }: Readonly<Props>) {
  const t = useTranslations();
  const { tr } = useAgentNetworkText();
  const path = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();
  // Deep-link: the access log links here with ?search=<policy name> so the
  // table opens pre-filtered to that policy.
  const initialSearch = searchParams.get("search") ?? undefined;
  const { policies, isLoading, providers, guardrails } = useAIProviders();
  const { groups: realGroups } = useGroups();

  const [sorting, setSorting] = useLocalStorage<SortingState>(
    "netbird-table-sort" + path,
    [{ id: "name", desc: false }],
  );

  // Resolve a policy's source-group ids to names so the Groups filter can match
  // against the same names the GroupsPicker offers.
  const groupName = (id: string) =>
    realGroups?.find((g) => g.id === id)?.name ??
    MOCK_GROUPS.find((g) => g.id === id)?.name ??
    id;

  const providerOptions = useMemo(
    () => (providers ?? []).map((p) => ({ value: p.id, label: p.name })),
    [providers],
  );

  const filterDefs = useMemo<TableFilterDef[]>(
    () => [
      {
        id: "source_group_names",
        label: t("common.groups"),
        renderPicker: (p) => (
          <GroupsPicker
            value={p.value as string[] | undefined}
            onChange={p.onChange}
            close={p.close}
            groups={realGroups}
          />
        ),
        formatChip: (v) => formatGroupsChip(v as string[] | undefined),
      },
      {
        id: "provider_ids",
        label: t("common.providers"),
        renderPicker: (p) => (
          <CheckboxListPicker
            value={p.value as string[] | undefined}
            onChange={p.onChange}
            close={p.close}
            options={providerOptions}
          />
        ),
        formatChip: (v) =>
          formatCheckboxChip(
            v as string[] | undefined,
            providerOptions,
            "providers",
          ),
      },
    ],
    [realGroups, providerOptions, t],
  );

  const [createOpen, setCreateOpen] = useState(false);
  const [editPolicy, setEditPolicy] = useState<AgentPolicy | undefined>(
    undefined,
  );
  const [initialTab, setInitialTab] = useState<string | undefined>(undefined);
  // Seeds the create modal when duplicating a policy.
  const [duplicateInitial, setDuplicateInitial] = useState<
    Omit<AgentPolicy, "id"> | undefined
  >(undefined);

  const openEdit = (p: AgentPolicy, tab?: string) => {
    setEditPolicy(p);
    setInitialTab(tab);
    setCreateOpen(true);
  };

  const openDuplicate = (p: AgentPolicy) => {
    setEditPolicy(undefined);
    setInitialTab(undefined);
    const takenNames = policies.map((existing) => existing.name);
    setDuplicateInitial(duplicateAgentPolicy(p, takenNames));
    setCreateOpen(true);
  };

  const columns: ColumnDef<AgentPolicy>[] = [
    {
      id: "name",
      accessorKey: "name",
      sortingFn: "text",
      header: ({ column }) => (
        <DataTableHeader column={column}>{t("common.name")}</DataTableHeader>
      ),
      meta: { minWidth: 280 },
      cell: ({ row }) => <NameCell policy={row.original} />,
    },
    {
      id: "sources",
      accessorFn: (p) => p.sourceGroups.length,
      sortingFn: "basic",
      header: ({ column }) => (
        <DataTableHeader column={column}>{t("common.groups")}</DataTableHeader>
      ),
      cell: ({ row }) => <SourceCell policy={row.original} />,
    },
    {
      id: "providers",
      accessorFn: (p) => p.destinationProviderIds.length,
      sortingFn: "basic",
      header: ({ column }) => (
        <DataTableHeader column={column}>
          {t("common.provider")}
        </DataTableHeader>
      ),
      cell: ({ row }) => <ProviderCell policy={row.original} />,
    },
    {
      id: "models",
      accessorFn: (p) => allowlistModels(p, guardrails).length,
      sortingFn: "basic",
      header: ({ column }) => (
        <DataTableHeader column={column}>{t("common.models")}</DataTableHeader>
      ),
      cell: ({ row }) => (
        <ModelsCell
          policy={row.original}
          onClickAdd={() => openEdit(row.original, "guardrails")}
        />
      ),
    },
    // Hidden filter-only columns powering the consolidated Filters UI.
    {
      id: "source_group_names",
      accessorFn: (p) => p.sourceGroups.map(groupName),
      filterFn: "arrIncludesSome",
    },
    {
      id: "provider_ids",
      accessorFn: (p) => p.destinationProviderIds,
      filterFn: "arrIncludesSome",
    },
    {
      id: "limits",
      accessorFn: (p) =>
        (p.limits.tokenLimit.enabled ? 1 : 0) +
        (p.limits.budgetLimit.enabled ? 1 : 0),
      sortingFn: "basic",
      header: ({ column }) => (
        <DataTableHeader column={column}>
          {tr("agentNetwork.limits")}
        </DataTableHeader>
      ),
      cell: ({ row }) => (
        <LimitsCell
          policy={row.original}
          onClickAdd={() => openEdit(row.original, "limits")}
        />
      ),
    },
    {
      id: "actions",
      accessorKey: "id",
      header: "",
      meta: { fit: true },
      cell: ({ row }) => (
        <ActionsCell
          policy={row.original}
          onEdit={(p) => openEdit(p)}
          onDuplicate={openDuplicate}
        />
      ),
    },
  ];

  return (
    <>
      {createOpen && (
        <AgentPolicyModal
          open={createOpen}
          onOpenChange={(o) => {
            setCreateOpen(o);
            if (!o) {
              setEditPolicy(undefined);
              setInitialTab(undefined);
              setDuplicateInitial(undefined);
            }
          }}
          policy={editPolicy}
          initial={duplicateInitial}
          initialTab={initialTab}
        />
      )}

      <DataTable
        // Remount when the deep-linked ?search= param resolves so initialSearch
        // applies even on statically-prerendered loads (where useSearchParams is
        // empty on first render and only populates after hydration).
        key={`policies-${initialSearch ?? ""}`}
        headingTarget={headingTarget}
        isLoading={isLoading}
        text={t("common.policies")}
        sorting={sorting}
        setSorting={setSorting}
        columns={columns}
        data={policies}
        initialSearch={initialSearch}
        searchPlaceholder={tr("agentNetwork.searchPolicies")}
        // Clicking the Models cell lands on the tab that actually owns the
        // model allowlist — the guardrails attached to the policy.
        onRowClick={(row, cell) =>
          openEdit(row.original, cell === "models" ? "guardrails" : undefined)
        }
        getStartedCard={
          <GetStartedTest
            icon={
              <SquareIcon
                icon={
                  <AccessControlIcon className={"fill-nb-gray-200"} size={20} />
                }
                color={"gray"}
                size={"large"}
              />
            }
            title={tr("agentNetwork.createFirstPolicy")}
            description={tr("agentNetwork.createFirstPolicyDesc")}
            button={
              <Button
                variant={"primary"}
                onClick={() => {
                  setEditPolicy(undefined);
                  setCreateOpen(true);
                }}
              >
                <PlusCircle size={16} />
                {t("common.addPolicy")}
              </Button>
            }
            learnMore={
              <>
                {t("common.learnMore")}
                <InlineLink
                  href={"https://docs.netbird.io/agent-network"}
                  target={"_blank"}
                >
                  {t("common.agentNetwork")}
                  <ExternalLinkIcon size={12} />
                </InlineLink>
              </>
            }
          />
        }
        rightSide={() =>
          policies.length > 0 && (
            <div className={cn("gap-x-4 ml-auto flex")}>
              <Button
                variant={"primary"}
                onClick={() => {
                  setEditPolicy(undefined);
                  setCreateOpen(true);
                }}
              >
                <PlusCircle size={16} />
                {t("common.addPolicy")}
              </Button>
            </div>
          )
        }
        initialPageSize={25}
        // Built-in reset clears column filters + search (and its persisted
        // value). onFilterReset also drops the deep-linked ?search= param so a
        // reset clears it instead of the URL re-seeding the search.
        onFilterReset={() => {
          if (initialSearch) router.replace(path, { scroll: false });
        }}
        columnVisibility={{
          source_group_names: false,
          provider_ids: false,
        }}
        aboveTable={(table) => (
          <TableFilterChips table={table} filters={filterDefs} />
        )}
      >
        {(table) => (
          <TableFiltersButton
            table={table}
            filters={filterDefs}
            disabled={policies.length === 0}
          />
        )}
      </DataTable>
    </>
  );
}
