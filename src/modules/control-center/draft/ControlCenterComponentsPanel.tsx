import { DropdownInput } from "@components/DropdownInput";
import FullTooltip from "@components/FullTooltip";
import { MemoizedScrollArea, ScrollAreaViewport } from "@components/ScrollArea";
import { GroupBadgeIcon } from "@components/ui/GroupBadgeIcon";
import { SmallBadge } from "@components/ui/SmallBadge";
import { IconDirectionSign } from "@tabler/icons-react";
import TruncatedText from "@components/ui/TruncatedText";
import useFetchApi from "@utils/api";
import { cn } from "@utils/helpers";
import { useReactFlow, XYPosition } from "@xyflow/react";
import { motion } from "framer-motion";
import {
  BotIcon,
  FolderGit2,
  GripVerticalIcon,
  LucideIcon,
  MonitorSmartphoneIcon,
  NetworkIcon,
  ServerIcon,
  ShieldIcon,
  SparklesIcon,
  TextSearchIcon,
  WorkflowIcon,
} from "lucide-react";
import * as React from "react";
import {
  forwardRef,
  PropsWithChildren,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Virtuoso, VirtuosoHandle } from "react-virtuoso";
import AgentNetworkIcon from "@/assets/icons/AgentNetworkIcon";
import { useTranslations } from "@/i18n/LocaleProvider";
import type { englishTranslations } from "@/i18n/translate";
import { Group } from "@/interfaces/Group";
import { Network, NetworkResource } from "@/interfaces/Network";
import { Peer } from "@/interfaces/Peer";
import { Policy } from "@/interfaces/Policy";
import { useAccount } from "@/modules/account/useAccount";
import AIProviderLogo from "@/modules/agent-network/AIProviderLogo";
import { useAIProviders } from "@/modules/agent-network/AIProvidersProvider";
import type {
  AgentPolicy,
  AIProvider,
} from "@/modules/agent-network/data/mockData";
import { useAgentNetworkMode } from "@/modules/agent-network/useAgentNetworkMode";
import { useCanvasUI } from "@/modules/control-center/contexts/ControlCenterContext";
import { useControlCenterPolicy } from "@/modules/control-center/contexts/ControlCenterPolicyModals";
import {
  OnDropAction,
  useDragAndDrop,
  useDragAndDropPosition,
} from "@/modules/control-center/contexts/DragAndDropProvider";
import { useControlCenterData } from "@/modules/control-center/hooks/useControlCenterData";
import {
  buildExitNodeNodeData,
  exitNodeNodeId,
} from "@/modules/control-center/hooks/views/types";
import { applyExitNodeChanges } from "@/modules/control-center/utils/exit-node-draft";
import { isExitNodePolicy } from "@/modules/exit-nodes/exitNodeHelpers";
import { useExitNodePermissions } from "@/modules/exit-nodes/useExitNodePermissions";
import { useDraftChangeset } from "@/modules/control-center/draft/DraftChangesetContext";
import { useDraftMode } from "@/modules/control-center/draft/DraftModeContext";
import { useControlCenterShortcuts } from "@/modules/control-center/hooks/useControlCenterShortcuts";
import { useDraftEntityDrop } from "@/modules/control-center/hooks/useDraftEntityDrop";
import {
  getNodeGroup,
  isGroupNode,
  isNewGroup,
  useDraftGroupActions,
} from "@/modules/control-center/hooks/useDraftGroupActions";
import { useDraftNodeCreation } from "@/modules/control-center/hooks/useDraftNodeCreation";
import { DeviceCard } from "@/modules/control-center/nodes/DeviceCard";
import { PeerPlaceholderKind } from "@/modules/control-center/nodes/PeerNode";
import {
  getDraftResource,
  getGroupCountLabel,
  getIpPlaceholderFromRange,
  getPlaceholderPeer,
  getPolicyProtocolAndPortText,
  useStructuralNodes,
} from "@/modules/control-center/utils/helpers";
import { NodeType } from "@/modules/control-center/utils/nodes";

type BlankKind = "group" | "network" | "resource";

type PeerTemplate = {
  key: PeerPlaceholderKind;
  label: string;
  description: string;
  icon: LucideIcon;
};

const PEER_TEMPLATES: (t: typeof englishTranslations) => PeerTemplate[] = (
  t,
) => [
  {
    key: "server",
    label: t("controlCenter.server"),
    description: t("controlCenter.installOnAServerOrVM"),
    icon: ServerIcon,
  },
  {
    key: "agent",
    label: t("controlCenter.agent"),
    description: t("controlCenter.addAnAutomatedOrHeadlessPeer"),
    icon: BotIcon,
  },
];

const BLANK_TEMPLATES: (t: typeof englishTranslations) => {
  kind: BlankKind;
  label: string;
  description: string;
  icon: LucideIcon;
}[] = (t) => [
  {
    kind: "group",
    label: t("common.group"),
    description: t("controlCenter.groupPeersAndResourcesTogether"),
    icon: FolderGit2,
  },
  {
    kind: "network",
    label: t("common.network"),
    description: t("controlCenter.giveAccessToAPrivateNetwork"),
    icon: NetworkIcon,
  },
  {
    kind: "resource",
    label: t("common.resource"),
    description: t("controlCenter.aHostSubnetOrDomainInANetwork"),
    icon: WorkflowIcon,
  },
];

type GhostData = {
  html: string;
  width: number;
  offsetX: number;
  offsetY: number;
  initialX: number;
  initialY: number;
};

const VirtuosoScroller = forwardRef<
  HTMLDivElement,
  React.HTMLAttributes<HTMLDivElement>
>((props, ref) => <ScrollAreaViewport ref={ref} {...props} />);
VirtuosoScroller.displayName = "VirtuosoScroller";

type FlatRow =
  | { key: string; kind: "heading"; title: string }
  | { key: string; kind: "row"; node: React.ReactNode };

type PanelCategory =
  | "peers"
  | "policies"
  | "groups"
  | "resources"
  | "exit-nodes"
  | "agent-network";

const CATEGORIES: (t: typeof englishTranslations) => {
  id: PanelCategory;
  label: string;
  icon: React.ComponentType<{ size?: number; className?: string }>;
}[] = (t) => [
  { id: "peers", label: t("common.peers"), icon: MonitorSmartphoneIcon },
  { id: "policies", label: t("common.policies"), icon: ShieldIcon },
  { id: "groups", label: t("common.groups"), icon: FolderGit2 },
  {
    id: "resources",
    label: t("controlCenter.networksResources"),
    icon: NetworkIcon,
  },
  {
    id: "exit-nodes",
    label: t("routes.exitNodes"),
    icon: IconDirectionSign,
  },
  {
    id: "agent-network",
    label: t("common.agentNetwork"),
    icon: AgentNetworkIcon,
  },
];

export const ControlCenterComponentsPanel = () => {
  const {
    isDraft,
    componentsPanelOpen,
    setComponentsPanelOpen,
    setResourceEditor,
    drillDownNetworkNodeId,
  } = useDraftMode();

  // A fresh closure here would defeat PanelContent's memo.
  const onClose = useCallback(
    () => setComponentsPanelOpen(false),
    [setComponentsPanelOpen],
  );

  return (
    <PanelContent
      open={isDraft && componentsPanelOpen}
      onClose={onClose}
      setResourceEditor={setResourceEditor}
      drillDownNetworkNodeId={drillDownNetworkNodeId}
    />
  );
};

