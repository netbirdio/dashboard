import Badge from "@components/Badge";
import { Checkbox } from "@components/Checkbox";
import { CommandItem } from "@components/Command";
import { DropdownInfoText } from "@components/DropdownInfoText";
import FullTooltip from "@components/FullTooltip";
import InlineLink from "@components/InlineLink";
import { Popover, PopoverContent, PopoverTrigger } from "@components/Popover";
import { Radio, RadioItem } from "@components/Radio";
import {
  MemoizedScrollArea,
  ScrollArea,
  ScrollAreaViewport,
} from "@components/ScrollArea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@components/Tabs";
import { AccessControlGroupCount } from "@components/ui/AccessControlGroupCount";
import GroupBadge from "@components/ui/GroupBadge";
import GroupBadgeWithEditPeers from "@components/ui/GroupBadgeWithEditPeers";
import ResourceBadge from "@components/ui/ResourceBadge";
import TextWithTooltip from "@components/ui/TextWithTooltip";
import TruncatedText from "@components/ui/TruncatedText";
import { VirtualScrollAreaList } from "@components/VirtualScrollAreaList";
import { useSearch } from "@hooks/useSearch";
import useSortedDropdownOptions from "@hooks/useSortedDropdownOptions";
import { IconArrowBack, IconDirectionSign } from "@tabler/icons-react";
import useFetchApi from "@utils/api";
import { cn } from "@utils/helpers";
import { Command, CommandGroup, CommandInput, CommandList } from "cmdk";
import { sortBy, trim, unionBy } from "lodash";
import {
  ChevronsUpDown,
  FolderGit2,
  GlobeIcon,
  Layers3,
  Layers3Icon,
  MonitorSmartphoneIcon,
  NetworkIcon,
  SearchIcon,
  ServerIcon,
  ShieldCheck,
  WorkflowIcon,
  XIcon,
} from "lucide-react";
import * as React from "react";
import { Fragment, useEffect, useMemo, useState } from "react";
import Skeleton from "react-loading-skeleton";
import { Virtuoso } from "react-virtuoso";
import { useGroups } from "@/contexts/GroupsProvider";
import { usePermissions } from "@/contexts/PermissionsProvider";
import { useElementSize } from "@/hooks/useElementSize";
import type { ExitNode } from "@/interfaces/ExitNode";
import { useExitNodePermissions } from "@/modules/exit-nodes/useExitNodePermissions";
import type { Group, GroupPeer, GroupResource } from "@/interfaces/Group";
import { NetworkResource } from "@/interfaces/Network";
import type { Peer } from "@/interfaces/Peer";
import { Policy, PolicyRuleResource } from "@/interfaces/Policy";
import { User } from "@/interfaces/User";
import { PeerOperatingSystemIcon } from "@/modules/peers/PeerOperatingSystemIcon";
import { HorizontalUsersStack } from "@/modules/users/HorizontalUsersStack";

export type PeerGroupSelectorTab =
  | "peers"
  | "groups"
  | "resources"
  | "clusters"
  | "exit-nodes";

const VirtuosoScroller = React.forwardRef<
  HTMLDivElement,
  React.HTMLAttributes<HTMLDivElement>
>((props, ref) => <ScrollAreaViewport ref={ref} {...props} />);
VirtuosoScroller.displayName = "PeerGroupSelectorVirtuosoScroller";

export const getOpeningTab = (params: {
  currentTab: PeerGroupSelectorTab;
  hasResource: boolean;
  resourceType?: "peer" | string;
  hasSelectedCluster: boolean;
  showClusters: boolean;
  showPeers: boolean;
  showResources: boolean;
  hideGroupsTab: boolean;
  tabOrder?: PeerGroupSelectorTab[];
  initialTab?: PeerGroupSelectorTab;
  showExitNodes?: boolean;
}): PeerGroupSelectorTab => {
  const {
    currentTab,
    hasResource,
    resourceType,
    hasSelectedCluster,
    showClusters,
    showPeers,
    showResources,
    hideGroupsTab,
    tabOrder,
    initialTab,
    showExitNodes = false,
  } = params;

  const renderable = (tab: PeerGroupSelectorTab): boolean => {
    if (tabOrder && !tabOrder.includes(tab)) return false;
    if (tab === "groups") return !hideGroupsTab;
    if (tab === "peers") return showPeers;
    if (tab === "resources") return showResources;
    if (tab === "exit-nodes") return showExitNodes;
    return showClusters;
  };

  const defaultTab = (): PeerGroupSelectorTab => {
    if (initialTab) return initialTab;
    if (tabOrder?.[0]) return tabOrder[0];
    if (hideGroupsTab) return showPeers ? "peers" : "resources";
    return "groups";
  };

  if (hasResource) {
    if (resourceType === "peer") return showPeers ? "peers" : defaultTab();
    if (resourceType === "exit_node")
      return showExitNodes ? "exit-nodes" : defaultTab();
    return showResources ? "resources" : defaultTab();
  }
  if (hasSelectedCluster && showClusters) return "clusters";
  if (renderable(currentTab)) return currentTab;
  if (initialTab && renderable(initialTab)) return initialTab;
  return defaultTab();
};

export type ClusterOption = {
  /** Apex domain; also what downstream stores in target_id / proxy_cluster. */
  domain: string;
  /** Human-friendly label; falls back to domain. */
  label?: string;
};

type GroupListRow =
  | { kind: "create"; name: string }
  | { kind: "group"; group: Group };

export const groupsSearchPredicate = (item: Group, query: string) => {
  const lowerCaseQuery = query.toLowerCase();
  if (item.name.toLowerCase().includes(lowerCaseQuery)) return true;
  return item?.id?.toLowerCase().includes(lowerCaseQuery) ?? false;
};

