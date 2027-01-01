import { Node, Rect, useReactFlow } from "@xyflow/react";
import React, { useCallback, useEffect } from "react";
import { useDialog } from "@/contexts/DialogProvider";
import { useTranslations } from "@/i18n/LocaleProvider";
import { Policy } from "@/interfaces/Policy";
import { useCanvasState } from "@/modules/control-center/contexts/ControlCenterContext";
import { useDestinationGroup } from "@/modules/control-center/contexts/ControlCenterContext";
import { useControlCenterPolicy } from "@/modules/control-center/contexts/ControlCenterPolicyModals";
import { useDraftMode } from "@/modules/control-center/draft/DraftModeContext";
import { FlowView } from "@/modules/control-center/header/FlowSelector";
import { useControlCenterData } from "@/modules/control-center/hooks/useControlCenterData";
import {
  drillInto,
  drillOutOf,
  getNodeRect,
  isCanvasTransitionActive,
} from "@/modules/control-center/utils/canvas-transition";
import {
  getFirstGroup,
  getPlaceholderPeer,
  isFocusWorthy,
} from "@/modules/control-center/utils/helpers";
import {
  DEFAULT_MIN_ZOOM,
  EMPTY_STATE_ZOOM,
  nodeYNudge,
} from "@/modules/control-center/utils/layouts";

interface UseSelectNodeHandlersParams {
  views: {
    applySingleGroupView: (id: string, policiesOverride?: Policy[]) => any;
    applyPeerView: (id: string, policiesOverride?: Policy[]) => any;
    applyUserView: (id: string, policiesOverride?: Policy[]) => any;
    applySingleNetworkView: (id: string, policiesOverride?: Policy[]) => any;
    applyNetworksView: (policiesOverride?: Policy[]) => any;
  };
}

interface EntityChangeConfig {
  selectNodeId: string;
  dataKey: string;
  selectedValue: string;
  setSelected: (v: string) => void;
  applyView: (id: string) => any;
}

interface ForceEntityViewConfig {
  flowView: FlowView;
  resetState: () => void;
  selectNode: Node;
  applyView: (id: string) => any;
}

// First-open fly-in starts this fraction zoomed out from the fitted view.
const FIRST_FIT_START_ZOOM_FACTOR = 0.55;
const FIT_ANIMATION_MS = 800;
// Ease-out: the default ease-in-out barely moves for the first ~150ms.
const fitEase = (t: number) => t * (2 - t);