const PanelContent = React.memo(
  ({
    open,
    onClose,
    setResourceEditor,
    drillDownNetworkNodeId,
  }: {
    open: boolean;
    onClose: () => void;
    // A prop, not useDraftMode: this component is always mounted.
    setResourceEditor: ReturnType<typeof useDraftMode>["setResourceEditor"];
    drillDownNetworkNodeId: string | null;
  }) => {
    const t = useTranslations();
    const drilled = !!drillDownNetworkNodeId;
    const [search, setSearch] = useState("");
    const [category, setCategory] = useState<PanelCategory>("peers");
    const { enabled: agentNetworkEnabled } = useAgentNetworkMode();
    const categories = useMemo(
      () =>
        CATEGORIES(t).filter(
          (c) => c.id !== "agent-network" || agentNetworkEnabled,
        ),
      [t, agentNetworkEnabled],
    );
    // Filters compare the trimmed term so a whitespace-only search is a no-op.
    const query = search.trim();
    const isSearching = query.length > 0;
    const searchRef = useRef<HTMLInputElement>(null);
    const panelRef = useRef<HTMLDivElement>(null);
    const listRef = useRef<VirtuosoHandle>(null);

    // Virtuoso keeps its scroll offset across data swaps; a remount key blinked.
    React.useEffect(() => {
      listRef.current?.scrollTo({ top: 0 });
    }, [category, isSearching]);

    // The panel only hides, so a still-focused input keeps eating canvas shortcuts.
    React.useEffect(() => {
      if (open) {
        searchRef.current?.focus();
        return;
      }
      setSearch("");
      if (panelRef.current?.contains(document.activeElement)) {
        (document.activeElement as HTMLElement).blur();
      }
    }, [open]);

    useControlCenterShortcuts({ Escape: onClose }, open);
    const { onDragStart, isDragging } = useDragAndDrop();
    const [ghostData, setGhostData] = useState<GhostData>();
    const {
      addPeerPlaceholder,
      addBlankNode: addBlankPlaceholderNode,
      addBlankPolicy,
      addBlankAgentPolicy,
      placeProviderNode,
      placeAgentPolicyNode,
      placeExitNodeNode,
    } = useDraftNodeCreation();
    const { data: networks } = useFetchApi<Network[]>("/networks");
    const { data: resources } = useFetchApi<NetworkResource[]>(
      "/networks/resources",
    );
    const { data: policies } = useFetchApi<Policy[]>("/policies");
    const { changes } = useDraftChangeset();
    const { providers: agentProviders, policies: agentPolicies } =
      useAIProviders();
    // The draft's exit nodes: pending edits applied, draft-created ones in.
    const { exitNodes: liveExitNodes } = useControlCenterData();
    const exitNodePermission = useExitNodePermissions();
    const exitNodes = useMemo(
      () => applyExitNodeChanges(liveExitNodes, changes),
      [liveExitNodes, changes],
    );

    const handlePeerTemplateDragStart = useCallback(
      (event: React.PointerEvent<HTMLDivElement>, tpl: PeerTemplate) => {
        const el = event.currentTarget;
        const rect = el.getBoundingClientRect();
        setGhostData({
          html: el.outerHTML,
          width: rect.width,
          offsetX: event.clientX - rect.left,
          offsetY: event.clientY - rect.top,
          initialX: event.clientX,
          initialY: event.clientY,
        });
        onDragStart(event, ({ position }) => {
          addPeerPlaceholder(tpl.key, position);
          setGhostData(undefined);
          onClose();
        });
      },
      [onDragStart, addPeerPlaceholder, onClose],
    );

    const { addNewGroup } = useDraftGroupActions();
    const { groupUserCounts } = useCanvasUI();
    const { openProviderWizard, setAgentSourceGroup, openExitNodeWizard } =
      useControlCenterPolicy();
    const {
      dropExistingPeer,
      dropExistingGroup,
      dropExistingResource,
      dropExistingNetwork,
      dropExistingPolicy: handleExistingPolicyDrop,
    } = useDraftEntityDrop();

    const handlePolicyDragStart = useCallback(
      (event: React.PointerEvent<HTMLDivElement>, policy?: Policy) => {
        const el = event.currentTarget;
        const rect = el.getBoundingClientRect();
        setGhostData({
          html: el.outerHTML,
          width: rect.width,
          offsetX: event.clientX - rect.left,
          offsetY: event.clientY - rect.top,
          initialX: event.clientX,
          initialY: event.clientY,
        });
        onDragStart(event, ({ position }) => {
          if (policy) handleExistingPolicyDrop(policy, position);
          else addBlankPolicy(position);
          setGhostData(undefined);
          onClose();
        });
      },
      [onDragStart, handleExistingPolicyDrop, addBlankPolicy, onClose],
    );

    const handleAgentDragStart = useCallback(
      (
        event: React.PointerEvent<HTMLDivElement>,
        drop: (position?: XYPosition) => void,
      ) => {
        const el = event.currentTarget;
        const rect = el.getBoundingClientRect();
        setGhostData({
          html: el.outerHTML,
          width: rect.width,
          offsetX: event.clientX - rect.left,
          offsetY: event.clientY - rect.top,
          initialX: event.clientX,
          initialY: event.clientY,
        });
        onDragStart(event, ({ position }) => {
          drop(position);
          setGhostData(undefined);
          onClose();
        });
      },
      [onDragStart, onClose],
    );

    const addBlankNode = useCallback(
      (kind: BlankKind, position?: XYPosition, targetNodeId?: string) => {
        if (kind === "group") {
          const pos = position
            ? { x: position.x - 100, y: position.y - 30 }
            : { x: 0, y: 0 };
          addNewGroup(pos);
          return;
        }
        // A resource needs an address, so its card is only created on modal save.
        if (kind === "resource") {
          const targetFrame = drilled
            ? drillDownNetworkNodeId
            : targetNodeId?.startsWith("network-")
            ? targetNodeId
            : undefined;
          if (targetFrame) {
            setResourceEditor({ createInNetworkNodeId: targetFrame });
          } else {
            setResourceEditor({ createStandaloneAt: position ?? null });
          }
          return;
        }
        addBlankPlaceholderNode(kind, position);
      },
      [
        addBlankPlaceholderNode,
        setResourceEditor,
        addNewGroup,
        drilled,
        drillDownNetworkNodeId,
      ],
    );

    const handleBlankDragStart = useCallback(
      (event: React.PointerEvent<HTMLDivElement>, kind: BlankKind) => {
        const el = event.currentTarget;
        const rect = el.getBoundingClientRect();
        setGhostData({
          html: el.outerHTML,
          width: rect.width,
          offsetX: event.clientX - rect.left,
          offsetY: event.clientY - rect.top,
          initialX: event.clientX,
          initialY: event.clientY,
        });
        onDragStart(
          event,
          ({ position, targetNodeId }) => {
            addBlankNode(kind, position, targetNodeId);
            setGhostData(undefined);
            onClose();
          },
          {
            canDropIntoFrame: kind === "resource",
            // The editor modal opens instead, so never zoom on click-to-place.
            skipClickReveal: kind === "resource",
          },
        );
      },
      [onDragStart, addBlankNode, onClose],
    );

    const reactFlow = useReactFlow();

    const addGroupToAgentPolicy = useCallback(
      (policyNodeId: string, group: Group) => {
        if (!group.id) return false;
        const node = reactFlow.getNodes().find((n) => n.id === policyNodeId);
        const nodeData = node?.data as { id?: string; policy?: AgentPolicy };
        const policy =
          nodeData?.policy ?? agentPolicies?.find((p) => p.id === nodeData?.id);
        if (!policy) return false;
        if (policy.sourceGroups.includes(group.id)) return true;
        setAgentSourceGroup(policy, group.id);
        return true;
      },
      [reactFlow, agentPolicies, setAgentSourceGroup],
    );

    const addNode = useCallback(
      (
        type: NodeType,
        data: Peer | Group | NetworkResource | Network,
        position?: XYPosition,
      ) => {
        if (type === NodeType.NetworkNode) {
          dropExistingNetwork(data as Network, position);
        } else if (type === NodeType.PeerNode) {
          dropExistingPeer(data as Peer, position);
        } else if (type === NodeType.GroupNode) {
          dropExistingGroup(data, position);
        } else if (type === NodeType.ResourceNode) {
          dropExistingResource(data as NetworkResource, position);
        }
      },
      [
        dropExistingNetwork,
        dropExistingPeer,
        dropExistingGroup,
        dropExistingResource,
      ],
    );

    const createDropHandler = useCallback(
      (
        type: NodeType,
        data: Peer | Group | NetworkResource | Network,
      ): OnDropAction => {
        return ({ position, targetNodeId }) => {
          const droppedOnAgentPolicy =
            type === NodeType.GroupNode &&
            targetNodeId?.startsWith("agent-policy-") &&
            addGroupToAgentPolicy(targetNodeId, data as Group);
          if (!droppedOnAgentPolicy) addNode(type, data, position);
          setGhostData(undefined);
          onClose();
        };
      },
      [addNode, addGroupToAgentPolicy, onClose],
    );

    const handleDragStart = useCallback(
      (
        event: React.PointerEvent<HTMLDivElement>,
        type: NodeType,
        data: Peer | Group | NetworkResource | Network,
      ) => {
        const el = event.currentTarget;
        const rect = el.getBoundingClientRect();
        setGhostData({
          html: el.outerHTML,
          width: rect.width,
          offsetX: event.clientX - rect.left,
          offsetY: event.clientY - rect.top,
          initialX: event.clientX,
          initialY: event.clientY,
        });
        onDragStart(event, createDropHandler(type, data));
      },
      [onDragStart, createDropHandler],
    );

    const { data: peers } = useFetchApi<Peer[]>("/peers");
    const { data: groups } = useFetchApi<Group[]>("/groups");

    // Structural only: position updates would re-render this list every drag tick.
    const canvasNodes = useStructuralNodes({ enabled: open });
    const account = useAccount();
    const canvasNodeIds = useMemo(
      () => new Set(canvasNodes.map((n) => n.id)),
      [canvasNodes],
    );

    // A resource folded into a group's frame row has no node but is still
    // on-canvas, so a second drop must be blocked.
    const foldedResourceIds = useMemo(() => {
      const groupIds = new Set<string>();
      canvasNodes.forEach((n) => {
        if (n.type !== "resourceGroupNode") return;
        const gid = (n.data as { group?: { id?: string } })?.group?.id;
        if (gid) groupIds.add(gid);
      });
      const ids = new Set<string>();
      if (groupIds.size === 0) return ids;
      (resources ?? []).forEach((r) => {
        const inFolded = ((r.groups ?? []) as (Group | string)[]).some((g) =>
          groupIds.has(typeof g === "string" ? g : g?.id ?? ""),
        );
        if (inFolded && r.id) ids.add(r.id);
      });
      return ids;
    }, [canvasNodes, resources]);

    // Entities marked for deletion can't be re-added: they'd vanish on deploy.
    const pendingDeleteIds = useMemo(() => {
      const ids = {
        group: new Set<string>(),
        policy: new Set<string>(),
        network: new Set<string>(),
        resource: new Set<string>(),
        provider: new Set<string>(),
        agentPolicy: new Set<string>(),
        exitNode: new Set<string>(),
      };
      changes.forEach((c) => {
        if (c.type === "delete-group") ids.group.add(c.groupId);
        else if (c.type === "delete-policy") ids.policy.add(c.policyId);
        else if (c.type === "delete-provider") ids.provider.add(c.providerId);
        else if (c.type === "delete-exit-node") ids.exitNode.add(c.exitNodeId);
        else if (c.type === "delete-agent-policy")
          ids.agentPolicy.add(c.agentPolicyId);
        else if (c.type === "delete-resource") ids.resource.add(c.resourceId);
        else if (c.type === "delete-network") {
          ids.network.add(c.networkId);
          // The server cascades a network delete to its resources.
          networks
            ?.find((n) => n.id === c.networkId)
            ?.resources?.forEach((rid) => ids.resource.add(rid));
        }
      });
      return ids;
    }, [changes, networks]);

    // A category word reveals the whole matching section, not just name matches.
    const categoryMatch = useCallback(
      (keywords: string[]) => {
        const s = query.toLowerCase();
        if (!s) return false;
        return keywords.some((k) => k.includes(s) || s.includes(k));
      },
      [query],
    );
    const peersCategory = categoryMatch(["peer", "peers", "device", "devices"]);
    const resourcesCategory = categoryMatch([
      "resource",
      "resources",
      "network",
      "networks",
    ]);
    const groupsCategory = categoryMatch(["group", "groups"]);
    const networksCategory = categoryMatch(["network", "networks"]);
    const policiesCategory = categoryMatch(["policy", "policies", "access"]);

    const filteredPeers = useMemo(() => {
      if (!peers) return [];
      if (!query || peersCategory) return peers;
      const lower = query.toLowerCase();
      return peers.filter(
        (p) =>
          p.name?.toLowerCase().includes(lower) ||
          p.ip?.toLowerCase().includes(lower) ||
          p.hostname?.toLowerCase().includes(lower),
      );
    }, [peers, query, peersCategory]);

    const filteredResources = useMemo(() => {
      if (!resources) return [];
      let list = resources;
      if (drilled) {
        if (drillDownNetworkNodeId!.startsWith("network-new-")) return [];
        const realId = drillDownNetworkNodeId!.replace("network-", "");
        const ids = new Set(
          networks?.find((n) => String(n.id) === realId)?.resources ?? [],
        );
        list = resources.filter((r) => r.id && ids.has(r.id));
      }
      if (!query || resourcesCategory) return list;
      const lower = query.toLowerCase();
      return list.filter(
        (r) =>
          r.name?.toLowerCase().includes(lower) ||
          r.address?.toLowerCase().includes(lower),
      );
    }, [
      resources,
      query,
      resourcesCategory,
      drilled,
      drillDownNetworkNodeId,
      networks,
    ]);

    const filteredGroups = useMemo(() => {
      if (!groups) return [];
      if (!query || groupsCategory) return groups;
      const lower = query.toLowerCase();
      return groups.filter((g) => g.name?.toLowerCase().includes(lower));
    }, [groups, query, groupsCategory]);

    const exitNodesCategory = categoryMatch([
      "exit",
      "exit node",
      "exit nodes",
      "egress",
      "internet",
    ]);
    // Deleted ones too: they show with a Deleted badge, like providers.
    const filteredExitNodes = useMemo(() => {
      const all = [
        ...exitNodes,
        ...(liveExitNodes ?? []).filter((n) =>
          pendingDeleteIds.exitNode.has(n.id),
        ),
      ];
      if (!query || exitNodesCategory) return all;
      const lower = query.toLowerCase();
      return all.filter(
        (n) =>
          n.name.toLowerCase().includes(lower) ||
          n.description?.toLowerCase().includes(lower),
      );
    }, [exitNodes, liveExitNodes, pendingDeleteIds, query, exitNodesCategory]);

    const agentNetworkCategory = categoryMatch([
      "agent",
      "agents",
      "provider",
      "providers",
      "ai",
      "llm",
    ]);

    const filteredProviders = useMemo(() => {
      if (!agentProviders) return [];
      if (!query || agentNetworkCategory) return agentProviders;
      const lower = query.toLowerCase();
      return agentProviders.filter(
        (p) =>
          p.name?.toLowerCase().includes(lower) ||
          p.providerId?.toLowerCase().includes(lower),
      );
    }, [agentProviders, query, agentNetworkCategory]);

    const filteredAgentPolicies = useMemo(() => {
      if (!agentPolicies) return [];
      if (!query || agentNetworkCategory) return agentPolicies;
      const lower = query.toLowerCase();
      return agentPolicies.filter((p) => p.name?.toLowerCase().includes(lower));
    }, [agentPolicies, query, agentNetworkCategory]);

    const filteredPolicies = useMemo(() => {
      if (!policies) return [];
      if (!query || policiesCategory) return policies;
      const lower = query.toLowerCase();
      return policies.filter((p) => p.name?.toLowerCase().includes(lower));
    }, [policies, query, policiesCategory]);

    const draftGroups = useMemo(() => {
      const seen = new Set<string>();
      const result: { nodeId: string; group: Group }[] = [];
      canvasNodes.forEach((n) => {
        const group = getNodeGroup(n);
        if (!isGroupNode(n) || !group || !isNewGroup(group)) return;
        if (seen.has(group.name)) return;
        seen.add(group.name);
        result.push({ nodeId: n.id, group });
      });
      if (!query || groupsCategory) return result;
      const lower = query.toLowerCase();
      return result.filter((r) => r.group.name.toLowerCase().includes(lower));
    }, [canvasNodes, query, groupsCategory]);

    const draftResources = useMemo(() => {
      const result: { nodeId: string; resource: NetworkResource }[] = [];
      canvasNodes.forEach((n) => {
        const resource = getDraftResource(n);
        if (!resource) return;
        if (drilled) {
          const dn = (
            n.data as {
              draftNetwork?: { networkId?: string; networkClientId?: string };
            }
          )?.draftNetwork;
          if (
            `network-${dn?.networkClientId ?? dn?.networkId ?? ""}` !==
            drillDownNetworkNodeId
          )
            return;
        }
        result.push({ nodeId: n.id, resource });
      });
      if (!query || resourcesCategory) return result;
      const lower = query.toLowerCase();
      return result.filter((r) =>
        r.resource.name.toLowerCase().includes(lower),
      );
    }, [
      canvasNodes,
      query,
      resourcesCategory,
      drilled,
      drillDownNetworkNodeId,
    ]);

    const draftPeers = useMemo(() => {
      const result: { nodeId: string; peer: Peer }[] = [];
      canvasNodes.forEach((n) => {
        const peer = getPlaceholderPeer(n);
        if (peer) result.push({ nodeId: n.id, peer });
      });
      if (!query || peersCategory) return result;
      const lower = query.toLowerCase();
      return result.filter((r) => r.peer.name.toLowerCase().includes(lower));
    }, [canvasNodes, query, peersCategory]);

    const draftPolicies = useMemo(() => {
      const seen = new Set<string>();
      const result: { nodeId: string; policy: Policy }[] = [];
      canvasNodes.forEach((n) => {
        if (n.type !== "policyNode") return;
        const policy = (n.data as { policy?: Policy })?.policy;
        if (!policy?.id || !String(policy.id).startsWith("new-")) return;
        if (seen.has(policy.id)) return;
        seen.add(policy.id);
        result.push({ nodeId: n.id, policy });
      });
      if (!query || policiesCategory) return result;
      const lower = query.toLowerCase();
      return result.filter((r) =>
        (r.policy.name ?? "").toLowerCase().includes(lower),
      );
    }, [canvasNodes, query, policiesCategory]);

    const filteredNetworks = useMemo(() => {
      // No other network is addable while drilled into one.
      if (!networks || drilled) return [];
      if (!query || resourcesCategory) return networks;
      const lower = query.toLowerCase();
      return networks.filter((n) => n.name.toLowerCase().includes(lower));
    }, [networks, query, resourcesCategory, drilled]);

    const draftNetworks = useMemo(() => {
      if (drilled) return [];
      const result: {
        nodeId: string;
        name: string;
        resourceCount: number;
      }[] = [];
      canvasNodes.forEach((n) => {
        if (!n.id.startsWith("network-new-")) return;
        const name = (n.data as { network?: { name?: string } })?.network?.name;
        if (!name) return;
        result.push({
          nodeId: n.id,
          name,
          resourceCount: canvasNodes.filter(
            (c) => c.parentId === n.id && c.id.startsWith("resource-"),
          ).length,
        });
      });
      if (!query || resourcesCategory) return result;
      const lower = query.toLowerCase();
      return result.filter((r) => r.name.toLowerCase().includes(lower));
    }, [canvasNodes, query, resourcesCategory, drilled]);

    const matchesSearch = useCallback(
      (label: string) =>
        !query || label.toLowerCase().includes(query.toLowerCase()),
      [query],
    );
    const filteredPeerTemplates = useMemo(
      () =>
        PEER_TEMPLATES(t).filter(
          (t) => peersCategory || matchesSearch(t.label),
        ),
      [t, matchesSearch, peersCategory],
    );
    const groupTemplates = useMemo(
      () =>
        BLANK_TEMPLATES(t).filter(
          (t) =>
            t.kind === "group" && (groupsCategory || matchesSearch(t.label)),
        ),
      [t, matchesSearch, groupsCategory],
    );
    const resourceTemplates = useMemo(
      () =>
        BLANK_TEMPLATES(t).filter(
          (t) =>
            (t.kind === "resource" &&
              (resourcesCategory || matchesSearch(t.label))) ||
            (!drilled &&
              t.kind === "network" &&
              (networksCategory || matchesSearch(t.label))),
        ),
      [t, matchesSearch, resourcesCategory, networksCategory, drilled],
    );
    const showPolicyTemplate =
      policiesCategory || matchesSearch(t("common.policy"));
    const showExitNodeTemplate =
      !!exitNodePermission?.create &&
      (exitNodesCategory || matchesSearch(t("routes.exitNodes")));
    const showAgentProviderTemplate =
      agentNetworkCategory || matchesSearch(t("common.provider"));
    const showAgentPolicyTemplate =
      agentNetworkCategory || matchesSearch(t("controlCenter.agentPolicyTitle"));

    const buildPeerTemplateRows = () =>
      filteredPeerTemplates.map((tpl) => (
        <TemplateItem
          key={tpl.key}
          icon={tpl.icon}
          label={tpl.label}
          description={tpl.description}
          onPointerDown={(e) => handlePeerTemplateDragStart(e, tpl)}
          data-testid={`cc-template-peer-${tpl.key}`}
        />
      ));

    const buildPolicyTemplateRows = () =>
      showPolicyTemplate
        ? [
            <TemplateItem
              key={"policy-template"}
              icon={ShieldIcon}
              label={t("common.policy")}
              description={t(
                "controlCenter.controlAccessBetweenSourcesAndDestinations",
              )}
              onPointerDown={(e) => handlePolicyDragStart(e)}
              data-testid={"cc-template-policy"}
            />,
          ]
        : [];

    const buildGroupTemplateRows = () =>
      groupTemplates.map((tpl) => (
        <TemplateItem
          key={tpl.kind}
          icon={tpl.icon}
          label={tpl.label}
          description={tpl.description}
          onPointerDown={(e) => handleBlankDragStart(e, tpl.kind)}
          data-testid={`cc-template-${tpl.kind}`}
        />
      ));

    const buildResourceTemplateRows = () =>
      resourceTemplates.map((tpl) => (
        <TemplateItem
          key={tpl.kind}
          icon={tpl.icon}
          label={tpl.label}
          description={tpl.description}
          onPointerDown={(e) => handleBlankDragStart(e, tpl.kind)}
          data-testid={`cc-template-${tpl.kind}`}
        />
      ));

    const buildPeerRows = () =>
      filteredPeers.map((peer) => {
        const onCanvas = canvasNodeIds.has(`peer-${peer.id}`);
        return (
          <PanelListItem
            key={peer.id}
            disabled={onCanvas}
            onCanvas={onCanvas}
            onPointerDown={(e) => handleDragStart(e, NodeType.PeerNode, peer)}
            data-testid={`cc-panel-peer-${peer.id}`}
          >
            <DeviceCard device={peer} size="small" className="flex-1" />
          </PanelListItem>
        );
      });

    const buildDraftPeerRows = () =>
      draftPeers.map(({ nodeId, peer }) => (
        <PanelListItem key={nodeId} disabled onCanvas>
          <DeviceCard
            // The real IP is only assigned on install.
            device={{
              ...peer,
              ip: getIpPlaceholderFromRange(account?.settings?.network_range),
            }}
            size="small"
            className="flex-1"
            badge={<SmallBadge />}
          />
        </PanelListItem>
      ));

    const buildDraftPolicyRows = () =>
      draftPolicies.map(({ nodeId, policy }) => {
        const protocolLabel = getPolicyProtocolAndPortText(policy);
        return (
          <PanelListItem key={nodeId} disabled onCanvas>
            <div className="flex items-center gap-2 flex-1 min-w-0 pl-2 py-0.5">
              <div
                className={
                  "h-8 w-8 bg-nb-gray-850 rounded-md flex items-center justify-center shrink-0 text-nb-gray-300"
                }
              >
                <ShieldIcon size={14} />
              </div>
              <div className={"flex flex-col gap-0.5 leading-tight min-w-0"}>
                <span
                  className={
                    "text-xs text-nb-gray-100 flex items-center gap-2 min-w-0"
                  }
                >
                  <TruncatedText
                    text={policy.name ?? t("common.policy")}
                    maxWidth={"150px"}
                    hideTooltip={true}
                  />
                  <SmallBadge />
                </span>
                <span className={"text-[0.72rem] text-nb-gray-400 truncate"}>
                  {protocolLabel || "All"}
                </span>
              </div>
            </div>
          </PanelListItem>
        );
      });

    const buildDraftNetworkRows = () =>
      draftNetworks.map(({ nodeId, name, resourceCount }) => (
        <PanelListItem key={nodeId} disabled onCanvas>
          <div className="flex items-center gap-2 flex-1 min-w-0 pl-2 py-0.5">
            <div
              className={
                "h-8 w-8 bg-nb-gray-850 rounded-md flex items-center justify-center shrink-0 text-nb-gray-300"
              }
            >
              <NetworkIcon size={14} />
            </div>
            <div className={"flex flex-col gap-0.5 leading-tight min-w-0"}>
              <span
                className={
                  "text-xs text-nb-gray-100 flex items-center gap-2 min-w-0"
                }
              >
                <TruncatedText
                  text={name}
                  maxWidth={"150px"}
                  hideTooltip={true}
                />
                <SmallBadge />
              </span>
              <span className={"text-[0.72rem] text-nb-gray-400 truncate"}>
                {resourceCount
                  ? t("controlCenter.resourceCount", {
                      count: resourceCount ?? 0,
                    })
                  : t("controlCenter.noResources")}
              </span>
            </div>
          </div>
        </PanelListItem>
      ));

    const buildNetworkRows = () =>
      filteredNetworks.map((network) => {
        const onCanvas = canvasNodeIds.has(`network-${network.id}`);
        const pendingDelete = pendingDeleteIds.network.has(network.id ?? "");
        return (
          <PanelListItem
            key={network.id}
            disabled={onCanvas || pendingDelete}
            onCanvas={onCanvas}
            onPointerDown={(e) =>
              handleDragStart(e, NodeType.NetworkNode, network)
            }
            data-testid={`cc-panel-network-${network.id}`}
          >
            <div className="flex items-center gap-2 flex-1 min-w-0 pl-2 py-0.5">
              <div
                className={
                  "h-8 w-8 bg-nb-gray-850 rounded-md flex items-center justify-center shrink-0 text-nb-gray-300"
                }
              >
                <NetworkIcon size={14} />
              </div>
              <div className={"flex flex-col gap-0.5 leading-tight min-w-0"}>
                <span
                  className={
                    "text-xs text-nb-gray-100 flex items-center gap-2 min-w-0"
                  }
                >
                  <TruncatedText
                    text={network.name}
                    maxWidth={"150px"}
                    hideTooltip={true}
                  />
                  {pendingDelete && <DeletedBadge />}
                </span>
                <span className={"text-[0.72rem] text-nb-gray-400 truncate"}>
                  {network.resources?.length
                    ? t("controlCenter.resourceCount", {
                        count: network.resources.length ?? 0,
                      })
                    : t("controlCenter.noResources")}
                </span>
              </div>
            </div>
          </PanelListItem>
        );
      });

    const buildResourceRows = () =>
      filteredResources.map((resource) => {
        const onCanvas =
          canvasNodeIds.has(`resource-${resource.id}`) ||
          foldedResourceIds.has(resource.id ?? "");
        const network = networks?.find(
          (n) => n.resources?.some((r) => r === resource.id),
        );
        const displayResource = network
          ? { ...resource, name: `${resource.name} - ${network.name}` }
          : resource;
        const pendingDelete = pendingDeleteIds.resource.has(resource.id ?? "");
        return (
          <PanelListItem
            key={resource.id}
            disabled={onCanvas || pendingDelete}
            onCanvas={onCanvas}
            onPointerDown={(e) =>
              handleDragStart(e, NodeType.ResourceNode, resource)
            }
            data-testid={`cc-panel-resource-${resource.id}`}
          >
            <DeviceCard
              resource={displayResource}
              size="small"
              className="flex-1"
              badge={pendingDelete ? <DeletedBadge /> : undefined}
            />
          </PanelListItem>
        );
      });

    const buildDraftResourceRows = () =>
      draftResources.map(({ nodeId, resource }) => (
        <PanelListItem key={nodeId} disabled onCanvas>
          <DeviceCard
            resource={resource}
            size="small"
            className="flex-1"
            badge={<SmallBadge />}
          />
        </PanelListItem>
      ));

    const buildDraftGroupRows = () =>
      draftGroups.map(({ nodeId, group }) => (
        <PanelListItem key={nodeId} disabled onCanvas>
          <div className="flex items-center gap-2 flex-1 min-w-0 pl-2 py-0.5">
            <div
              className={
                "h-8 w-8 bg-nb-gray-850 rounded-md flex items-center justify-center shrink-0 text-nb-gray-300"
              }
            >
              <GroupBadgeIcon size={14} />
            </div>
            <div className={"flex flex-col gap-0.5 leading-tight min-w-0"}>
              <span
                className={
                  "text-xs text-nb-gray-100 flex items-center gap-2 min-w-0"
                }
              >
                <TruncatedText
                  text={group.name}
                  maxWidth={"150px"}
                  hideTooltip={true}
                />
                <SmallBadge />
              </span>
              <span className={"text-[0.72rem] text-nb-gray-400"}>
                {getGroupCountLabel(
                  group,
                  groupUserCounts.get(group.id ?? group.name),
                  t,
                )}
              </span>
            </div>
          </div>
        </PanelListItem>
      ));

    const buildGroupRows = () =>
      filteredGroups.map((group) => {
        const pendingDelete = pendingDeleteIds.group.has(group.id ?? "");
        const onCanvas = canvasNodeIds.has(`group-${group.id}`);
        return (
          <PanelListItem
            key={group.id}
            disabled={onCanvas || pendingDelete}
            onCanvas={onCanvas}
            onPointerDown={(e) => handleDragStart(e, NodeType.GroupNode, group)}
            data-testid={`cc-panel-group-${group.id}`}
          >
            <div className="flex items-center gap-2 flex-1 min-w-0 pl-2 py-0.5">
              <div
                className={
                  "h-8 w-8 bg-nb-gray-850 rounded-md flex items-center justify-center shrink-0 text-nb-gray-300"
                }
              >
                <GroupBadgeIcon id={group.id} issued={group.issued} size={14} />
              </div>
              <div className={"flex flex-col gap-0.5 leading-tight min-w-0"}>
                <span
                  className={
                    "text-xs text-nb-gray-100 flex items-center gap-2 min-w-0"
                  }
                >
                  <TruncatedText
                    text={group.name}
                    maxWidth={"150px"}
                    hideTooltip={true}
                  />
                  {pendingDelete && <DeletedBadge />}
                </span>
                <span className={"text-[0.72rem] text-nb-gray-400"}>
                  {getGroupCountLabel(
                    group,
                    groupUserCounts.get(group.id ?? group.name),
                    t,
                  )}
                </span>
              </div>
            </div>
          </PanelListItem>
        );
      });

    // Filtered like every other template row, so they can join the search results.
    const buildAgentTemplateRows = () => [
      ...(showAgentProviderTemplate
        ? [
            <TemplateItem
              key={"agent-provider-template"}
              icon={SparklesIcon}
              label={t("common.provider")}
              description={t("controlCenter.connectAnAIProviderOrGateway")}
              onPointerDown={(e) =>
                handleAgentDragStart(e, (position) =>
                  openProviderWizard(position),
                )
              }
              data-testid={"cc-template-agent-provider"}
            />,
          ]
        : []),
      ...(showAgentPolicyTemplate
        ? [
            <TemplateItem
              key={"agent-policy-template"}
              icon={ShieldIcon}
              label={t("controlCenter.agentPolicyTitle")}
              description={t("controlCenter.authorizeGroupsToReachProviders")}
              onPointerDown={(e) =>
                handleAgentDragStart(e, (position) =>
                  addBlankAgentPolicy(position),
                )
              }
              data-testid={"cc-template-agent-policy"}
            />,
          ]
        : []),
    ];

    const buildProviderRows = () =>
      filteredProviders.map((provider: AIProvider) => {
        const onCanvas = canvasNodeIds.has(`provider-${provider.id}`);
        const pendingDelete = pendingDeleteIds.provider.has(provider.id);
        return (
          <PanelListItem
            key={provider.id}
            disabled={onCanvas || pendingDelete}
            onCanvas={onCanvas}
            onPointerDown={(e) =>
              handleAgentDragStart(e, (position) =>
                placeProviderNode(provider, position),
              )
            }
            data-testid={`cc-panel-provider-${provider.id}`}
          >
            <div className="flex items-center gap-2 flex-1 min-w-0 pl-2 py-0.5">
              <div
                className={
                  "h-8 w-8 bg-nb-gray-850 rounded-md flex items-center justify-center shrink-0"
                }
              >
                <AIProviderLogo providerId={provider.providerId} size={14} />
              </div>
              <div className={"flex flex-col gap-0.5 leading-tight min-w-0"}>
                <span
                  className={
                    "text-xs text-nb-gray-100 flex items-center gap-2 min-w-0"
                  }
                >
                  <TruncatedText
                    text={provider.name}
                    maxWidth={"150px"}
                    hideTooltip={true}
                  />
                  {pendingDelete && <DeletedBadge />}
                </span>
                <span className={"text-[0.72rem] text-nb-gray-400 truncate"}>
                  {provider.upstreamUrl || provider.providerId}
                </span>
              </div>
            </div>
          </PanelListItem>
        );
      });

    const buildExitNodeTemplateRows = () =>
      showExitNodeTemplate
        ? [
            <TemplateItem
              key={"exit-node-template"}
              icon={IconDirectionSign}
              label={t("common.exitNode")}
              description={t("controlCenter.exitNodeTemplateDescription")}
              onPointerDown={(e) =>
                handleAgentDragStart(e, (position) =>
                  openExitNodeWizard(position),
                )
              }
              data-testid={"cc-template-exit-node"}
            />,
          ]
        : [];

    // Dropping an existing exit node brings the policies pointing at it, so
    // the card arrives with what it's used for.
    const dropExitNode = (exitNodeId: string, position?: XYPosition) => {
      placeExitNodeNode(
        buildExitNodeNodeData(exitNodeId, exitNodes, peers),
        position,
      );
      (policies ?? [])
        .filter((p) => isExitNodePolicy(p, exitNodeId))
        .filter((p) => !canvasNodeIds.has(`policy-${p.id}`))
        .forEach((p) => handleExistingPolicyDrop(p));
    };

    const buildExitNodeRows = () =>
      filteredExitNodes.map((exitNode) => {
        const onCanvas = canvasNodeIds.has(exitNodeNodeId(exitNode.id));
        const pendingDelete = pendingDeleteIds.exitNode.has(exitNode.id);
        const activePeers = exitNode.peers.filter((p) => p.enabled).length;
        return (
          <PanelListItem
            key={exitNode.id}
            disabled={onCanvas || pendingDelete}
            onCanvas={onCanvas}
            onPointerDown={(e) =>
              handleAgentDragStart(e, (position) =>
                dropExitNode(exitNode.id, position),
              )
            }
            data-testid={`cc-panel-exit-node-${exitNode.id}`}
          >
            <div className="flex items-center gap-2 flex-1 min-w-0 pl-2 py-0.5">
              <div
                className={
                  "h-8 w-8 bg-nb-gray-850 rounded-md flex items-center justify-center shrink-0"
                }
              >
                <IconDirectionSign size={14} className={"text-yellow-400"} />
              </div>
              <div className={"flex flex-col gap-0.5 leading-tight min-w-0"}>
                <span
                  className={
                    "text-xs text-nb-gray-100 flex items-center gap-2 min-w-0"
                  }
                >
                  <TruncatedText
                    text={exitNode.name}
                    maxWidth={"150px"}
                    hideTooltip={true}
                  />
                  {exitNode.id.startsWith("new-") && <SmallBadge />}
                  {pendingDelete && <DeletedBadge />}
                </span>
                <span className={"text-[0.72rem] text-nb-gray-400 truncate"}>
                  {activePeers} of {exitNode.peers.length} peer
                  {exitNode.peers.length !== 1 ? "s" : ""} active
                </span>
              </div>
            </div>
          </PanelListItem>
        );
      });

    const buildAgentPolicyRows = () =>
      filteredAgentPolicies.map((policy: AgentPolicy) => {
        const onCanvas = canvasNodeIds.has(`agent-policy-${policy.id}`);
        const pendingDelete = pendingDeleteIds.agentPolicy.has(policy.id);
        return (
          <PanelListItem
            key={policy.id}
            disabled={onCanvas || pendingDelete}
            onCanvas={onCanvas}
            onPointerDown={(e) =>
              handleAgentDragStart(e, (position) =>
                placeAgentPolicyNode(policy, position),
              )
            }
            data-testid={`cc-panel-agent-policy-${policy.id}`}
          >
            <div className="flex items-center gap-2 flex-1 min-w-0 pl-2 py-0.5">
              <div
                className={
                  "h-8 w-8 bg-nb-gray-850 rounded-md flex items-center justify-center shrink-0 text-nb-gray-300"
                }
              >
                <ShieldIcon size={14} />
              </div>
              <div className={"flex flex-col gap-0.5 leading-tight min-w-0"}>
                <span
                  className={
                    "text-xs text-nb-gray-100 flex items-center gap-2 min-w-0"
                  }
                >
                  <TruncatedText
                    text={policy.name}
                    maxWidth={"150px"}
                    hideTooltip={true}
                  />
                  {pendingDelete && <DeletedBadge />}
                </span>
                <span className={"text-[0.72rem] text-nb-gray-400 truncate"}>
                  {t("controlCenter.agentPolicyCounts", {
                    groups: policy.sourceGroups.length,
                    providers: policy.destinationProviderIds.length,
                  })}
                </span>
              </div>
            </div>
          </PanelListItem>
        );
      });

    const buildPolicyRows = () =>
      filteredPolicies.map((policy) => {
        const protocolLabel = getPolicyProtocolAndPortText(policy);
        const onCanvas = canvasNodeIds.has(`policy-${policy.id}`);
        const pendingDelete = pendingDeleteIds.policy.has(policy.id ?? "");
        return (
          <PanelListItem
            key={policy.id}
            disabled={onCanvas || pendingDelete}
            onCanvas={onCanvas}
            onPointerDown={(e) => handlePolicyDragStart(e, policy)}
            data-testid={`cc-panel-policy-${policy.id}`}
          >
            <div className="flex items-center gap-2 flex-1 min-w-0 pl-2 py-0.5">
              <div
                className={
                  "h-8 w-8 bg-nb-gray-850 rounded-md flex items-center justify-center shrink-0 text-nb-gray-300"
                }
              >
                <ShieldIcon size={14} />
              </div>
              <div className={"flex flex-col gap-0.5 leading-tight min-w-0"}>
                <span
                  className={
                    "text-xs text-nb-gray-100 flex items-center gap-2 min-w-0"
                  }
                >
                  <TruncatedText
                    text={policy.name}
                    maxWidth={"150px"}
                    hideTooltip={true}
                  />
                  {pendingDelete && <DeletedBadge />}
                </span>
                <span className={"text-[0.72rem] text-nb-gray-400 truncate"}>
                  {protocolLabel || "All"}
                </span>
              </div>
            </div>
          </PanelListItem>
        );
      });

    // Rows build lazily so opening the panel doesn't render every entity list.
    const sections: { title?: string; rows: React.ReactNode[] }[] = !open
      ? []
      : (isSearching
          ? [
              {
                title: t("controlCenter.addNew"),
                rows: [
                  ...buildPeerTemplateRows(),
                  ...buildPolicyTemplateRows(),
                  ...buildGroupTemplateRows(),
                  ...buildResourceTemplateRows(),
                  ...buildExitNodeTemplateRows(),
                  ...(agentNetworkEnabled ? buildAgentTemplateRows() : []),
                ],
              },
              {
                title: t("common.peers"),
                rows: [...buildDraftPeerRows(), ...buildPeerRows()],
              },
              {
                title: t("common.policies"),
                rows: [...buildDraftPolicyRows(), ...buildPolicyRows()],
              },
              {
                title: t("common.groups"),
                rows: [...buildDraftGroupRows(), ...buildGroupRows()],
              },
              {
                title: t("common.networks"),
                rows: [...buildDraftNetworkRows(), ...buildNetworkRows()],
              },
              {
                title: t("common.resources"),
                rows: [...buildDraftResourceRows(), ...buildResourceRows()],
              },
              { title: "Exit Nodes", rows: buildExitNodeRows() },
              // The category tab is not reachable from a search, so its rows
              // have to be offered here or a provider can't be searched for.
              ...(agentNetworkEnabled
                ? [
                    { title: t("common.providers"), rows: buildProviderRows() },
                    {
                      title: t("common.agentPolicies"),
                      rows: buildAgentPolicyRows(),
                    },
                  ]
                : []),
            ]
          : category === "peers"
          ? [
              {
                title: t("controlCenter.addNew"),
                rows: buildPeerTemplateRows(),
              },
              {
                title: t("controlCenter.existingPeers"),
                rows: [...buildDraftPeerRows(), ...buildPeerRows()],
              },
            ]
          : category === "policies"
          ? [
              {
                title: t("controlCenter.addNew"),
                rows: buildPolicyTemplateRows(),
              },
              {
                title: t("controlCenter.existingPolicies"),
                rows: [...buildDraftPolicyRows(), ...buildPolicyRows()],
              },
            ]
          : category === "exit-nodes"
          ? [
              { title: "Add New", rows: buildExitNodeTemplateRows() },
              { title: "Existing Exit Nodes", rows: buildExitNodeRows() },
            ]
          : category === "agent-network" && agentNetworkEnabled
          ? [
              {
                title: t("controlCenter.addNew"),
                rows: buildAgentTemplateRows(),
              },
              {
                title: t("controlCenter.existingProviders"),
                rows: buildProviderRows(),
              },
              {
                title: t("controlCenter.existingAgentPolicies"),
                rows: buildAgentPolicyRows(),
              },
            ]
          : category === "groups"
          ? [
              {
                title: t("controlCenter.addNew"),
                rows: buildGroupTemplateRows(),
              },
              {
                title: t("controlCenter.existingGroups"),
                rows: [...buildDraftGroupRows(), ...buildGroupRows()],
              },
            ]
          : [
              {
                title: t("controlCenter.addNew"),
                rows: buildResourceTemplateRows(),
              },
              {
                title: t("controlCenter.existingNetworks"),
                rows: [...buildDraftNetworkRows(), ...buildNetworkRows()],
              },
              {
                title: t("controlCenter.existingResources"),
                rows: [...buildDraftResourceRows(), ...buildResourceRows()],
              },
            ]
        ).filter((sec) => sec.rows.length > 0);

    const flatRows: FlatRow[] = sections.flatMap((section, si) => [
      ...(section.title
        ? [
            {
              key: `heading-${section.title}`,
              kind: "heading" as const,
              title: section.title,
            },
          ]
        : []),
      ...section.rows.map((node, ri) => ({
        key: `${section.title ?? si}-${
          (React.isValidElement(node) && node.key) || ri
        }`,
        kind: "row" as const,
        node,
      })),
    ]);

    return (
      <>
        {isDragging && ghostData && <DragGhost ghost={ghostData} />}
        <motion.div
          ref={panelRef}
          initial={false}
          animate={
            open
              ? { x: "-50%", y: 0, opacity: 1 }
              : { x: "-50%", y: 14, opacity: 0 }
          }
          transition={{ duration: 0.1, ease: "easeOut" }}
          // The global Escape shortcut stays quiet while focus is in the panel.
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              e.stopPropagation();
              onClose();
            }
          }}
          className={cn(
            !open && "pointer-events-none invisible",
            // Must stay above the group panel (z-20).
            "absolute bottom-[80px] left-1/2 z-30",
            "w-[480px] max-w-[calc(100%-48px)] h-[420px] max-h-[calc(100%-170px)]",
            "border border-nb-gray-910 rounded-lg flex flex-col overflow-hidden",
            "bg-nb-gray-935 shadow-xl",
          )}
        >
          <div
            className={
              "flex items-center gap-2 pr-3 border-b border-nb-gray-910"
            }
          >
            <DropdownInput
              ref={searchRef}
              value={search}
              onChange={
                setSearch as React.ComponentProps<
                  typeof DropdownInput
                >["onChange"]
              }
              placeholder={t(
                "controlCenter.searchComponentsPeersGroupsResources",
              )}
              className={"py-3.5"}
              hideEnterIcon
            />
            {/* Not an X: an X next to a search reads as "clear the search". */}
            <button
              onClick={onClose}
              className={cn(
                "shrink-0 px-1.5 py-0.5 rounded border border-nb-gray-900 bg-nb-gray-920",
                "shadow-[0_2px_0_0_rgb(var(--nb-gray-700)),inset_0_1px_0_0_rgba(255,255,255,0.6)]",
                "dark:shadow-[0_2px_0_0_rgb(var(--nb-gray-925)),inset_0_1px_0_0_rgba(255,255,255,0.05)]",
                "text-[8px] font-medium tracking-wide text-nb-gray-350",
                "hover:bg-nb-gray-910 hover:text-nb-gray-200 transition-colors",
              )}
            >
              ESC
            </button>
          </div>

          <div className={"flex flex-1 min-h-0"}>
            <div
              className={
                "w-[52px] shrink-0 border-r border-nb-gray-910 py-2 flex flex-col items-center gap-1"
              }
            >
              {categories.map((cat) => (
                <FullTooltip
                  key={cat.id}
                  content={<span className={"text-xs"}>{cat.label}</span>}
                  side={"left"}
                  sideOffset={14}
                  interactive={false}
                  contentClassName={"!px-2 !py-1.5"}
                  variant={"lighter"}
                >
                  <button
                    data-testid={`cc-category-${cat.id}`}
                    onClick={() => {
                      setCategory(cat.id);
                      setSearch("");
                    }}
                    className={cn(
                      "h-8 w-8 flex items-center justify-center rounded-md transition-colors",
                      !isSearching && category === cat.id
                        ? "bg-nb-gray-800 text-nb-gray-100"
                        : "text-nb-gray-400 hover:bg-nb-gray-900/80 hover:text-nb-gray-200",
                    )}
                  >
                    <cat.icon size={15} />
                  </button>
                </FullTooltip>
              ))}
            </div>

            {flatRows.length > 0 ? (
              <MemoizedScrollArea
                withoutViewport={true}
                className={"flex-1 min-h-0"}
              >
                <Virtuoso
                  ref={listRef}
                  // The panel only fades when closed, so remount to re-measure.
                  key={open ? "open" : "closed"}
                  data={flatRows}
                  overscan={300}
                  // Exact row height: an overestimate inflates the scrollbar.
                  defaultItemHeight={52}
                  computeItemKey={(index) => flatRows[index].key}
                  itemContent={(index, row) => (
                    <div className={cn("px-2", index === 0 && "pt-2")}>
                      {row.kind === "heading" ? (
                        <div
                          className={
                            "text-xs font-medium text-nb-gray-400 uppercase tracking-wider px-3 pt-1.5 pb-1"
                          }
                        >
                          {row.title}
                        </div>
                      ) : (
                        <div className={"pb-0"}>{row.node}</div>
                      )}
                    </div>
                  )}
                  components={{ Scroller: VirtuosoScroller }}
                  style={{ height: "100%" }}
                />
              </MemoizedScrollArea>
            ) : (
              <div className={"flex-1 flex justify-center pt-8"}>
                <div className={"text-center"}>
                  <div
                    className={"flex items-center justify-center mb-3 gap-3"}
                  >
                    <div
                      className={
                        "bg-nb-gray-920 h-8 w-8 flex items-center justify-center rounded-md"
                      }
                    >
                      <TextSearchIcon size={16} />
                    </div>
                  </div>
                  <div className={"text-nb-gray-100 mb-1"}>
                    {t("controlCenter.couldNotFindAnyResults")}
                  </div>
                  <div
                    className={
                      "text-sm text-nb-gray-350 font-light max-w-xs px-6"
                    }
                  >
                    {t("controlCenter.weCouldnTFindAnyResultsPleaseTry")}
                  </div>
                </div>
              </div>
            )}
          </div>
        </motion.div>
      </>
    );
  },
);