interface MultiSelectProps {
  values: Group[];
  onChange: React.Dispatch<React.SetStateAction<Group[]>>;
  peer?: Peer;
  max?: number;
  disabled?: boolean;
  popoverWidth?: "auto" | number;
  hideAllGroup?: boolean;
  showPeerCount?: boolean;
  disableInlineRemoveGroup?: boolean;
  saveGroupAssignments?: boolean;
  showRoutes?: boolean;
  disabledGroups?: Group[];
  "data-testid"?: string;
  showResourceCounter?: boolean;
  showResources?: boolean;
  showPeers?: boolean;
  showPeerCounter?: boolean;
  hideGroupsTab?: boolean;
  tabOrder?: PeerGroupSelectorTab[];
  // Tab the dropdown opens on; unlike tabOrder it doesn't reorder triggers.
  initialTab?: PeerGroupSelectorTab;
  closeOnSelect?: boolean;
  showClusters?: boolean;
  /** Clusters offered in the Clusters tab. When empty the tab is hidden. */
  clusters?: ClusterOption[];
  selectedCluster?: string;
  onClusterChange?: (cluster?: string) => void;
  resource?: PolicyRuleResource;
  onResourceChange?: (resource?: PolicyRuleResource) => void;
  placeholder?: React.ReactNode | string;
  customTrigger?: React.ReactNode;
  align?: "start" | "end";
  side?: "top" | "bottom";
  users?: User[];
  placeholderForSearch?: string;
  resourceIds?: string[];
  // Limit the Groups tab to these ids (names for draft groups). Also
  // disables inline group creation.
  groupIds?: string[];
  additionalResources?: NetworkResource[];
  // Extra peers alongside the fetched ones (e.g. draft placeholder peers).
  additionalPeers?: Peer[];
  policies?: Policy[];
  // Offers exit nodes as a single destination, in an Exit Nodes tab.
  showExitNodes?: boolean;
  // Exit nodes that don't exist in the API yet (e.g. one being created).
  additionalExitNodes?: Pick<ExitNode, "id" | "name">[];
}
export function PeerGroupSelector({
  onChange,
  values,
  peer = undefined,
  max,
  disabled = false,
  popoverWidth = "auto",
  hideAllGroup = false,
  showPeerCount = false,
  disableInlineRemoveGroup = false,
  saveGroupAssignments = true,
  showRoutes = false,
  disabledGroups,
  "data-testid": dataTestId = "group-selector-dropdown",
  showResourceCounter = true,
  showResources = false,
  showPeers = false,
  showPeerCounter = true,
  hideGroupsTab = false,
  tabOrder,
  initialTab,
  closeOnSelect = false,
  resource,
  onResourceChange,
  placeholder = "Add or select group(s)...",
  customTrigger,
  align = "start",
  side = "bottom",
  users,
  placeholderForSearch = 'Search groups or add new group by pressing "Enter"...',
  resourceIds,
  groupIds,
  additionalResources,
  additionalPeers,
  policies,
  showClusters = false,
  clusters,
  selectedCluster,
  onClusterChange,
  showExitNodes: showExitNodesProp = false,
  additionalExitNodes,
}: Readonly<MultiSelectProps>) {
  // Network resources sit behind the networks permission; callers without
  // it (e.g. agent_network_admin opening the policy modal) get a plain
  // group selector instead of a 403.
  const { permission } = usePermissions();
  // Exit nodes follow their own read permission, like resources above.
  const canReadExitNodes = !!useExitNodePermissions()?.read;
  const showExitNodes = showExitNodesProp && canReadExitNodes;
  const { data: fetchedResources, isLoading: isResourcesLoading } = useFetchApi<
    NetworkResource[]
  >("/networks/resources", false, true, !!permission?.networks?.read);

  const resources = useMemo(() => {
    if (!additionalResources?.length) return fetchedResources;
    const additional = additionalResources.filter(
      (ar) => !fetchedResources?.some((r) => r.id === ar.id),
    );
    return [...(fetchedResources || []), ...additional];
  }, [fetchedResources, additionalResources]);

  const { data: fetchedPeers, isLoading: isPeersLoading } =
    useFetchApi<Peer[]>("/peers");

  // Only fetched where exit nodes can be picked or one is selected.
  const { data: fetchedExitNodes, isLoading: isExitNodesLoading } = useFetchApi<
    ExitNode[]
  >(
    "/exit-nodes",
    false,
    true,
    canReadExitNodes && (showExitNodes || resource?.type === "exit_node"),
  );

  const exitNodes = useMemo(() => {
    const additional = (additionalExitNodes ?? []).filter(
      (en) => !fetchedExitNodes?.some((e) => e.id === en.id),
    );
    return [...(fetchedExitNodes ?? []), ...additional];
  }, [fetchedExitNodes, additionalExitNodes]);

  const peers = useMemo(() => {
    if (!additionalPeers?.length) return fetchedPeers;
    const additional = additionalPeers.filter(
      (ap) => !fetchedPeers?.some((p) => p.id === ap.id),
    );
    return [...(fetchedPeers || []), ...additional];
  }, [fetchedPeers, additionalPeers]);

  const { groups, dropdownOptions, setDropdownOptions, addDropdownOptions } =
    useGroups();

  const searchRef = React.useRef<HTMLInputElement>(null);

  const [inputRef, { width }] = useElementSize<
    HTMLButtonElement | HTMLSpanElement
  >();

  const [open, setOpen] = useState(false);

  const visibleDropdownOptions = useMemo(() => {
    let options = hideAllGroup
      ? dropdownOptions.filter((g) => g.name !== "All")
      : dropdownOptions;
    if (groupIds) {
      options = options.filter((g) => groupIds.includes(g.id ?? g.name));
    }
    return options;
  }, [dropdownOptions, hideAllGroup, groupIds]);

  const sortedDropdownOptions = useSortedDropdownOptions(
    visibleDropdownOptions,
    values,
    open,
  );

  const [filteredGroups, search, setSearch] = useSearch(
    sortedDropdownOptions,
    groupsSearchPredicate,
    { filter: true, debounce: 150 },
  );

  useEffect(() => {
    if (!groups) return;
    const sortedGroups = sortBy([...groups], "name");

    const clientGroups = dropdownOptions.filter(
      (group) => group.keepClientState,
    );
    let uniqueGroups = unionBy(sortedGroups, dropdownOptions, "name");
    uniqueGroups = unionBy(clientGroups, uniqueGroups, "name");

    setDropdownOptions(uniqueGroups);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [groups]);

  const toggleGroupByName = (name: string) => {
    const isSelected = values.find((group) => group.name == name) != undefined;
    if (isSelected) {
      deselectGroup(name);
    } else {
      selectGroup(name);
    }
  };

  const selectGroup = (name: string) => {
    onResourceChange?.(undefined);
    const group = groups?.find((group) => group.name == name);
    const option = dropdownOptions.find((option) => option.name == name);
    const groupPeers: GroupPeer[] | undefined =
      (group?.peers as GroupPeer[]) || [];
    const groupResources: GroupResource[] | undefined =
      (group?.resources as GroupResource[]) || [];

    if (peer) {
      const peerInGroup = groupPeers?.find((p) => p?.id === peer?.id);
      if (!peerInGroup) {
        groupPeers?.push({
          id: peer?.id as string,
          name: peer?.name,
        });
      }
    }

    if (!group && !option) {
      addDropdownOptions([
        { name: name, peers: groupPeers, resources: groupResources },
      ]);
    }

    if (max == 1 && values.length == 1) {
      onChange([
        {
          name: name,
          id: group?.id,
          peers: groupPeers,
          resources: groupResources,
        },
      ]);
    } else {
      onChange((previous) => [
        ...previous,
        {
          name: name,
          id: group?.id,
          peers: groupPeers,
          resources: groupResources,
        },
      ]);
    }

    if (max == 1) setOpen(false);
  };

  const deselectGroup = (name: string) => {
    onChange((previous) => {
      return previous.filter((group) => group.name != name);
    });
  };

  const searchedGroupNotFound = useMemo(() => {
    const isSearching = search.length > 0;
    const groupDoesNotExist =
      dropdownOptions.filter((item) => item.name == trim(search)).length == 0;
    const isAllGroup = search.toLowerCase() == "all";
    return isSearching && groupDoesNotExist && !isAllGroup && !groupIds;
  }, [search, dropdownOptions, groupIds]);

  const groupListRows = useMemo<GroupListRow[]>(() => {
    const rows: GroupListRow[] = [];
    if (searchedGroupNotFound) {
      rows.push({ kind: "create", name: search });
    }
    for (const group of filteredGroups) {
      if (hideAllGroup && group.name === "All") continue;
      rows.push({ kind: "group", group });
    }
    return rows;
  }, [filteredGroups, hideAllGroup, searchedGroupNotFound, search]);

  const getDefaultTab = (): PeerGroupSelectorTab => {
    if (initialTab) return initialTab;
    if (tabOrder?.[0]) return tabOrder[0];
    if (hideGroupsTab) return showPeers ? "peers" : "resources";
    return "groups";
  };

  const [tab, setTab] = useState<PeerGroupSelectorTab>(getDefaultTab);

  const onPeerAssignmentChange = (oldGroup: Group, newGroup: Group) => {
    const filtered = values.filter((group) => group.name !== oldGroup.name);
    const union = unionBy([newGroup], filtered, "name");
    onChange(union);
  };

  useEffect(() => {
    setSearch("");
    setTimeout(() => {
      searchRef.current?.focus();
    }, 0);
  }, [setSearch, tab]);

  const searchPlaceholder = useMemo(() => {
    if (tab === "groups") return placeholderForSearch;
    if (tab === "resources") return "Search resource...";
    if (tab === "peers") return "Search peer by name or ip...";
    if (tab === "clusters") return "Search cluster...";
    if (tab === "exit-nodes") return "Search exit node...";
    return "Search...";
  }, [tab, placeholderForSearch]);

  const filteredClusters = useMemo(() => {
    if (!clusters || clusters.length === 0) return [];
    if (!search) return clusters;
    const q = search.toLowerCase();
    return clusters.filter(
      (c) =>
        c.domain.toLowerCase().includes(q) ||
        c.label?.toLowerCase().includes(q),
    );
  }, [clusters, search]);

  const selectCluster = (cluster?: ClusterOption) => {
    onClusterChange?.(cluster?.domain);
    onChange([]);
    if (closeOnSelect) {
      setOpen(false);
    }
  };

  const selectResource = (resource?: NetworkResource) => {
    onResourceChange?.(
      resource
        ? ({
            id: resource?.id,
            type: resource?.type,
          } as PolicyRuleResource)
        : undefined,
    );
    onChange([]);
    if (closeOnSelect) {
      setOpen(false);
    }
  };

  const selectExitNode = (exitNode: Pick<ExitNode, "id">) => {
    onResourceChange?.({ id: exitNode.id, type: "exit_node" });
    onChange([]);
    if (closeOnSelect) {
      setOpen(false);
    }
  };

  const selectPeer = (peer?: Peer) => {
    if (!peer?.id) return;
    onResourceChange?.({
      id: peer.id,
      type: "peer",
    });
    onChange([]);
    if (closeOnSelect) {
      setOpen(false);
    }
  };

  return (
    <Popover
      open={open}
      onOpenChange={(isOpen) => {
        if (isOpen) {
          setTab(
            getOpeningTab({
              currentTab: tab,
              hasResource: !!resource,
              resourceType: resource?.type,
              hasSelectedCluster: !!selectedCluster,
              showClusters,
              showPeers,
              showResources,
              hideGroupsTab,
              tabOrder,
              initialTab,
              showExitNodes,
            }),
          );
        }
        setOpen(isOpen);
        if (!isOpen && search.length > 0) {
          setTimeout(() => {
            setSearch("");
          }, 200);
        }
      }}
    >
      <PopoverTrigger asChild>
        {customTrigger ? (
          <div ref={inputRef} className={"w-full"}>
            {customTrigger}
          </div>
        ) : (
          <button
            className={cn(
              "min-h-[46px] w-full relative items-center group",
              "border border-neutral-200 dark:border-nb-gray-700 justify-between py-2 px-3",
              "rounded-md bg-white text-sm dark:bg-nb-gray-900/40 flex dark:text-neutral-400/70 text-neutral-500 cursor-pointer enabled:hover:bg-nb-gray-900 enabled:hover:border-nb-gray-600 dark:enabled:hover:bg-nb-gray-900/50 dark:enabled:hover:border-nb-gray-700",
              "disabled:pointer-events-none disabled:opacity-60 transition-all",
            )}
            disabled={disabled}
            data-testid={dataTestId}
            ref={inputRef}
          >
            <div
              className={
                "flex items-center gap-2 border-nb-gray-700 flex-wrap h-full"
              }
            >
              {resource && (
                <ResourceBadge
                  className={"py-[3px]"}
                  resource={
                    resources?.find((r) => r.id === resource.id) ??
                    ({
                      id: resource.id,
                      name: resource.id,
                      type: resource.type,
                    } as NetworkResource)
                  }
                  exitNode={
                    resource.type === "exit_node"
                      ? exitNodes.find((e) => e.id === resource.id) ?? {
                          id: resource.id,
                          name: resource.id,
                        }
                      : undefined
                  }
                  peer={peers?.find((p) => p.id === resource.id)}
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    selectResource();
                  }}
                  showX={true}
                />
              )}
              {selectedCluster && (
                <Badge
                  useHover={true}
                  data-cy={"cluster-badge"}
                  variant={"gray-ghost"}
                  className={"py-[3px] transition-all group whitespace-nowrap"}
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    onClusterChange?.(undefined);
                  }}
                >
                  <ServerIcon size={12} className={"shrink-0"} />
                  <TruncatedText
                    text={
                      (clusters ?? []).find((c) => c.domain === selectedCluster)
                        ?.label ?? selectedCluster
                    }
                    maxChars={20}
                  />
                  <XIcon
                    size={12}
                    className={
                      "cursor-pointer group-hover:text-nb-gray-100 transition-all shrink-0"
                    }
                  />
                </Badge>
              )}
              {values.map((group) => {
                return (
                  <div
                    key={group.name}
                    className={cn(
                      showPeerCount
                        ? "flex gap-x-1 gap-y-2 items-center justify-between w-full"
                        : "",
                    )}
                  >
                    {showPeerCount ? (
                      <GroupBadgeWithEditPeers
                        className={"py-[3px]"}
                        group={group}
                        key={group.name}
                        showNewBadge={true}
                        onPeerAssignmentChange={onPeerAssignmentChange}
                        useSave={saveGroupAssignments}
                      />
                    ) : (
                      <GroupBadge
                        className={"py-[3px]"}
                        group={group}
                        key={group.name}
                        showNewBadge={true}
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          if (disableInlineRemoveGroup) return;
                          if (peer != undefined && group.name == "All") return;
                          toggleGroupByName(group.name);
                        }}
                        showX={
                          peer != undefined
                            ? group.name !== "All"
                            : !disableInlineRemoveGroup
                        }
                      />
                    )}
                  </div>
                );
              })}

              {values.length == 0 && !resource && !selectedCluster && (
                <span className={cn(typeof placeholder === "string" && "pl-1")}>
                  {placeholder}
                </span>
              )}
            </div>

            <div className={"pl-2"} data-testid={`${dataTestId}-open-close`}>
              <ChevronsUpDown
                size={18}
                className={
                  "shrink-0 group-hover:text-nb-gray-300 transition-all"
                }
              />
            </div>
          </button>
        )}
      </PopoverTrigger>
      <PopoverContent
        className="w-full p-0 shadow-sm dark:shadow-nb-gray-950"
        style={{
          width: popoverWidth === "auto" ? width : popoverWidth,
        }}
        align={align}
        side={side}
        sideOffset={10}
      >
        <Command className={"w-full flex"} loop shouldFilter={false}>
          <CommandList className={"w-full"}>
            <div className={"relative"}>
              <CommandInput
                data-testid={`${dataTestId}-search`}
                className={cn(
                  "min-h-[42px] w-full relative",
                  "border-b-0 border-t-0 border-r-0 border-l-0 border-neutral-200 dark:border-nb-gray-700 items-center",
                  "bg-transparent text-sm outline-none focus-visible:outline-none ring-0 focus-visible:ring-0",
                  "dark:placeholder:text-nb-gray-400 font-light placeholder:text-neutral-500 pl-10",
                )}
                ref={searchRef}
                value={search}
                onValueChange={setSearch}
                placeholder={searchPlaceholder}
              />
              <div
                className={
                  "absolute left-0 top-0 h-full flex items-center pl-4"
                }
              >
                <div className={"flex items-center"}>
                  <SearchIcon size={14} />
                </div>
              </div>
              <div
                className={
                  "absolute right-0 top-0 h-full flex items-center pr-4"
                }
              >
                <div
                  className={
                    "flex items-center bg-nb-gray-800 py-1 px-1.5 rounded-[4px] border border-nb-gray-500"
                  }
                >
                  <IconArrowBack size={10} />
                </div>
              </div>
            </div>

            <Tabs
              defaultValue={
                tabOrder?.[0] ??
                (hideGroupsTab ? (showPeers ? "peers" : "resources") : "groups")
              }
              value={tab}
              onValueChange={(v) => setTab(v as PeerGroupSelectorTab)}
            >
              <TabTriggers
                searchRef={searchRef}
                showPeers={showPeers}
                showResources={showResources}
                showClusters={showClusters}
                showExitNodes={showExitNodes}
                hideGroupsTab={hideGroupsTab}
                tabOrder={tabOrder}
              />
              <TabsContent value={"groups"} className={"p-0 my-0"}>
                <CommandGroup>
                  {groupIds && filteredGroups.length === 0 && (
                    <DropdownInfoText className={"mt-5 mb-5 max-w-sm mx-auto"}>
                      {search !== ""
                        ? "There are no groups matching your search. Please try a different search term."
                        : "There are no groups that contain resources yet."}
                    </DropdownInfoText>
                  )}

                  {groupListRows.length > 0 && (
                    <MemoizedScrollArea
                      withoutViewport={true}
                      className={cn(
                        "max-h-[195px] flex flex-col gap-1 py-2",
                        groupListRows.length === 0 && "py-0",
                      )}
                    >
                      <Virtuoso
                        data={groupListRows}
                        overscan={10}
                        defaultItemHeight={36}
                        computeItemKey={(index) =>
                          groupListRows[index].kind === "create"
                            ? `create-${groupListRows[index].name}`
                            : `group-${
                                groupListRows[index].group.id ??
                                groupListRows[index].group.name
                              }`
                        }
                        itemContent={(_index, row) => {
                          if (row.kind === "create") {
                            return (
                              <div className={"px-2"}>
                                <CommandItem
                                  onSelect={() => {
                                    toggleGroupByName(row.name);
                                    searchRef.current?.focus();
                                  }}
                                  value={row.name}
                                  onClick={(e) => e.preventDefault()}
                                >
                                  <Badge
                                    variant={"gray-ghost"}
                                    className={"h-7"}
                                  >
                                    <FolderGit2
                                      size={12}
                                      className={"shrink-0"}
                                    />
                                    {row.name}
                                  </Badge>
                                  <div
                                    className={
                                      "text-neutral-500 dark:text-nb-gray-300"
                                    }
                                  >
                                    Add this group by pressing{" "}
                                    <span className={"font-bold text-netbird"}>
                                      {"'Enter'"}
                                    </span>
                                  </div>
                                </CommandItem>
                              </div>
                            );
                          }

                          const option = row.group;
                          const isSelected =
                            values.find((group) => group.name == option.name) !=
                            undefined;
                          const isDisabled = disabledGroups
                            ? disabledGroups?.findIndex(
                                (g) => g.id === option.id,
                              ) !== -1
                            : false;

                          return (
                            <FullTooltip
                              content={
                                <div className={"text-xs max-w-xs"}>
                                  This group is already part of the routing peer
                                  and can not be used for the access control
                                  groups.
                                </div>
                              }
                              disabled={!isDisabled}
                              className={"w-full block"}
                            >
                              <div className={"px-2"}>
                                <CommandItem
                                  value={option.name + option.id}
                                  disabled={isDisabled}
                                  onSelect={() => {
                                    if (
                                      peer != undefined &&
                                      option.name == "All"
                                    )
                                      return;
                                    if (isDisabled) return;
                                    toggleGroupByName(option.name);
                                    searchRef.current?.focus();
                                  }}
                                  className={cn(isDisabled && "opacity-40")}
                                  onClick={(e) => e.preventDefault()}
                                >
                                  <div className={"flex items-center gap-2"}>
                                    <GroupBadge
                                      group={option}
                                      showNewBadge={true}
                                      className={"h-7"}
                                    />
                                  </div>

                                  <div className={"flex items-center gap-4"}>
                                    {option?.id && showRoutes && (
                                      <AccessControlGroupCount
                                        group_id={option.id}
                                      />
                                    )}

                                    {showResourceCounter && (
                                      <ResourcesCounter group={option} />
                                    )}

                                    {policies && (
                                      <PolicyCounter
                                        group={option}
                                        policies={policies}
                                      />
                                    )}

                                    <div className={"flex gap-4 items-center"}>
                                      {!users ? (
                                        showPeerCounter && (
                                          <PeerCounter
                                            group={option}
                                            showResourceCounter={
                                              showResourceCounter
                                            }
                                          />
                                        )
                                      ) : (
                                        <UsersCounter
                                          group={option}
                                          users={users}
                                          selected={isSelected}
                                        />
                                      )}
                                      <Checkbox checked={isSelected} />
                                    </div>
                                  </div>
                                </CommandItem>
                              </div>
                            </FullTooltip>
                          );
                        }}
                        components={{ Scroller: VirtuosoScroller }}
                        style={{
                          height: Math.min(groupListRows.length * 36, 195),
                        }}
                      />
                    </MemoizedScrollArea>
                  )}
                </CommandGroup>
              </TabsContent>
              {showResources && (
                <TabsContent value={"resources"} className={"p-0 my-0"}>
                  <ResourcesList
                    search={search}
                    resources={
                      resourceIds
                        ? resources?.filter((r) => resourceIds.includes(r.id))
                        : resources
                    }
                    isLoading={isResourcesLoading}
                    value={resource}
                    onChange={selectResource}
                  />
                </TabsContent>
              )}
              {showPeers && (
                <TabsContent value={"peers"} className={"p-0 my-0"}>
                  <PeersList
                    search={search}
                    peers={peers}
                    isLoading={isPeersLoading}
                    value={resource}
                    onChange={selectPeer}
                  />
                </TabsContent>
              )}
              {showExitNodes && (
                <TabsContent value={"exit-nodes"} className={"p-0 my-0"}>
                  <ExitNodesList
                    search={search}
                    exitNodes={exitNodes}
                    isLoading={isExitNodesLoading}
                    value={resource}
                    onChange={selectExitNode}
                  />
                </TabsContent>
              )}
              {showClusters && (
                <TabsContent value={"clusters"} className={"p-0 my-0"}>
                  <ClustersList
                    clusters={filteredClusters}
                    value={selectedCluster}
                    onChange={selectCluster}
                  />
                </TabsContent>
              )}
            </Tabs>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