export function useSelectNodeHandlers(params: UseSelectNodeHandlersParams) {
  const t = useTranslations();
  const reactFlow = useReactFlow();

  const {
    nodes,
    setNodes,
    setEdges,
    layoutInitialized,
    setLayoutInitialized,
    setInstantDrill,
    currentView,
    setCurrentView,
    selectedNetwork,
    setSelectedNetwork,
    selectedGroup,
    setSelectedGroup,
    selectedPeer,
    setSelectedPeer,
    selectedUser,
    setSelectedUser,
    setSelectedDestinationGroup,
    setLiveResourceEditor,
    loggedInUser,
  } = useCanvasState();

  const { policies, peers, networks, groups, users, isLoading } =
    useControlCenterData();

  const {
    setFocusedNodeId,
    highlightArmed,
    setHighlightArmed,
    setSelectedPeerPanel,
  } = useDestinationGroup();
  const {
    setSelectedPolicy,
    setPolicyModalOpen,
    openAgentPolicy,
    openProvider,
    openExitNode,
  } = useControlCenterPolicy();
  const { isDraft } = useDraftMode();
  const { confirm } = useDialog();

  const {
    views: {
      applySingleGroupView,
      applyPeerView,
      applyUserView,
      applySingleNetworkView,
      applyNetworksView,
    },
  } = params;

  // A warm-cache remount paints nodes at the origin before the camera fits, so
  // the first fit hides the viewport (cc-prefit) and animates in zoomed out.
  const firstFitRef = React.useRef(true);
  const instantFitRef = React.useRef(false);

  const fitView = (newNodes?: Node[]) => {
    // A running canvas transition owns the camera; its reveal does the fit.
    if (isCanvasTransitionActive()) return;
    const target = newNodes ?? nodes;
    const instant = instantFitRef.current;
    instantFitRef.current = false;
    const isFirstFit = firstFitRef.current;
    firstFitRef.current = false;
    const flowEl = isFirstFit
      ? document.querySelector<HTMLElement>(".react-flow")
      : null;
    flowEl?.classList.add("cc-prefit");
    const reveal = () => flowEl?.classList.remove("cc-prefit");
    // The view can initialize before ReactFlow has measured the new nodes, and
    // fitView would then compute bounds from unmeasured nodes.
    const attempt = (triesLeft: number) => {
      if (target.length === 0) {
        // A raw {0,0} viewport anchors the origin top-left, so the next view's
        // fit animation flies in from far away.
        void reactFlow.setCenter(0, 0, { zoom: EMPTY_STATE_ZOOM });
        reveal();
        return;
      }
      const stored = new Map(reactFlow.getNodes().map((n) => [n.id, n]));
      const allMeasured = target.every((n) => {
        const s = stored.get(n.id);
        if (!s) return false;
        // Style-sized nodes (network frames) already know their geometry.
        if (Number(s.style?.width) > 0 && Number(s.style?.height) > 0) {
          return true;
        }
        return (s.measured?.width ?? 0) > 0;
      });
      if (!allMeasured && triesLeft > 0) {
        window.requestAnimationFrame(() => attempt(triesLeft - 1));
        return;
      }
      const fitOptions = {
        nodes: target,
        padding: 0.1,
        ease: fitEase,
        maxZoom: 0.8,
        minZoom: DEFAULT_MIN_ZOOM,
      };
      if (instant) {
        void reactFlow.fitView({ ...fitOptions, duration: 0 });
        reveal();
        return;
      }
      if (!isFirstFit) {
        void reactFlow.fitView({ ...fitOptions, duration: FIT_ANIMATION_MS });
        return;
      }
      void reactFlow.fitView({ ...fitOptions, duration: 0 }).then(() => {
        const end = reactFlow.getViewport();
        const rect = flowEl?.getBoundingClientRect();
        if (!rect || rect.width === 0 || rect.height === 0) {
          reveal();
          return;
        }
        // Zoom out around the container center so the fly-in doesn't drift.
        const worldCx = (rect.width / 2 - end.x) / end.zoom;
        const worldCy = (rect.height / 2 - end.y) / end.zoom;
        const startZoom = end.zoom * FIRST_FIT_START_ZOOM_FACTOR;
        reactFlow.setViewport({
          x: rect.width / 2 - worldCx * startZoom,
          y: rect.height / 2 - worldCy * startZoom,
          zoom: startZoom,
        });
        reveal();
        // Next frame, not this tick: the snap must paint first, or d3 still
        // reads `end` as the current transform and tweens end→end.
        window.requestAnimationFrame(() => {
          void reactFlow.setViewport(end, {
            duration: FIT_ANIMATION_MS,
            ease: fitEase,
          });
        });
      });
    };
    window.requestAnimationFrame(() => attempt(30));
  };

  const knownSelectionRef = React.useRef("");

  const handleEntityChange = (id: string, config: EntityChangeConfig) => {
    const { selectNodeId, dataKey, selectedValue, setSelected, applyView } =
      config;
    const shouldRecalculate = selectedValue !== id;
    const selectionKey = `${selectNodeId}:${id}`;
    const setFromOutside =
      !shouldRecalculate && knownSelectionRef.current !== selectionKey;
    if (shouldRecalculate) knownSelectionRef.current = selectionKey;

    // Compute the layout ONCE, outside the setNodes updater: it's a synchronous
    // d3 simulation and React double-invokes updaters under StrictMode.
    const result = applyView(id);

    if (shouldRecalculate) setSelected(id);

    if (result) {
      // The caller's setNodes([selectNode]) may not be committed yet, so patch
      // the select node from the updater's `prev`, not reactFlow.getNodes().
      // Compared against the node, not `shouldRecalculate`: a selection set from
      // outside is already in state while the selector shows the default pick.
      setNodes((prev) => {
        const source = prev.find((n) => n.id === selectNodeId);
        if (!source) return prev;
        const selectNode =
          source.data[dataKey] === id
            ? source
            : { ...source, data: { ...source.data, [dataKey]: id } };
        return [...result.updatedNodes, selectNode];
      });
      setEdges(result.updatedEdges);
      setLayoutInitialized(true);
      knownSelectionRef.current = selectionKey;
      // fitView reads geometry from the store at rAF time, so a stub id works.
      if (shouldRecalculate || setFromOutside)
        fitView([...result.updatedNodes, { id: selectNodeId } as Node]);
      return;
    }

    setNodes((prev) =>
      prev.some((n) => n.id === selectNodeId && n.data[dataKey] !== id)
        ? prev.map((n) =>
            n.id === selectNodeId
              ? { ...n, data: { ...n.data, [dataKey]: id } }
              : n,
          )
        : prev,
    );
  };

  const handleGroupChange = (id: string) =>
    handleEntityChange(id, {
      selectNodeId: "select-group-node",
      dataKey: "currentGroup",
      selectedValue: selectedGroup,
      setSelected: setSelectedGroup,
      applyView: applySingleGroupView,
    });

  const handlePeerChange = (newPeerId: string) =>
    handleEntityChange(newPeerId, {
      selectNodeId: "select-peer-node",
      dataKey: "currentPeer",
      selectedValue: selectedPeer,
      setSelected: setSelectedPeer,
      applyView: applyPeerView,
    });

  const handleUserChange = (newUserId: string) =>
    handleEntityChange(newUserId, {
      selectNodeId: "select-user-node",
      dataKey: "currentUser",
      selectedValue: selectedUser,
      setSelected: setSelectedUser,
      applyView: applyUserView,
    });

  // Rebuilds the current live view from a policy PUT response, since the SWR
  // cache still holds the pre-save list. Positions and the camera stay put.
  const refreshLiveView = (updatedPolicy: Policy) => {
    if (isDraft || !policies) return;
    const patched = policies.map((p) =>
      p.id === updatedPolicy.id ? updatedPolicy : p,
    );

    let result;
    switch (currentView) {
      case FlowView.GROUPS:
        if (selectedGroup)
          result = applySingleGroupView(selectedGroup, patched);
        break;
      case FlowView.PEERS:
        if (selectedPeer) result = applyPeerView(selectedPeer, patched);
        break;
      case FlowView.USERS:
        if (selectedUser) result = applyUserView(selectedUser, patched);
        break;
      case FlowView.NETWORKS:
        result = selectedNetwork
          ? applySingleNetworkView(selectedNetwork, patched)
          : applyNetworksView(patched);
        break;
    }
    if (!result) return;

    setNodes((prev) => {
      // Keep positions of nodes the user already sees; only top-level ones,
      // since frame children stay frame-relative.
      const prevPositions = new Map(
        prev.filter((n) => !n.parentId).map((n) => [n.id, n.position]),
      );
      const merged = (result.updatedNodes as Node[]).map((n) => {
        const position = !n.parentId ? prevPositions.get(n.id) : undefined;
        return position ? { ...n, position } : n;
      });
      const selects = prev.filter((n) => n.id.startsWith("select-"));
      return [...merged, ...selects];
    });
    setEdges(result.updatedEdges);
  };

  const forceEntityView = (entityId: string, config: ForceEntityViewConfig) => {
    const { flowView, resetState, selectNode, applyView } = config;

    resetState();
    knownSelectionRef.current = `${selectNode.id}:${entityId}`;
    setCurrentView(flowView);
    setNodes([selectNode]);

    const result = applyView(entityId);
    if (result) {
      const updatedNodes = result.updatedNodes;
      updatedNodes.push(selectNode);
      setEdges(result.updatedEdges);
      setNodes(updatedNodes);
      setLayoutInitialized(true);
      fitView(updatedNodes);
    }
  };

  const forceSingleGroupView = (groupId: string) =>
    forceEntityView(groupId, {
      flowView: FlowView.GROUPS,
      resetState: () => {
        setSelectedGroup(groupId);
        setSelectedNetwork("");
      },
      selectNode: {
        id: "select-group-node",
        type: "selectGroupNode",
        position: { x: 0, y: 0 },
        data: {
          currentGroup: groupId,
          onChange: handleGroupChange,
        },
      },
      applyView: applySingleGroupView,
    });

  const resetView = () => {
    setLayoutInitialized(false);
  };

  // The view rebuild happens in the transition's invisible swap window, and
  // its reveal owns the camera (the init effect's fitView is suppressed).
  const onNetworkSelect = useCallback(
    (networkId: string, targetRect?: Rect | null, instant?: boolean) => {
      setInstantDrill(!!instant);
      const swap = () => {
        resetView();
        setCurrentView(FlowView.NETWORKS);
        setSelectedNetwork(networkId);
      };
      if (instant) {
        instantFitRef.current = true;
        swap();
        return;
      }
      if (networkId) drillInto(reactFlow, targetRect, swap);
      else drillOutOf(reactFlow, swap);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps -- must stay identity-stable for onNodeClick's deps
    [],
  );

  const onViewChange = (view: FlowView) => {
    resetView();
    setSelectedDestinationGroup("");
    setSelectedPeer("");
    setSelectedGroup("");
    setSelectedNetwork("");
    setSelectedUser("");
    setCurrentView(view);

    try {
      const url = new URL(window.location.href);
      url.searchParams.delete("tab");
      window.history.replaceState({}, "", url.toString());
    } catch (e) {}
  };

  // The group panel never toggles; it closes only on a click outside.
  const onDestinationGroupSelect = useCallback(
    (groupId: string) => {
      // One panel at a time: the group panel supersedes the peer panel.
      setSelectedPeerPanel("");
      setSelectedDestinationGroup(groupId);
    },
    [setSelectedDestinationGroup, setSelectedPeerPanel],
  );

  const onNodeClick = useCallback(
    (_event: React.MouseEvent, _node: Node) => {
      const isNetworkNode = _node.type === "networkNode";
      const isGroupNode =
        _node.type === "groupNode" ||
        _node.type === "sourceGroupNode" ||
        _node.type === "destinationGroupNode";
      const isPolicyNode = _node.type === "policyNode";

      // Rows are separate nodes, so the frame click never fires for them.
      // Overview only: inside the drilled view the rows are already there.
      const frameChildNetworkId =
        !isDraft &&
        !selectedNetwork &&
        (_node.type === "resourceNode" || _node.type === "resourceGroupNode") &&
        _node.parentId?.startsWith("network-")
          ? _node.parentId.replace("network-", "")
          : "";
      const networkId = isNetworkNode
        ? _node.id.replace("network-", "")
        : frameChildNetworkId;
      // Draft groups have no API id yet, so the panel is keyed by node id.
      const groupId = isGroupNode
        ? (_node.data as any)?.group?.id ||
          (isDraft ? _node.id : _node.id.replace("group-", ""))
        : "";
      // Draft policy nodes are keyed by clientId.
      const policyId = isPolicyNode
        ? (_node.data as any)?.policy?.id ?? _node.id.replace("policy-", "")
        : "";

      // Focus Mode armed: the click picks the focus target instead of running
      // its normal action. An unfocusable node leaves the mode armed.
      if (highlightArmed) {
        if (
          _node.type === "selectPeerNode" ||
          _node.type === "selectGroupNode" ||
          _node.type === "selectUserNode"
        ) {
          return;
        }
        if (
          !isFocusWorthy(_node.id, reactFlow.getNodes(), reactFlow.getEdges())
        ) {
          return;
        }
        // One focus at a time: the highlight supersedes a group focus.
        setSelectedDestinationGroup("");
        setFocusedNodeId(_node.id);
        setHighlightArmed(false);
        return;
      }

      // Draft network clicks are handled by the node itself; a live network
      // view here would leak a draft-only id into the live selection.
      if (networkId && currentView === FlowView.NETWORKS && !isDraft) {
        const frame = reactFlow
          .getNodes()
          .find((n) => n.id === `network-${networkId}`);
        onNetworkSelect(networkId, getNodeRect(frame));
      }
      if (groupId) {
        onDestinationGroupSelect(groupId);
      }
      // In live, the "you are in live mode" confirmation is deferred to Save
      // Changes (onBeforeSave in ControlCenterPolicyModals).
      if (policyId) {
        setSelectedPolicy(policyId);
        setPolicyModalOpen(true);
      }
      if (_node.type === "agentPolicyNode") {
        openAgentPolicy(_node.id.replace("agent-policy-", ""));
      }
      if (_node.type === "providerNode") {
        const providerId = (_node.data as { id?: string })?.id;
        if (providerId) openProvider(providerId);
      }
      if (_node.type === "exitNodeNode") {
        const data = _node.data as { id?: string; missing?: boolean };
        if (data?.id && !data.missing) openExitNode(data.id);
      }
      // The live resource editor's save PUTs immediately, so confirm first.
      // Framed overview rows keep drilling into their network instead.
      const isResourceNode =
        _node.type === "resourceNode" ||
        _node.type === "destinationResourceNode";
      if (!isDraft && isResourceNode && !frameChildNetworkId) {
        const resource = (
          _node.data as { resource?: { id?: string; name?: string } }
        )?.resource;
        const resNetworkId =
          (_node.data as { draftNetwork?: { networkId?: string } })
            ?.draftNetwork?.networkId ??
          _node.parentId?.replace("network-", "");
        if (resource?.id && resNetworkId) {
          void (async () => {
            const choice = await confirm({
              title: t("controlCenter.editResource", {
                resource_Resource: resource.name ?? t("common.resource"),
              }),
              description: t("controlCenter.youAreInLiveModeSavingYourChanges"),
              confirmText: t("common.edit"),
              cancelText: t("common.cancel"),
              type: "warning",
              dismissOnOutsideClick: true,
            });
            if (!choice) return;
            setLiveResourceEditor({
              resourceId: resource.id!,
              networkId: resNetworkId,
            });
          })();
        }
      }
      // Placeholders included: their group assignments become the setup key's
      // auto-assigned groups and deploy once the peer installs.
      const isPeerNode =
        _node.type === "peerNode" ||
        _node.type === "sourcePeerNode" ||
        _node.type === "expandedGroupPeer";
      const peerId =
        (_node.data as { peer?: { id?: string } })?.peer?.id ??
        getPlaceholderPeer(_node)?.id;
      if (isPeerNode && peerId) {
        setSelectedDestinationGroup("");
        setSelectedPeerPanel(peerId);
      }
    },
    [
      t,
      onNetworkSelect,
      onDestinationGroupSelect,
      currentView,
      selectedNetwork,
      isDraft,
      setFocusedNodeId,
      highlightArmed,
      setHighlightArmed,
      setSelectedPolicy,
      setPolicyModalOpen,
      openAgentPolicy,
      openProvider,
      openExitNode,
      setSelectedPeerPanel,
      setLiveResourceEditor,
      confirm,
    ],
  );

  useEffect(() => {
    if (isLoading) return;
    // Draft mode manages its own canvas (useDraft).
    if (isDraft) return;
    if (layoutInitialized) return;

    switch (currentView) {
      case FlowView.PEERS:
        if (!peers || peers.length === 0) {
          setEdges([]);
          setNodes([]);
          setLayoutInitialized(true);
          fitView([]);
          return;
        }
        if (selectedPeer === "") {
          const userPeer = peers?.find((p) => p.user_id === loggedInUser?.id);
          const firstPeer = userPeer ?? peers?.[0];
          const initialPeerId = firstPeer?.id ?? "";
          setNodes([
            {
              id: "select-peer-node",
              type: "selectPeerNode",
              position: { x: 0, y: nodeYNudge("selectPeerNode") },
              data: {
                currentPeer: initialPeerId,
                onPeerChange: handlePeerChange,
              },
            },
          ]);
          if (initialPeerId !== "") handlePeerChange(initialPeerId);
        } else {
          resetView();
          handlePeerChange(selectedPeer);
        }
        break;

      case FlowView.USERS:
        if (!users || users.length === 0) {
          setEdges([]);
          setNodes([]);
          setLayoutInitialized(true);
          fitView([]);
          return;
        }
        if (selectedUser === "") {
          let initialUser = users?.find((u) => u.id === loggedInUser?.id);
          if (
            !initialUser ||
            !peers?.some((p) => p.user_id === initialUser?.id)
          ) {
            initialUser = users?.find(
              (u) => peers?.some((p) => p.user_id === u.id),
            );
          }
          if (!initialUser) initialUser = users?.[0];
          const initialUserId = initialUser?.id ?? "";
          setNodes([
            {
              id: "select-user-node",
              type: "selectUserNode",
              position: { x: -550, y: nodeYNudge("selectUserNode") },
              data: {
                currentUser: initialUserId,
                onUserChange: handleUserChange,
              },
            },
          ]);
          if (initialUserId !== "") handleUserChange(initialUserId);
        } else {
          resetView();
          handleUserChange(selectedUser);
        }
        break;

      case FlowView.GROUPS:
        if (selectedGroup === "") {
          const firstGroup = getFirstGroup(groups, policies);
          const initialGroupId = firstGroup?.id ?? "";
          setNodes([
            {
              id: "select-group-node",
              type: "selectGroupNode",
              position: { x: 0, y: 0 },
              data: {
                currentGroup: initialGroupId,
                onChange: handleGroupChange,
              },
            },
          ]);
          if (initialGroupId !== "") handleGroupChange(initialGroupId);
        } else {
          resetView();
          handleGroupChange(selectedGroup);
        }
        break;

      case FlowView.NETWORKS:
        if (!networks || networks.length === 0) {
          setEdges([]);
          setNodes([]);
          setLayoutInitialized(true);
          fitView([]);
          return;
        }
        let result;
        if (selectedNetwork) {
          result = applySingleNetworkView(selectedNetwork);
        } else {
          result = applyNetworksView();
        }
        if (result) {
          setEdges(result.updatedEdges);
          setNodes(result.updatedNodes);
          setLayoutInitialized(true);
          fitView(result.updatedNodes);
        }
        break;
    }
  }, [
    currentView,
    selectedNetwork,
    selectedPeer,
    selectedGroup,
    selectedUser,
    isLoading,
    layoutInitialized,
    isDraft,
  ]);

  return {
    forceSingleGroupView,
    refreshLiveView,
    onViewChange,
    onNetworkSelect,
    onNodeClick,
  };
}