PanelContent.displayName = "PanelContent";

const DeletedBadge = () => {
  const t = useTranslations();
  return (
    <span
      className={
        "text-[0.55rem] leading-none px-1 py-[0.3rem] rounded-[3px] bg-red-900/40 border border-red-500/20 text-red-400"
      }
    >
      {t("controlCenter.deletedBadge")}
    </span>
  );
};

const TemplateItem = React.memo(
  ({
    icon: Icon,
    label,
    description,
    onPointerDown,
    "data-testid": dataTestId,
  }: {
    icon?: React.ComponentType<{ size?: number; className?: string }>;
    label: string;
    description?: string;
    onPointerDown?: React.PointerEventHandler<HTMLDivElement>;
    "data-testid"?: string;
  }) => {
    return (
      <div
        onPointerDown={onPointerDown}
        data-testid={dataTestId}
        className={
          "group/item flex items-center h-[52px] rounded-md px-1 transition-colors hover:bg-nb-gray-900/50 cursor-grab active:cursor-grabbing"
        }
      >
        <div className="flex items-center gap-2 flex-1 min-w-0 pl-2 py-0.5">
          <div
            className={
              "h-8 w-8 bg-nb-gray-850 rounded-md flex items-center justify-center shrink-0 text-nb-gray-300"
            }
          >
            {Icon && <Icon size={14} />}
          </div>
          <div className={"flex flex-col gap-0.5 leading-tight min-w-0"}>
            <span className={"text-xs text-nb-gray-100"}>{label}</span>
            <span className={"text-[0.72rem] text-nb-gray-400"}>
              {description}
            </span>
          </div>
        </div>
        <GripVerticalIcon
          size={14}
          className="shrink-0 ml-auto mr-3 text-nb-gray-400"
        />
      </div>
    );
  },
);