const TabTriggers = ({
  searchRef,
  showResources = false,
  showPeers = false,
  showClusters = false,
  showExitNodes = false,
  hideGroupsTab = false,
  tabOrder,
}: {
  searchRef: React.MutableRefObject<HTMLInputElement | null>;
  showResources?: boolean;
  showPeers?: boolean;
  showClusters?: boolean;
  showExitNodes?: boolean;
  hideGroupsTab?: boolean;
  tabOrder?: PeerGroupSelectorTab[];
}) => {
  const tabCount =
    (!hideGroupsTab ? 1 : 0) +
    (showResources ? 1 : 0) +
    (showPeers ? 1 : 0) +
    (showClusters ? 1 : 0) +
    (showExitNodes ? 1 : 0);
  if (tabCount <= 1) return null;

  const groupsTab = !hideGroupsTab && (
    <TabsTrigger
      key="groups"
      value={"groups"}
      className={"text-[.8rem] font-normal"}
      onClick={() => searchRef.current?.focus()}
    >
      <FolderGit2
        className={
          "text-nb-gray-500 group-data-[state=active]/trigger:text-netbird transition-all"
        }
        size={14}
      />
      Groups
    </TabsTrigger>
  );

  const resourcesTab = showResources && (
    <TabsTrigger
      key="resources"
      value={"resources"}
      className={"text-[.8rem] font-normal"}
      onClick={() => searchRef.current?.focus()}
    >
      <Layers3Icon
        className={
          "text-nb-gray-500 group-data-[state=active]/trigger:text-netbird transition-all"
        }
        size={14}
      />
      Resources
    </TabsTrigger>
  );

  const peersTab = showPeers && (
    <TabsTrigger
      key="peers"
      value={"peers"}
      className={"text-[.8rem] font-normal"}
      onClick={() => searchRef.current?.focus()}
    >
      <MonitorSmartphoneIcon
        className={
          "text-nb-gray-500 group-data-[state=active]/trigger:text-netbird transition-all"
        }
        size={14}
      />
      Peers
    </TabsTrigger>
  );

  const clustersTab = showClusters && (
    <TabsTrigger
      key="clusters"
      value={"clusters"}
      className={"text-[.8rem] font-normal"}
      onClick={() => searchRef.current?.focus()}
    >
      <ServerIcon
        className={
          "text-nb-gray-500 group-data-[state=active]/trigger:text-netbird transition-all"
        }
        size={14}
      />
      Proxy Clusters
    </TabsTrigger>
  );

  const exitNodesTab = showExitNodes && (
    <TabsTrigger
      key="exit-nodes"
      value={"exit-nodes"}
      className={"text-[.8rem] font-normal"}
      onClick={() => searchRef.current?.focus()}
    >
      <IconDirectionSign
        className={
          "text-nb-gray-500 group-data-[state=active]/trigger:text-netbird transition-all"
        }
        size={14}
      />
      Exit Nodes
    </TabsTrigger>
  );

  const tabMap: Record<PeerGroupSelectorTab, React.ReactNode> = {
    groups: groupsTab,
    peers: peersTab,
    resources: resourcesTab,
    clusters: clustersTab,
    "exit-nodes": exitNodesTab,
  };

  if (tabOrder) {
    return (
      <TabsList justify={"start"} className={"px-3"}>
        {tabOrder.map((tab) => tabMap[tab])}
      </TabsList>
    );
  }

  return (
    <TabsList justify={"start"} className={"px-3"}>
      {groupsTab}
      {resourcesTab}
      {peersTab}
      {exitNodesTab}
      {clustersTab}
    </TabsList>
  );
};

const UsersCounter = ({
  group,
  users,
  selected,
}: {
  group: Group;
  users: User[];
  selected: boolean;
}) => {
  const usersOfGroup =
    users?.filter((user) => user.auto_groups.includes(group.id as string)) ||
    [];

  if (usersOfGroup.length === 0)
    return (
      <span
        className={"group-hover/user-stack:text-nb-gray-200 text-nb-gray-300"}
      >
        0 User(s)
      </span>
    );

  return (
    <HorizontalUsersStack
      users={usersOfGroup}
      max={3}
      avatarClassName={cn(
        "border-nb-gray-920",
        "bg-nb-gray-800 group-hover/user-stack:bg-nb-gray-700",
        "group-hover/command-item:border-nb-gray-910",
      )}
    />
  );
};

const PeerCounter = ({
  group,
  showResourceCounter,
}: {
  group: Group;
  showResourceCounter?: boolean;
}) => {
  const peerCount = group.peers?.length ?? group?.peers_count ?? 0;
  const resourcesCount = group?.resources_count ?? 0;
  const hidePeerCounter =
    showResourceCounter && peerCount === 0 && resourcesCount > 0;

  return (
    <div
      className={cn(
        "text-neutral-500 dark:text-nb-gray-300 font-medium flex items-center gap-2",
        hidePeerCounter && "hidden",
      )}
    >
      <MonitorSmartphoneIcon size={14} className={"shrink-0"} />
      {peerCount} Peer(s)
    </div>
  );
};