TemplateItem.displayName = "TemplateItem";

const PanelListItem = React.memo(
  ({
    children,
    onPointerDown,
    disabled,
    onCanvas,
    "data-testid": dataTestId,
  }: PropsWithChildren<{
    onPointerDown?: React.PointerEventHandler<HTMLDivElement>;
    disabled?: boolean;
    onCanvas?: boolean;
    "data-testid"?: string;
  }>) => {
    const t = useTranslations();
    return (
      <div
        onPointerDown={disabled ? undefined : onPointerDown}
        data-testid={dataTestId}
        className={cn(
          "group/item flex items-center h-[52px] rounded-md px-1 transition-colors",
          disabled
            ? "cursor-default"
            : "hover:bg-nb-gray-900/50 cursor-grab active:cursor-grabbing",
        )}
      >
        {/* Only the entity content dims, so the badge stays readable. */}
        <div
          className={cn(
            "flex items-center flex-1 min-w-0",
            disabled && "opacity-40",
          )}
        >
          {children}
        </div>
        {onCanvas ? (
          <span
            className={
              "shrink-0 ml-auto mr-3 text-[0.50rem] leading-none px-1 py-[0.3rem] rounded-[3px] bg-nb-gray-910 border border-nb-gray-800/30 text-nb-gray-350 opacity-70"
            }
          >
            {t("controlCenter.onCanvas")}
          </span>
        ) : (
          !disabled && (
            <GripVerticalIcon
              size={14}
              className="shrink-0 ml-auto mr-3 text-nb-gray-400"
            />
          )
        )}
      </div>
    );
  },
);

PanelListItem.displayName = "PanelListItem";

const DragGhost = ({ ghost }: { ghost: GhostData }) => {
  const { position } = useDragAndDropPosition();
  const ref = useRef<HTMLDivElement>(null);
  const htmlSet = useRef(false);

  const x = (position?.x ?? ghost.initialX) - ghost.offsetX;
  const y = (position?.y ?? ghost.initialY) - ghost.offsetY;

  React.useLayoutEffect(() => {
    if (ref.current && !htmlSet.current) {
      ref.current.innerHTML = ghost.html;
      htmlSet.current = true;
    }
  }, [ghost.html]);

  return (
    <div
      ref={ref}
      className="fixed pointer-events-none z-[99] opacity-90"
      style={{
        top: 0,
        left: 0,
        width: ghost.width,
        transform: `translate(${x}px, ${y}px)`,
      }}
    />
  );
};