const ResourcesCounter = ({ group }: { group: Group }) => {
  return group?.resources_count && group.resources_count > 0 ? (
    <div
      className={
        "text-nb-gray-300 font-medium flex items-center gap-2 transition-all"
      }
    >
      <Layers3 size={14} className={"shrink-0"} />
      {group.resources_count} Resource(s)
    </div>
  ) : null;
};

const PolicyCounter = ({
  group,
  policies,
}: {
  group: Group;
  policies: Policy[];
}) => {
  const count = useMemo(() => {
    if (!group.id) return 0;
    return policies.filter((policy) => {
      const destinations = policy.rules?.[0]?.destinations as
        | (Group | string)[]
        | undefined;
      return destinations?.some((d) =>
        typeof d === "string" ? d === group.id : d.id === group.id,
      );
    }).length;
  }, [group.id, policies]);

  if (count === 0) return null;

  return (
    <div
      className={
        "text-nb-gray-300 font-medium flex items-center gap-2 transition-all"
      }
    >
      <ShieldCheck size={14} className={"shrink-0"} />
      {count} {count === 1 ? "Policy" : "Policies"}
    </div>
  );
};

const resourcesSearchPredicate = (item: NetworkResource, query: string) => {
  const lowerCaseQuery = query.toLowerCase();
  if (item.name.toLowerCase().includes(lowerCaseQuery)) return true;
  return item.address.toLowerCase().includes(lowerCaseQuery);
};

const ResourcesList = ({
  search,
  resources,
  isLoading,
  value,
  onChange,
}: {
  search: string;
  resources?: NetworkResource[];
  isLoading: boolean;
  value?: PolicyRuleResource;
  onChange: (resource: NetworkResource) => void;
}) => {
  const [filteredItems, _, setSearch] = useSearch(
    resources || [],
    resourcesSearchPredicate,
    { filter: true, debounce: 150 },
  );

  useEffect(() => {
    setSearch(search);
  }, [search, setSearch]);

  if (isLoading) {
    return (
      <div className={"max-h-[195px] flex flex-col gap-1 py-2 px-2"}>
        <Skeleton height={42} className={"rounded-md"} />
        <Skeleton height={42} className={"rounded-md"} />
        <Skeleton height={42} className={"rounded-md"} />
        <Skeleton height={42} className={"rounded-md"} />
      </div>
    );
  }

  if (search != "" && filteredItems.length == 0) {
    return (
      <DropdownInfoText className={"mt-5 max-w-sm mx-auto"}>
        There are no resources matching your search. Please try a different
        search term.
      </DropdownInfoText>
    );
  }

  if (search == "" && filteredItems.length == 0) {
    return (
      <DropdownInfoText className={"mt-5 max-w-sm mx-auto"}>
        There are no resources available yet. <br />
        Go to <InlineLink href={"/networks"}>Networks</InlineLink> to add some
        resources.
      </DropdownInfoText>
    );
  }

  return (
    <Radio defaultValue={value?.id} name={"resource"} value={value?.id}>
      <VirtualScrollAreaList
        items={filteredItems}
        onSelect={onChange}
        estimatedItemHeight={42}
        itemClassName={"dark:aria-selected:bg-nb-gray-800/20"}
        renderItem={(res) => {
          return (
            <Fragment key={res.id}>
              <div className={"flex items-center gap-2"}>
                <Badge
                  useHover={true}
                  data-testid={"group-badge"}
                  variant={"gray-ghost"}
                  className={cn("transition-all group whitespace-nowrap h-7")}
                  onClick={(e) => {
                    e.preventDefault();
                  }}
                >
                  {/* Draft resources without an address have no type yet. */}
                  {(res.type === "host" || !res.type) && (
                    <WorkflowIcon size={12} className={"shrink-0"} />
                  )}
                  {res.type === "domain" && (
                    <GlobeIcon size={12} className={"shrink-0"} />
                  )}
                  {res.type === "subnet" && (
                    <NetworkIcon size={12} className={"shrink-0"} />
                  )}

                  <TextWithTooltip text={res?.name || ""} maxChars={20} />
                </Badge>
              </div>

              <div className={"flex items-center gap-5"}>
                <div
                  className={
                    "text-neutral-500 dark:text-nb-gray-300 font-medium flex items-center gap-2"
                  }
                >
                  {res.address}
                  <RadioItem value={res.id} />
                </div>
              </div>
            </Fragment>
          );
        }}
      />
    </Radio>
  );
};

const exitNodesSearchPredicate = (
  item: Pick<ExitNode, "name">,
  query: string,
) => item.name.toLowerCase().includes(query.toLowerCase());

const ExitNodesList = ({
  search,
  exitNodes,
  isLoading,
  value,
  onChange,
}: {
  search: string;
  exitNodes: Pick<ExitNode, "id" | "name">[];
  isLoading: boolean;
  value?: PolicyRuleResource;
  onChange: (exitNode: Pick<ExitNode, "id" | "name">) => void;
}) => {
  const [filteredItems, _, setSearch] = useSearch(
    exitNodes,
    exitNodesSearchPredicate,
    { filter: true, debounce: 150 },
  );

  useEffect(() => {
    setSearch(search);
  }, [search, setSearch]);

  if (isLoading) {
    return (
      <div className={"max-h-[195px] flex flex-col gap-1 py-2 px-2"}>
        <Skeleton height={42} className={"rounded-md"} />
        <Skeleton height={42} className={"rounded-md"} />
      </div>
    );
  }

  if (search != "" && filteredItems.length == 0) {
    return (
      <DropdownInfoText className={"mt-5 max-w-sm mx-auto"}>
        There are no exit nodes matching your search. Please try a different
        search term.
      </DropdownInfoText>
    );
  }

  if (search == "" && filteredItems.length == 0) {
    return (
      <DropdownInfoText className={"mt-5 max-w-sm mx-auto"}>
        There are no exit nodes available yet. <br />
        Go to <InlineLink href={"/exit-nodes"}>Exit Nodes</InlineLink> to add
        one.
      </DropdownInfoText>
    );
  }

  const selected = value?.type === "exit_node" ? value.id : undefined;

  return (
    <Radio defaultValue={selected} name={"exit-node"} value={selected}>
      <VirtualScrollAreaList
        items={filteredItems}
        onSelect={onChange}
        estimatedItemHeight={42}
        itemClassName={"dark:aria-selected:bg-nb-gray-800/20"}
        renderItem={(exitNode) => (
          <Fragment key={exitNode.id}>
            <div className={"flex items-center gap-2"}>
              <Badge
                useHover={true}
                data-testid={"exit-node-badge"}
                variant={"gray-ghost"}
                className={cn("transition-all group whitespace-nowrap h-7")}
                onClick={(e) => {
                  e.preventDefault();
                }}
              >
                <IconDirectionSign size={12} className={"shrink-0"} />
                <TextWithTooltip text={exitNode.name} maxChars={20} />
              </Badge>
            </div>
            <div className={"flex items-center gap-5"}>
              <div
                className={
                  "text-neutral-500 dark:text-nb-gray-300 font-medium flex items-center gap-2 font-mono text-[11px]"
                }
              >
                0.0.0.0/0
                <RadioItem value={exitNode.id} />
              </div>
            </div>
          </Fragment>
        )}
      />
    </Radio>
  );
};

const ClustersList = ({
  clusters,
  value,
  onChange,
}: {
  clusters: ClusterOption[];
  value?: string;
  onChange: (cluster?: ClusterOption) => void;
}) => {
  if (clusters.length === 0) {
    return (
      <DropdownInfoText className={"mt-5 max-w-sm mx-auto"}>
        No proxy clusters available. Go to{" "}
        <InlineLink href={"/reverse-proxy/custom-domains"}>
          Custom Domains
        </InlineLink>{" "}
        to configure one that supports private services.
      </DropdownInfoText>
    );
  }

  return (
    <Radio defaultValue={value} name={"cluster"} value={value}>
      <ScrollArea className={"max-h-[195px] flex flex-col gap-1 py-2 px-2"}>
        {clusters.map((c) => (
          <CommandItem
            key={c.domain}
            value={c.domain}
            onSelect={() => onChange(c)}
            onClick={(e) => e.preventDefault()}
          >
            <div className={"flex items-center gap-2"}>
              <Badge
                useHover={false}
                variant={"gray-ghost"}
                className={cn(
                  "transition-all group whitespace-nowrap h-7 px-2",
                )}
                onClick={(e) => {
                  e.preventDefault();
                }}
              >
                <ServerIcon size={12} className={"shrink-0"} />
                <TextWithTooltip text={c.label ?? c.domain} maxChars={32} />
              </Badge>
            </div>
            <div
              className={
                "text-neutral-500 dark:text-nb-gray-300 font-medium flex items-center gap-2"
              }
            >
              {c.label && c.label !== c.domain ? c.domain : null}
              <RadioItem value={c.domain} />
            </div>
          </CommandItem>
        ))}
      </ScrollArea>
    </Radio>
  );
};

const peersSearchPredicate = (item: Peer, query: string) => {
  const lowerCaseQuery = query.toLowerCase();
  if (item.name.toLowerCase().includes(lowerCaseQuery)) return true;
  if (item.ip.toLowerCase().includes(lowerCaseQuery)) return true;
  return item.ipv6?.toLowerCase().includes(lowerCaseQuery) ?? false;
};

const PeersList = ({
  search,
  peers,
  isLoading,
  value,
  onChange,
}: {
  search: string;
  peers?: Peer[];
  isLoading: boolean;
  value?: PolicyRuleResource;
  onChange: (peer: Peer) => void;
}) => {
  const [filteredItems, _, setSearch] = useSearch(
    peers || [],
    peersSearchPredicate,
    { filter: true, debounce: 150 },
  );

  useEffect(() => {
    setSearch(search);
  }, [search, setSearch]);

  if (isLoading) {
    return (
      <div className={"max-h-[195px] flex flex-col gap-1 py-2 px-2"}>
        <Skeleton height={42} className={"rounded-md"} />
        <Skeleton height={42} className={"rounded-md"} />
        <Skeleton height={42} className={"rounded-md"} />
        <Skeleton height={42} className={"rounded-md"} />
      </div>
    );
  }

  if (search != "" && filteredItems.length == 0) {
    return (
      <DropdownInfoText className={"mt-5 max-w-sm mx-auto"}>
        There are no peers matching your search. Please try a different search
        term.
      </DropdownInfoText>
    );
  }

  if (search == "" && filteredItems.length == 0) {
    return (
      <DropdownInfoText className={"mt-5 max-w-sm mx-auto"}>
        There are no peers available yet. <br />
        Go to <InlineLink href={"/peers"}>Peers</InlineLink> to add some peers.
      </DropdownInfoText>
    );
  }

  return (
    <Radio defaultValue={value?.id} name={"peer"} value={value?.id}>
      <VirtualScrollAreaList
        items={filteredItems}
        onSelect={onChange}
        estimatedItemHeight={42}
        itemClassName={"dark:aria-selected:bg-nb-gray-800/20"}
        renderItem={(res) => {
          if (!res?.id) return;

          return (
            <Fragment key={res.id}>
              <div className={"flex items-center gap-2"}>
                <Badge
                  useHover={false}
                  data-testid={"group-badge"}
                  variant={"gray-ghost"}
                  className={cn(
                    "transition-all group whitespace-nowrap h-7 px-2",
                  )}
                  onClick={(e) => {
                    e.preventDefault();
                  }}
                >
                  <PeerOperatingSystemIcon os={res.os} />
                  <TruncatedText text={res?.name || ""} maxWidth={"270px"} />
                </Badge>
              </div>

              <div className={"flex items-center gap-5"}>
                <div
                  className={
                    "text-neutral-500 dark:text-nb-gray-300 font-medium flex items-center gap-2"
                  }
                >
                  {res.ip}
                  <RadioItem value={res.id} />
                </div>
              </div>
            </Fragment>
          );
        }}
      />
    </Radio>
  );
};
