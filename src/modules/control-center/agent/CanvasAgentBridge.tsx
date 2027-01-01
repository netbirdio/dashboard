"use client";

import { e2eHooksEnabled } from "@utils/netbird";
import { Connection, Node, useReactFlow } from "@xyflow/react";
import { useEffect, useRef, useState } from "react";
import { useDialog } from "@/contexts/DialogProvider";
import { useTranslations } from "@/i18n/LocaleProvider";
import type { Translate } from "@/i18n/translate";
import { Group } from "@/interfaces/Group";
import { Network, NetworkResource } from "@/interfaces/Network";
import { Peer } from "@/interfaces/Peer";
import { Policy, PortRange } from "@/interfaces/Policy";
import { useAIProviders } from "@/modules/agent-network/AIProvidersProvider";
import type {
  AgentPolicy,
  AIProvider,
} from "@/modules/agent-network/data/mockData";
import { useAgentNetworkMode } from "@/modules/agent-network/useAgentNetworkMode";
import { useBootstrapCluster } from "@/modules/agent-network/useBootstrapCluster";
import { AgentAddItem, AgentCanvasAction, AgentCanvasSnapshot, AgentDraftAction, AgentLink, AgentNavigateInput, AgentNode, AgentNodeAction, AgentNodeKind, AgentPolicyEdit, AgentStepResult, agentTurnGeneration, beginAgentActivity, beginAgentTurn, CanvasAgentApi, registerCanvasAgent } from "@/modules/assistant/lib/canvas";
import {
  CanvasPolicy,
  connectBlockedByDialog,
  ConnectEvidence,
  ConnectOutcome,
  connectOutcome,
  connectSide,
  consequencesText,
  describePolicySide,
  holdsLiveSetupKey,
  holdsSessionArtifacts,
  liveSetupKeyGuards,
  policyConsequences,
  policyEntityKey,
  policySidesKey,
  portsLabel,
  samePortRanges,
  strippedCanvasPolicies,
} from "@/modules/control-center/agent/bridge-logic";
import {
  useCanvasState,
  useControlCenterUI,
  useDestinationGroup,
} from "@/modules/control-center/contexts/ControlCenterContext";
import { useControlCenterPolicy } from "@/modules/control-center/contexts/ControlCenterPolicyModals";
import { useDraftChangeset } from "@/modules/control-center/draft/DraftChangesetContext";
import { useDraftMode } from "@/modules/control-center/draft/DraftModeContext";
import { useDiscardDraft } from "@/modules/control-center/draft/useDiscardDraft";
import { FlowView } from "@/modules/control-center/header/FlowSelector";
import { useAutoArrange } from "@/modules/control-center/hooks/useAutoArrange";
import { useCanDeleteGroup } from "@/modules/control-center/hooks/useCanDeleteGroup";
import { useControlCenterData } from "@/modules/control-center/hooks/useControlCenterData";
import { deployInFlight } from "@/modules/control-center/hooks/useDeployChangeset";
import { useDraftEntityDrop } from "@/modules/control-center/hooks/useDraftEntityDrop";
import {
  canRenameGroup,
  getNodeGroup,
  isAllGroup,
  isGroupNode,
  isNewGroup,
  useDraftGroupActions,
} from "@/modules/control-center/hooks/useDraftGroupActions";
import { useDraftNetworkActions } from "@/modules/control-center/hooks/useDraftNetworkActions";
import { useDraftNodeActions } from "@/modules/control-center/hooks/useDraftNodeActions";
import { useDraftNodeCreation } from "@/modules/control-center/hooks/useDraftNodeCreation";
import {
  groupContainsItem,
  useDragToGroup,
} from "@/modules/control-center/hooks/useDragToGroup";
import { useNodeRemoval } from "@/modules/control-center/hooks/useNodeRemoval";
import { usePendingArtifacts } from "@/modules/control-center/hooks/usePlaceholderArtifacts";
import { getNodeRect } from "@/modules/control-center/utils/canvas-transition";
import {
  getDraftResource,
  getPlaceholderPeer,
  isDraftNetworkNode,
  isFrameNode,
  isPlaceholderPeer,
} from "@/modules/control-center/utils/helpers";
import { canRenamePeerNode } from "@/modules/control-center/utils/node-capabilities";
import {
  flashEdges,
  pulseNodes,
  spawnNodes,
} from "@/modules/control-center/utils/node-pulse";
import { NodeType } from "@/modules/control-center/utils/nodes";

export const CanvasAgentBridge = ({
  onConnect,
}: {
  onConnect: (connection: Connection) => void;
}) => {
  const deps = useBridgeDeps(onConnect);

  // Assigned during render, not in an effect: a step acting on what the
  // previous step just created would otherwise run against stale closures.
  const latest = useRef(deps);
  // eslint-disable-next-line react-hooks/refs
  latest.current = deps;

  useEffect(() => {
    const api = buildApi(() => latest.current);
    const host = globalThis as unknown as {
      __controlCenterAgent?: CanvasAgentApi & { beginTurn: () => () => void };
    };
    const exposed = e2eHooksEnabled()
      ? { ...api, beginTurn: beginAgentTurn }
      : undefined;
    if (exposed) host.__controlCenterAgent = exposed;
    const unregister = registerCanvasAgent(api);
    return () => {
      unregister();
      cancelArrange();
      if (exposed && host.__controlCenterAgent === exposed) {
        delete host.__controlCenterAgent;
      }
    };
  }, []);

  const isDraft = deps.draft.isDraft;
  useEffect(
    () => () => {
      resetPlacement();
      cancelArrange();
    },
    [isDraft],
  );

  return null;
};

function useBridgeDeps(onConnect: (connection: Connection) => void) {
  const reactFlow = useReactFlow();
  const t = useTranslations();
  const canvas = useCanvasState();
  const ui = useControlCenterUI();
  const draft = useDraftMode();
  const { changes, trackUpdateUserGroups } = useDraftChangeset();
  const data = useControlCenterData();
  const {
    setFocusedNodeId,
    setSelectedDestinationGroup,
    setSelectedPeerPanel,
  } = useDestinationGroup();
  const { discardAndExit } = useDiscardDraft();
  const { confirm } = useDialog();
  const { canDeleteGroup } = useCanDeleteGroup();
  const hasPendingArtifacts = usePendingArtifacts();
  const camera = useAutoArrange();
  const creation = useDraftNodeCreation();
  const drop = useDraftEntityDrop();
  const groupActions = useDraftGroupActions();
  const networkActions = useDraftNetworkActions();
  const nodeActions = useDraftNodeActions();
  const removal = useNodeRemoval();
  const { addMemberToGroup } = useDragToGroup();
  const { updateDraftPolicy, requestProvider, drawAgentPolicyOnCanvas } =
    useControlCenterPolicy();
  const { enabled: agentNetworkEnabled } = useAgentNetworkMode();
  const { providers: agentProviders, policies: agentPolicies } =
    useAIProviders();
  const [clusterWanted, setClusterWanted] = useState(false);
  const cluster = useBootstrapCluster(clusterWanted);
  const bootstrapCluster = {
    ...cluster,
    ready: cluster.bootstrapped || (clusterWanted && !cluster.loading),
    request: () => setClusterWanted(true),
  };

  return {
    reactFlow,
    t,
    canvas,
    ui,
    draft,
    changes,
    data,
    onConnect,
    setFocusedNodeId,
    setSelectedDestinationGroup,
    setSelectedPeerPanel,
    discardAndExit,
    confirm,
    canDeleteGroup,
    hasPendingArtifacts,
    ...camera,
    ...creation,
    ...drop,
    ...groupActions,
    ...networkActions,
    ...nodeActions,
    ...removal,
    addMemberToGroup,
    trackUpdateUserGroups,
    updateDraftPolicy,
    requestProvider,
    drawAgentPolicyOnCanvas,
    agentNetworkEnabled,
    agentProviders,
    agentPolicies,
    bootstrapCluster,
  };
}

type BridgeDeps = ReturnType<typeof useBridgeDeps>;
type Deps = () => BridgeDeps;

// ── pacing ───────────────────────────────────────────────────────────────────

const STEP_MS = 260;
// Longer than a model round trip, so a whole build settles into one arrange.
const ARRANGE_IDLE_MS = 3500;

// The same columns the draft layout uses.
const LANE_X = { left: 0, center: 500, right: 1000 } as const;
const LANE_PITCH = 170;
const BUILD_AREA_MARGIN = 260;
const BUILD_AREA_HEIGHT = 620;

type Lane = keyof typeof LANE_X;

const emptyPlacement = () => ({
  anchor: null as { x: number; y: number } | null,
  framed: null as { min: number; max: number } | null,
  left: 0,
  center: 0,
  right: 0,
});

let placement = emptyPlacement();

const resetPlacement = () => {
  placement = emptyPlacement();
};

function withSelectorSubject(prev: Node[], selectorId: string | undefined, key: string | undefined, subjectId: string): Node[] {
  if (!key) return prev;
  const stale = prev.some((n) => n.id === selectorId && n.data?.[key] !== subjectId);
  if (!stale) return prev;
  return prev.map((n) => (n.id === selectorId ? { ...n, data: { ...n.data, [key]: subjectId } } : n));
}

const wait = (ms: number) => new Promise((r) => globalThis.setTimeout(r, ms));
const FRAME_TIMEOUT_MS = 100;
const nextFrame = () =>
  new Promise<void>((resolve) => {
    const done = () => {
      globalThis.clearTimeout(timer);
      globalThis.cancelAnimationFrame(frame);
      resolve();
    };
    const timer = globalThis.setTimeout(done, FRAME_TIMEOUT_MS);
    const frame = globalThis.requestAnimationFrame(done);
  });
// Two frames straddle a React commit; a bare zero-timeout can fire before it
// under concurrent rendering.
const settle = async () => {
  await nextFrame();
  await nextFrame();
  await wait(0);
};

const ok = (detail: string, nodeId?: string): AgentStepResult => ({
  ok: true,
  detail,
  nodeId,
});
const fail = (detail: string): AgentStepResult => ({ ok: false, detail });

// ── the API ──────────────────────────────────────────────────────────────────

const turnEnded = (t: Translate) =>
  t("assistant.canvasTurnEnded");
const deploying = (t: Translate) =>
  t("assistant.canvasDeploying");
const dialogWaiting = (t: Translate) =>
  t("assistant.canvasDialogWaiting");
const stillBusy = (t: Translate) =>
  t("assistant.canvasStillBusy");
const BUSY_WAIT_MS = 15_000;

type Halted = () => string | null;

let running = false;
const waiting: symbol[] = [];

async function acting<T>(
  run: (halted: Halted) => Promise<T>,
  refuse: (step: AgentStepResult) => T,
  { writes = true, t }: { writes?: boolean; t: Translate },
): Promise<T> {
  const generation = agentTurnGeneration();
  const halted: Halted = () => {
    if (generation !== agentTurnGeneration()) return turnEnded(t);
    if (writes && deployInFlight.current) return deploying(t);
    return null;
  };

  const ticket = Symbol("canvas-call");
  waiting.push(ticket);
  const queuedAt = Date.now();
  while (running || waiting[0] !== ticket) {
    if (Date.now() - queuedAt > BUSY_WAIT_MS) {
      waiting.splice(waiting.indexOf(ticket), 1);
      return refuse(fail(stillBusy(t)));
    }
    await wait(50);
  }
  waiting.shift();

  const stopped = halted();
  if (stopped) return refuse(fail(stopped));

  running = true;
  const done = beginAgentActivity();
  try {
    return await run(halted);
  } finally {
    running = false;
    done();
  }
}

const single = (step: AgentStepResult) => step;
const listed = (step: AgentStepResult) => [step];

function buildApi(deps: Deps): CanvasAgentApi {
  const snapshot = (): AgentCanvasSnapshot => {
    const d = deps();
    const nodes = d.reactFlow.getNodes();
    const keyed = liveSetupKeyGuards(nodes);

    const subject = (): AgentCanvasSnapshot["subject"] => {
      const named = (
        kind: NonNullable<AgentCanvasSnapshot["subject"]>["kind"],
        id: string,
        label?: string,
      ) => ({ kind, id, label: label ?? id });

      if (d.canvas.selectedNetwork) {
        const network = d.data.networks?.find(
          (n: Network) => n.id === d.canvas.selectedNetwork,
        );
        return named("network", d.canvas.selectedNetwork, network?.name);
      }
      if (d.canvas.currentView === FlowView.PEERS && d.canvas.selectedPeer) {
        const peer = d.data.peers?.find(
          (p: Peer) => p.id === d.canvas.selectedPeer,
        );
        return named("peer", d.canvas.selectedPeer, peer?.name);
      }
      if (d.canvas.currentView === FlowView.USERS && d.canvas.selectedUser) {
        const user = d.data.users?.find((u) => u.id === d.canvas.selectedUser);
        return named("user", d.canvas.selectedUser, user?.name || user?.email);
      }
      if (d.canvas.currentView === FlowView.GROUPS && d.canvas.selectedGroup) {
        const group = d.data.groups?.find(
          (g: Group) => g.id === d.canvas.selectedGroup,
        );
        return named("group", d.canvas.selectedGroup, group?.name);
      }
      return undefined;
    };

    return {
      mode: d.draft.isDraft ? "draft" : "live",
      view: d.canvas.currentView,
      drilledNetwork: d.draft.drillDownNetworkNodeId ?? undefined,
      subject: subject(),
      startedBlank: d.draft.startedBlank,
      nodes: nodes.filter((n) => !n.hidden).map((n) => describeNode(n, d, keyed)),
      edges: d.reactFlow.getEdges().map((e) => ({ from: e.source, to: e.target })),
      changes: d.changes.map((c) => ({
        type: c.type,
        name: "name" in c ? c.name : "",
      })),
    };
  };

  const navigate = async (
    input: AgentNavigateInput,
  ): Promise<AgentStepResult> => {
    let d = deps();
    const t = d.t;
    const { view, target } = input;
    if (view !== "network" && !Object.hasOwn(VIEWS, view)) {
      return fail(t("assistant.canvasNoView", { view }));
    }

    if (d.draft.isDraft) {
      if (d.draft.drillDownNetworkNodeId && view === "networks") {
        d.draft.setDrillDownNetworkNodeId(null);
        return ok(t("assistant.canvasLeftNetwork"));
      }

      if (view === "network") {
        const network = resolveNetwork(target, d);
        if (!network?.id)
          return fail(t("assistant.canvasNoNetworkMatch", { ref: target ?? "(no target)" }));
        const frame = d.reactFlow
          .getNodes()
          .find(
            (n) =>
              isFrameNode(n) &&
              (n.data as { network?: { id?: string } })?.network?.id ===
                network.id,
          );
        if (frame) {
          d.draft.setDrillDownNetworkNodeId(frame.id);
          return ok(t("assistant.canvasDrilledIntoNetwork", { name: network.name }), frame.id);
        }
        if (!draftIsUntouched(d)) {
          return fail(
            t("assistant.canvasNetworkNotOnDraft", { name: network.name }),
          );
        }
      } else if (VIEWS[view] === d.canvas.currentView) {
        return ok(
          t("assistant.canvasAlreadyOnView", { view }),
        );
      } else if (!draftIsUntouched(d)) {
        return fail(
          t("assistant.canvasDraftIsOneCanvas"),
        );
      }

      const left = await leaveDraft(d);
      if (!left.ok) return left;
      await wait(STEP_MS);
      d = deps();
      const landed = await navigateLive(view, target, d);
      return landed.ok
        ? ok(t("assistant.canvasLeftEmptyDraft", { detail: landed.detail }))
        : landed;
    }

    return navigateLive(view, target, d);
  };

  const navigateLive = async (
    view: AgentNavigateInput["view"],
    target: string | undefined,
    d: BridgeDeps,
  ): Promise<AgentStepResult> => {
    const t = d.t;
    if (view === "network") {
      const network = resolveNetwork(target, d);
      if (!network?.id)
        return fail(t("assistant.canvasNoNetworkMatch", { ref: target ?? "(no target)" }));
      const frame = d.reactFlow
        .getNodes()
        .find((n) => n.id === `network-${network.id}`);
      d.ui.onNetworkSelect(network.id, getNodeRect(frame));
      return ok(t("assistant.canvasOpenedNetwork", { name: network.name }));
    }

    const resolved = resolveSubject(view, target, d);
    if (target && !resolved.id) return fail(resolved.detail);

    // The view switch creates the selector node; selecting a subject before it
    // exists leaves the old view's graph on screen.
    const selectorId = SELECTOR_NODES[view];
    const hasSelector = () =>
      !selectorId || d.reactFlow.getNodes().some((n) => n.id === selectorId);
    if (d.canvas.currentView !== VIEWS[view] || !hasSelector()) {
      d.ui.onViewChange(VIEWS[view]);
      if (!resolved.id) return ok(resolved.detail);
      for (let i = 0; i < 40 && !hasSelector(); i++) await wait(50);
      if (!hasSelector()) return ok(t("assistant.canvasOpenedViewEmpty", { view }));
    }
    if (!resolved.id) return ok(resolved.detail);

    d.canvas.setSelectedDestinationGroup("");
    d.canvas.setSelectedNetwork("");
    if (view === "peers") d.canvas.setSelectedPeer(resolved.id);
    if (view === "users") d.canvas.setSelectedUser(resolved.id);
    if (view === "groups") d.canvas.setSelectedGroup(resolved.id);
    d.canvas.setLayoutInitialized(false);

    // Synced twice: the rebuild can write an older copy of the selector node
    // back over the first one.
    const subjectId = resolved.id;
    const key = SELECTOR_DATA_KEYS[view];
    const syncSelector = () =>
      d.reactFlow.setNodes((prev) => withSelectorSubject(prev, selectorId, key, subjectId));
    syncSelector();
    await wait(STEP_MS);
    syncSelector();
    return ok(resolved.detail);
  };

  const draftAction = async (
    action: AgentDraftAction,
  ): Promise<AgentStepResult> => {
    const d = deps();
    const t = d.t;
    if (action === "exit") {
      if (!d.draft.isDraft) return ok(t("assistant.canvasAlreadyLive"));
      return leaveDraft(d);
    }
    if (action !== "new_empty" && action !== "from_current_view") {
      return fail(
        t("assistant.canvasUnknownDraftAction", { action }),
      );
    }
    if (d.draft.isDraft) {
      return ok(t("assistant.canvasAlreadyInDraft"));
    }
    if (action === "new_empty") {
      d.draft.startBlankDraft();
      await wait(STEP_MS);
      return ok(t("assistant.canvasStartedEmptyDraft"));
    }
    // Right after a navigation the live view is still building, and a draft
    // started now would copy an empty canvas.
    for (let i = 0; i < 40 && d.reactFlow.getNodes().length === 0; i++) {
      await wait(50);
    }
    d.draft.startCurrentDraft();
    await wait(STEP_MS);
    return ok(t("assistant.canvasStartedDraftFromView"));
  };

  const add = async (
    items: AgentAddItem[],
    final: boolean,
    halted: Halted,
  ): Promise<AgentStepResult[]> => {
    const results: AgentStepResult[] = [];
    for (const item of items) {
      const stopped = halted();
      if (stopped) {
        results.push(fail(stopped));
        break;
      }
      const blocked = requireDraft(deps());
      if (blocked) {
        results.push(blocked);
        break;
      }
      const step = await addOne(item, deps(), deps);
      results.push(step);
      if (step.ok && step.nodeId) {
        const d = deps();
        spawnNodes(d.reactFlow, [step.nodeId]);
        pulseNodes(d.reactFlow, [step.nodeId]);
        await revealNode(step.nodeId, d);
      }
      await wait(STEP_MS);
    }
    if (final && results.some((r) => r.ok)) results.push(arrangeNow(deps));
    return results;
  };

  const connect = async (
    links: AgentLink[],
    final: boolean,
    halted: Halted,
  ): Promise<AgentStepResult[]> => {
    const results: AgentStepResult[] = [];
    for (const link of links) {
      const stopped = halted();
      if (stopped) {
        results.push(fail(stopped));
        break;
      }
      let d = deps();
      const blocked = requireDraft(d);
      if (blocked) {
        results.push(blocked);
        break;
      }
      const nodes = d.reactFlow.getNodes();
      const from = nodes.find((n) => n.id === link.from);
      const to = nodes.find((n) => n.id === link.to);
      if (!from || !to) {
        results.push(
          fail(
            d.t("assistant.canvasConnectMissingNode", {
              id: from ? link.to : link.from,
            }),
          ),
        );
        continue;
      }
      if (connectBlockedByDialog(connectEvidence(d))) {
        results.push(fail(dialogWaiting(d.t)));
        break;
      }
      const marked = markByAssistant(d, [from.id, to.id]);
      if (marked.length > 0) {
        await settle();
        d = deps();
      }
      const before = connectEvidence(d);
      const sourceHandle = startHandle(from, to);
      d.onConnect({
        source: from.id,
        target: to.id,
        sourceHandle,
        targetHandle: null,
      });

      let outcome: ConnectOutcome = "nothing";
      let fresh: string[] = [];
      for (let i = 0; i < 4 && outcome === "nothing"; i++) {
        await settle();
        const after = connectEvidence(deps());
        fresh = [...after.edges].filter((id) => !before.edges.has(id));
        outcome = connectOutcome(before, after);
        if (outcome === "nothing") await wait(25);
      }

      if (outcome === "nothing") {
        unmarkByAssistant(d, marked);
        results.push(fail(nothingConnected(from, to, sourceHandle, d.t)));
        continue;
      }
      results.push(
        outcome === "connected"
          ? ok(d.t("assistant.canvasConnected", { from: refOf(from), to: refOf(to) }))
          : ok(
              d.t("assistant.canvasNothingConnectedYet", {
                from: refOf(from),
                to: refOf(to),
                note: dialogNote(from, to, d.t),
              }),
            ),
      );
      flashEdges(d.reactFlow, fresh);
      pulseNodes(d.reactFlow, [from.id, to.id]);
      await wait(STEP_MS);
    }
    if (results.some((r) => r.ok)) {
      if (final) results.push(arrangeNow(deps));
      else scheduleArrange(deps);
    }
    return results;
  };

  const node = async (
    actions: AgentNodeAction[],
    final: boolean,
    halted: Halted,
  ): Promise<AgentStepResult[]> => {
    const results: AgentStepResult[] = [];
    let movedThings = false;
    for (const action of actions) {
      const stopped = halted();
      if (stopped) {
        results.push(fail(stopped));
        break;
      }
      const result = await nodeOne(action, deps);
      results.push(result);
      if (result.ok) {
        const d = deps();
        const highlight =
          action.action === "add_to_group" ? action.group : action.node;
        if (highlight && d.reactFlow.getNodes().some((n) => n.id === highlight)) {
          pulseNodes(d.reactFlow, [highlight]);
          await revealNode(highlight, d);
        }
      }
      if (result.ok && LAYOUT_ACTIONS.has(action.action)) movedThings = true;
      await wait(STEP_MS);
    }
    if (final && results.some((r) => r.ok)) results.push(arrangeNow(deps));
    else if (movedThings) scheduleArrange(deps);
    return results;
  };

  const policy = async (
    edit: AgentPolicyEdit,
    final: boolean,
    halted: Halted,
  ): Promise<AgentStepResult> => {
    const marked = deps().draft.isDraft
      ? markByAssistant(deps(), [edit.node])
      : [];
    // Settle before reading: `editPolicy` and every connect read-modify-write
    // the whole policy, so an unflushed connect and this edit overwrite each other.
    await settle();
    let d = deps();
    const blocked = requireDraft(d);
    if (blocked) return blocked;
    const halt = halted();
    if (halt) {
      unmarkByAssistant(d, marked);
      return fail(halt);
    }
    let result = editPolicy(edit, d);
    if (!result.ok) unmarkByAssistant(d, marked);
    // A write still in flight can land after this one and revert it, so it is
    // re-applied until it sticks.
    let stopped: string | null = null;
    for (let attempt = 0; result.ok && attempt < 3; attempt++) {
      await settle();
      await wait(STEP_MS);
      d = deps();
      if (editLanded(edit, policyOn(edit.node, d))) break;
      stopped = halted();
      if (stopped) break;
      result = editPolicy(edit, d);
    }
    if (result.ok && !editLanded(edit, policyOn(edit.node, d))) {
      return fail(
        stopped
          ? d.t("assistant.canvasEditMaybeLanded", { node: edit.node })
          : d.t("assistant.canvasEditDidNotStick"),
      );
    }
    if (result.ok && result.nodeId) {
      pulseNodes(d.reactFlow, [result.nodeId]);
      await revealNode(result.nodeId, d);
    }
    if (final && result.ok) arrangeNow(deps);
    return result;
  };

  const canvasAction = async (
    action: AgentCanvasAction,
  ): Promise<AgentStepResult> => {
    const d = deps();
    const t = d.t;
    switch (action) {
      case "zoom_in":
        d.zoomIn();
        return ok(t("assistant.canvasZoomedIn"));
      case "zoom_out":
        d.zoomOut();
        return ok(t("assistant.canvasZoomedOut"));
      case "fit_view":
        void d.fitView();
        return ok(t("assistant.canvasFittedView"));
      case "auto_arrange":
        d.arrange();
        return ok(t("assistant.canvasAutoArranged"));
      default:
        return fail(t("assistant.canvasUnknownCanvasAction", { action }));
    }
  };

  return {
    getSnapshot: snapshot,
    drainNotices: () => notices.splice(0, notices.length),
    goToView: (input) => acting(() => navigate(input), single, { t: deps().t }),
    draftAction: (action) => acting(() => draftAction(action), single, { t: deps().t }),
    addNodes: (items, final = false) =>
      acting((halted) => add(items, final, halted), listed, { t: deps().t }),
    connectNodes: (links, final = false) =>
      acting((halted) => connect(links, final, halted), listed, { t: deps().t }),
    editNodes: (actions, final = false) =>
      acting((halted) => node(actions, final, halted), listed, { t: deps().t }),
    editPolicy: (edit, final = false) =>
      acting((halted) => policy(edit, final, halted), single, { t: deps().t }),
    canvasAction: (action) =>
      acting(() => canvasAction(action), single, { writes: false, t: deps().t }),
  };
}
const VIEWS: Record<string, FlowView> = {
  peers: FlowView.PEERS,
  users: FlowView.USERS,
  groups: FlowView.GROUPS,
  networks: FlowView.NETWORKS,
};

const SELECTOR_NODES: Record<string, string | undefined> = {
  peers: "select-peer-node",
  users: "select-user-node",
  groups: "select-group-node",
  networks: undefined,
};

const SELECTOR_DATA_KEYS: Record<string, string | undefined> = {
  peers: "currentPeer",
  users: "currentUser",
  groups: "currentGroup",
};

const LAYOUT_ACTIONS = new Set(["remove", "delete", "add_to_group"]);

const draftIsUntouched = (d: BridgeDeps): boolean =>
  d.reactFlow.getNodes().length === 0 && d.changes.length === 0;

const requireDraft = (d: BridgeDeps): AgentStepResult | null =>
  d.draft.isDraft
    ? null
    : fail(d.t("assistant.canvasDraftRequired"));

let arrangeTimer: ReturnType<typeof setTimeout> | undefined;
const notices: string[] = [];

function cancelArrange() {
  globalThis.clearTimeout(arrangeTimer);
  arrangeTimer = undefined;
}

function arrangeNow(deps: Deps): AgentStepResult {
  cancelArrange();
  deps().arrange();
  return ok(deps().t("assistant.canvasArranged"));
}

function scheduleArrange(deps: Deps) {
  cancelArrange();
  arrangeTimer = globalThis.setTimeout(() => {
    arrangeTimer = undefined;
    const done = beginAgentActivity();
    try {
      deps().arrange();
      notices.push(deps().t("assistant.canvasAutoArranged"));
    } finally {
      done();
    }
  }, ARRANGE_IDLE_MS);
}

// ── adding ───────────────────────────────────────────────────────────────────

async function addOne(
  item: AgentAddItem,
  d: BridgeDeps,
  deps: Deps,
): Promise<AgentStepResult> {
  const t = d.t;
  const { kind, ref, name } = item;
  const { lane, ...at } = nextPlacement(kind, item.role, d);
  frameBuildArea(d, lane);

  switch (kind) {
    case "server":
    case "agent":
    case "user_device": {
      const nodeId = d.addPeerPlaceholder(
        kind === "user_device" ? "user-device" : kind,
        at,
        name,
      );
      await settle();
      const landed = (
        d.reactFlow.getNodes().find((n) => n.id === nodeId)?.data as
          | { placeholderName?: string }
          | undefined
      )?.placeholderName;
      const named = landed ?? name;
      const renamed = !!(name && landed && landed !== name.trim());
      return ok(
        t("assistant.canvasAddedPlaceholder", {
          kind: kind.replace("_", " "),
          hasName: named ? "true" : "false",
          name: named ?? "",
          taken: renamed ? "true" : "false",
          asked: name ?? "",
        }),
        nodeId,
      );
    }

    case "existing_peer": {
      const peer = d.data.peers?.find((p) => p.id === ref);
      if (!peer) return fail(t("assistant.canvasNoPeerMatch", { ref: ref ?? "(no ref)" }));
      if (onCanvas(`peer-${peer.id}`, d))
        return fail(t("assistant.canvasPeerAlreadyOnCanvas"));
      return ok(t("assistant.canvasAddedExistingPeer"), d.dropExistingPeer(peer, at));
    }

    case "existing_group": {
      const group = d.data.groups?.find((g) => g.id === ref);
      if (!group) return fail(t("assistant.canvasNoGroupMatch", { ref: ref ?? "(no ref)" }));
      if (onCanvas(`group-${group.id}`, d))
        return fail(t("assistant.canvasGroupAlreadyOnCanvas", { name: group.name }));
      const nodeId = d.dropExistingGroup(group, at);
      const joined =
        nodeId && item.members?.length
          ? await fillGroup(nodeId, item.members, d)
          : 0;
      return ok(
        t("assistant.canvasAddedExistingGroup", {
          name: group.name,
          hasMembers: item.members?.length ? "true" : "false",
          joined,
          total: item.members?.length ?? 0,
        }),
        nodeId,
      );
    }

    case "new_resource_group": {
      const frame = d.reactFlow
        .getNodes()
        .find((n) => n.id === item.network && isFrameNode(n));
      if (!frame)
        return fail(
          t("assistant.canvasNotANetworkFrameResourceGroup", {
            network: item.network ?? "(no network)",
          }),
        );
      const taken = name ? groupNameTaken(name, d) : null;
      if (taken) return fail(taken);
      const peers = (item.members ?? []).filter(
        (member) => !!resolveMember(member, d).peer,
      );
      if (peers.length > 0) {
        return fail(
          t("assistant.canvasResourceGroupPeersRefused", {
            peers: peers.join(", "),
            count: peers.length,
          }),
        );
      }
      const before = new Set(d.reactFlow.getNodes().map((n) => n.id));
      d.addResourceGroupToFrame(frame.id);
      await settle();
      const created = d.reactFlow.getNodes().find((n) => !before.has(n.id));
      if (!created) return fail(t("assistant.canvasCouldNotAddResourceGroup"));
      if (name) {
        d.renameGroup(created, name);
        await settle();
      }
      const joined = item.members?.length
        ? await fillGroup(created.id, item.members, d)
        : 0;
      const network = (frame.data as { network?: Network })?.network;
      return ok(
        t("assistant.canvasAddedResourceGroup", {
          hasName: name ? "true" : "false",
          name: name ?? "",
          network: network?.name ?? t("assistant.canvasTheNetwork"),
          hasMembers: item.members?.length ? "true" : "false",
          joined,
          total: item.members?.length ?? 0,
        }),
        created.id,
      );
    }

    case "new_group": {
      const taken = name ? groupNameTaken(name, d) : null;
      if (taken) return fail(taken);
      // `addNewGroup` takes the top-left corner, not the centre like the others.
      const nodeId = d.addNewGroup({ x: at.x - 100, y: at.y - 30 }, name);
      if (!nodeId) return fail(t("assistant.canvasCouldNotAddGroup"));

      const added = item.members?.length
        ? await fillGroup(nodeId, item.members, d)
        : 0;
      const count = item.members?.length ?? 0;
      return ok(
        t("assistant.canvasAddedNewGroup", {
          hasName: name ? "true" : "false",
          name: name ?? "",
          hasMembers: count ? "true" : "false",
          added,
          count,
        }),
        nodeId,
      );
    }

    case "new_policy": {
      const before = new Set(d.reactFlow.getNodes().map((n) => n.id));
      d.addBlankPolicy(at, {
        name,
        description: item.description,
        bidirectional: item.bidirectional,
        protocol: item.protocol,
        ports: item.ports,
      });
      let created: Node | undefined;
      for (let i = 0; i < 20 && !created; i++) {
        await settle();
        created = d.reactFlow.getNodes().find((n) => !before.has(n.id));
        if (!created) await wait(25);
      }
      if (!created) {
        return fail(
          t("assistant.canvasPolicyDidNotAppear", {
            hasName: name ? "true" : "false",
            name: name ?? "",
          }),
        );
      }
      const nodeId = created.id;
      markByAssistant(d, [nodeId]);

      const ranges = takesPorts(item.protocol) ? item.portRanges ?? [] : [];
      if (ranges.length > 0) {
        const narrowing = { node: nodeId, ports: item.ports ?? [], portRanges: ranges };
        for (let attempt = 0; attempt < 3; attempt++) {
          const applied = editPolicy(narrowing, d);
          if (!applied.ok) break;
          await settle();
          if (samePortRanges(policyOn(nodeId, d)?.rules?.[0]?.port_ranges, ranges)) break;
          await wait(25);
        }
      }

      const rule = policyOn(nodeId, d)?.rules?.[0];
      if (!rule) {
        return {
          ...fail(
            t("assistant.canvasPolicyNotReadable", {
              hasName: name ? "true" : "false",
              name: name ?? "",
            }),
          ),
          nodeId,
        };
      }
      const narrowed = rule.protocol !== "all";
      const holds = narrowed
        ? `${rule.protocol}${
            takesPorts(rule.protocol)
              ? portsLabel(rule.ports ?? [], rule.port_ranges, t)
              : t("assistant.canvasPortsAll")
          }`
        : t("assistant.canvasAllProtocolsAllPorts");
      if (!samePortRanges(rule.port_ranges, ranges)) {
        return {
          ...fail(
            t("assistant.canvasPortRangesDidNotLand", {
              hasName: name ? "true" : "false",
              name: name ?? "",
              holds,
            }),
          ),
          nodeId,
        };
      }
      return ok(
        t("assistant.canvasAddedPolicy", {
          empty: narrowed ? "false" : "true",
          direction: rule.bidirectional === false ? "oneWay" : "twoWay",
          hasName: name ? "true" : "false",
          name: name ?? "",
          holds,
          narrowed: narrowed ? "true" : "false",
        }),
        nodeId,
      );
    }

    case "existing_policy": {
      const policy = d.data.policies?.find((p: Policy) => p.id === ref);
      if (!policy) return fail(t("assistant.canvasNoPolicyMatch", { ref: ref ?? "(no ref)" }));
      d.dropExistingPolicy(policy, at);
      return ok(
        t("assistant.canvasAddedExistingPolicy", { name: policy.name }),
      );
    }

    case "new_network": {
      const nodeId = d.addDraftNetwork(
        at,
        name ? { name, description: item.description } : undefined,
      );
      return ok(
        t("assistant.canvasAddedNewNetwork", {
          hasName: name ? "true" : "false",
          name: name ?? "",
        }),
        nodeId,
      );
    }

    case "existing_network": {
      const network = d.data.networks?.find((n: Network) => n.id === ref);
      if (!network) return fail(t("assistant.canvasNoNetworkMatch", { ref: ref ?? "(no ref)" }));
      if (onCanvas(`network-${network.id}`, d))
        return fail(t("assistant.canvasNetworkAlreadyOnCanvas", { name: network.name }));
      return ok(
        t("assistant.canvasAddedExistingNetwork", { name: network.name }),
        d.dropExistingNetwork(network, at),
      );
    }

    case "new_resource": {
      if (!item.address) {
        return fail(
          t("assistant.canvasResourceNeedsAddress"),
        );
      }
      const frame = item.network
        ? d.reactFlow
            .getNodes()
            .find((n) => n.id === item.network && isFrameNode(n))
        : undefined;
      if (item.network && !frame)
        return fail(t("assistant.canvasNoNetworkFrameMatch", { network: item.network }));
      const nodeId = frame
        ? d.addResourceToFrame(frame.id)
        : d.addDraftResource(at, {
            name,
            address: item.address,
            description: item.description,
          });
      if (!nodeId) return fail(t("assistant.canvasCouldNotAddResource"));
      await settle();
      const network = frame ? frameRef(frame) : { name: "" };
      d.saveDraftResource({
        nodeId,
        name: name ?? "Resource",
        address: item.address,
        description: item.description,
        groupIds: [],
        network,
      });
      return ok(
        t("assistant.canvasAddedResource", {
          hasFrame: frame ? "true" : "false",
          network: network.name,
        }),
        nodeId,
      );
    }

    // Blocks until the operator saves or dismisses the Connect Provider modal:
    // a later step may connect a policy to this node.
    case "new_provider": {
      const off = agentNetworkOff(d);
      if (off) return off;
      const unbootstrappable = noClusterToBootstrap(await bootstrapCluster(deps), t);
      if (unbootstrappable) return unbootstrappable;
      const outcome = await d.requestProvider(at);
      if (!outcome) {
        return fail(
          t("assistant.canvasProviderDialogDismissed"),
        );
      }
      await settle();
      return ok(
        t("assistant.canvasConnectedProvider", { name: outcome.name }),
        outcome.nodeId,
      );
    }

    case "existing_provider": {
      const off = agentNetworkOff(d);
      if (off) return off;
      const provider = d.agentProviders?.find((p: AIProvider) => p.id === ref);
      if (!provider) return fail(t("assistant.canvasNoProviderMatch", { ref: ref ?? "(no ref)" }));
      const nodeId = `provider-${provider.id}`;
      if (onCanvas(nodeId, d))
        return fail(t("assistant.canvasProviderAlreadyOnCanvas", { name: provider.name }));
      d.placeProviderNode(
        {
          id: provider.id,
          providerId: provider.providerId,
          name: provider.name,
          upstreamUrl: provider.upstreamUrl,
          enabled: provider.status !== "disabled",
        },
        at,
      );
      return ok(t("assistant.canvasAddedProvider", { name: provider.name }), nodeId);
    }

    case "new_agent_policy": {
      const off = agentNetworkOff(d);
      if (off) return off;
      const nodeId = d.addBlankAgentPolicy(at, {
        name,
        description: item.description,
      });
      await settle();
      markByAssistant(d, [nodeId]);
      return ok(
        t("assistant.canvasAddedAgentPolicy", {
          hasName: name ? "true" : "false",
          name: name ?? "",
        }),
        nodeId,
      );
    }

    case "existing_agent_policy": {
      const off = agentNetworkOff(d);
      if (off) return off;
      const policy = d.agentPolicies?.find((p: AgentPolicy) => p.id === ref);
      if (!policy) return fail(t("assistant.canvasNoAgentPolicyMatch", { ref: ref ?? "(no ref)" }));
      const nodeId = `agent-policy-${policy.id}`;
      if (onCanvas(nodeId, d))
        return fail(t("assistant.canvasAgentPolicyAlreadyOnCanvas", { name: policy.name }));
      d.drawAgentPolicyOnCanvas(policy, at);
      await settle();
      return ok(
        t("assistant.canvasAddedExistingAgentPolicy", { name: policy.name }),
        nodeId,
      );
    }

    default:
      return fail(t("assistant.canvasUnknownKind", { kind }));
  }
}

const agentNetworkOff = (d: BridgeDeps): AgentStepResult | null =>
  d.agentNetworkEnabled
    ? null
    : fail(
        d.t("assistant.canvasAgentNetworkOff"),
      );

const CLUSTER_WAIT_MS = 8000;

async function bootstrapCluster(deps: Deps): Promise<BridgeDeps["bootstrapCluster"]> {
  deps().bootstrapCluster.request();
  const deadline = Date.now() + CLUSTER_WAIT_MS;
  while (!deps().bootstrapCluster.ready && Date.now() < deadline) await wait(50);
  return deps().bootstrapCluster;
}

const noClusterToBootstrap = (
  cluster: BridgeDeps["bootstrapCluster"],
  t: Translate,
): AgentStepResult | null => {
  const { ready, bootstrapped, canReadDomains, noClustersAvailable, clustersLackPrivateCapability } =
    cluster;
  if (!ready || bootstrapped || !noClustersAvailable) return null;
  if (!canReadDomains) {
    return fail(
      t("assistant.canvasClusterNotReadable"),
    );
  }
  return fail(
    clustersLackPrivateCapability
      ? t("assistant.canvasClustersLackCapability")
      : t("assistant.canvasNoCluster"),
  );
};

// A draft resource's `data.resource` has no id (`getDraftResource` synthesizes
// it), and `addMemberToGroup` silently drops a member without an `itemId`.
function resolveMember(
  id: string,
  d: BridgeDeps,
): {
  peer?: Peer;
  resource?: NetworkResource;
  itemId?: string;
  nodeId?: string;
} {
  const node = d.reactFlow
    .getNodes()
    .find(
      (n) =>
        n.id === id ||
        (n.data as { peer?: Peer })?.peer?.id === id ||
        getDraftResource(n)?.id === id ||
        (n.data as { resource?: NetworkResource })?.resource?.id === id,
    );
  const peer =
    (node?.data as { peer?: Peer })?.peer ??
    getPlaceholderPeer(node) ??
    d.data.peers?.find((p: Peer) => p.id === id);
  const resource = peer
    ? undefined
    : getDraftResource(node) ??
      (node?.data as { resource?: NetworkResource })?.resource ??
      d.data.networkResources?.find((r: NetworkResource) => r.id === id);
  return {
    peer,
    resource,
    itemId: peer?.id ?? resource?.id,
    nodeId: node?.id,
  };
}

async function fillGroup(
  groupNodeId: string,
  members: string[],
  d: BridgeDeps,
): Promise<number> {
  let group: Node | undefined;
  for (let i = 0; i < 20 && !group; i++) {
    await settle();
    group = d.reactFlow.getNodes().find((n) => n.id === groupNodeId);
    if (!group) await wait(25);
  }
  if (!group) return 0;

  let added = 0;
  for (const member of members) {
    const { peer, resource, itemId, nodeId } = resolveMember(member, d);
    if (!itemId) continue;
    if (peer && group.type === NodeType.ResourceGroupNode) continue;

    d.addMemberToGroup(group, {
      peer,
      resource,
      itemId,
      draggedNodeId: nodeId,
      keepFramedCard: true,
    });
    // Counted from the canvas: `addMemberToGroup`'s early returns are silent.
    for (let i = 0; i < 20; i++) {
      await settle();
      const after = d.reactFlow.getNodes().find((n) => n.id === groupNodeId);
      if (after && groupContainsItem(after, itemId)) {
        added += 1;
        break;
      }
      await wait(25);
    }
  }
  return added;
}

// ── per-node actions ─────────────────────────────────────────────────────────

async function nodeOne(
  action: AgentNodeAction,
  deps: Deps,
): Promise<AgentStepResult> {
  const d = deps();
  const t = d.t;
  const target = d.reactFlow.getNodes().find((n) => n.id === action.node);

  if (!target && action.action === "add_to_group") {
    if (!d.draft.isDraft) return fail(t("assistant.canvasGroupMembershipDraft"));
    return assignEntityToGroup(action, d);
  }

  if (!target) return fail(t("assistant.canvasNothingWithId", { id: action.node }));

  const draftOnly = (): AgentStepResult | null =>
    d.draft.isDraft
      ? null
      : fail(
          t("assistant.canvasDraftOnlyAction", { action: action.action }),
        );

  switch (action.action) {
    case "focus":
      d.setSelectedDestinationGroup("");
      d.setFocusedNodeId(target.id);
      return ok(t("assistant.canvasFocused", { node: refOf(target) }));

    case "unfocus":
      d.setFocusedNodeId("");
      return ok(t("assistant.canvasClearedFocus"));

    case "details": {
      if (isGroupNode(target)) {
        const group = getNodeGroup(target);
        d.setSelectedPeerPanel("");
        d.setSelectedDestinationGroup(group?.id || target.id);
        return ok(t("assistant.canvasOpenedDetailsPanel", { name: group?.name ?? "" }));
      }
      const peer =
        (target.data as { peer?: Peer })?.peer ?? getPlaceholderPeer(target);
      if (peer?.id) {
        d.setSelectedDestinationGroup("");
        d.setSelectedPeerPanel(peer.id);
        return ok(t("assistant.canvasOpenedGroupsPanel", { node: refOf(target) }));
      }
      return fail(t("assistant.canvasNoDetailsPanel"));
    }

    case "move": {
      const blocked = draftOnly();
      if (blocked) return blocked;
      if (!action.position) return fail(t("assistant.canvasMoveNeedsPosition"));
      const position = action.position;
      d.reactFlow.setNodes((prev) =>
        prev.map((n) => (n.id === target.id ? { ...n, position } : n)),
      );
      return ok(t("assistant.canvasMoved", { node: refOf(target) }));
    }

    case "rename": {
      const blocked = draftOnly();
      if (blocked) return blocked;
      const name = action.name?.trim();
      if (!name) return fail(t("assistant.canvasRenameNeedsName"));
      return rename(target, name, d);
    }

    case "enable":
    case "disable": {
      const blocked = draftOnly();
      if (blocked) return blocked;
      if (target.type !== NodeType.ResourceNode) {
        return fail(
          t("assistant.canvasOnlyResourcesToggle"),
        );
      }
      d.setResourceEnabled(target.id, action.action === "enable");
      return ok(
        t("assistant.canvasToggled", {
          state: action.action === "enable" ? "enabled" : "disabled",
          node: refOf(target),
        }),
      );
    }

    case "remove": {
      const blocked = draftOnly();
      if (blocked) return blocked;
      if (!d.canRemoveNode(target)) {
        return fail(
          t("assistant.canvasCannotRemove", { node: refOf(target) }),
        );
      }
      const keyed = liveSetupKeyRefusal(target, d);
      if (keyed) return fail(keyed);
      const before = policyState(d);
      d.removeNode(target);
      if (isPolicyCard(target)) {
        return ok(t("assistant.canvasRemovedFromDraft", { node: refOf(target) }));
      }
      const caused = await policyFallout(before, deps);
      return ok(
        t("assistant.canvasRemovedFromCanvas", {
          node: refOf(target),
          fallout: caused || t("assistant.canvasNoPolicyChangedDelete"),
        }),
      );
    }

    case "delete": {
      const blocked = draftOnly();
      if (blocked) return blocked;
      const refused = deleteRefusal(target, d);
      if (refused) return fail(refused);
      const before = policyState(d);
      const result = deleteInDraft(target, d);
      if (isPolicyCard(target)) return result;
      const caused = await policyFallout(before, deps);
      return ok(
        t("assistant.canvasDeletedWithFallout", {
          detail: result.detail,
          fallout: caused || t("assistant.canvasNoPolicyChanged"),
        }),
      );
    }

    case "add_to_group": {
      const blocked = draftOnly();
      if (blocked) return blocked;
      const group = d.reactFlow.getNodes().find((n) => n.id === action.group);
      if (!group || !isGroupNode(group))
        return fail(t("assistant.canvasNotAGroupNode", { group: action.group ?? "(no group)" }));
      const { peer, resource, itemId } = resolveMember(target.id, d);
      if (!itemId)
        return fail(t("assistant.canvasOnlyPeersJoinGroup"));
      if (peer && group.type === NodeType.ResourceGroupNode)
        return fail(
          t("assistant.canvasPeerIntoResourceGroup", { node: refOf(target) }),
        );
      d.addMemberToGroup(group, {
        peer,
        resource,
        itemId,
        draggedNodeId: target.id,
        keepFramedCard: true,
      });
      let filled: Node | undefined;
      for (let i = 0; i < 20; i++) {
        await settle();
        filled = d.reactFlow.getNodes().find((n) => n.id === group.id);
        if (filled && groupContainsItem(filled, itemId)) break;
        await wait(25);
      }
      if (!filled || !groupContainsItem(filled, itemId))
        return fail(
          t("assistant.canvasDidNotJoin", {
            node: refOf(target),
            name: getNodeGroup(group)?.name ?? "",
          }),
        );
      const kept = onCanvas(target.id, d);
      return ok(
        t("assistant.canvasAddedToGroup", {
          node: refOf(target),
          name: getNodeGroup(group)?.name ?? "",
          kept: kept ? "framed" : "card",
        }),
      );
    }

    case "route_network": {
      const blocked = draftOnly();
      if (blocked) return blocked;
      const frame = d.reactFlow
        .getNodes()
        .find((n) => n.id === action.network && isFrameNode(n));
      if (!frame)
        return fail(t("assistant.canvasNotANetworkFrame", { network: action.network ?? "(no network)" }));

      const group = isGroupNode(target) ? getNodeGroup(target) : undefined;
      const peer = group
        ? undefined
        : (target.data as { peer?: Peer })?.peer ?? getPlaceholderPeer(target);
      if (!peer && !group)
        return fail(t("assistant.canvasOnlyPeerOrGroupRoutes"));

      d.addRouterFromSelection({
        networkNodeId: frame.id,
        peer,
        peerGroups: group ? [group] : [],
        metric: 9999,
        masquerade: true,
        enabled: true,
      });
      const network = (frame.data as { network?: Network })?.network;
      const pending = peer && isPlaceholderPeer(peer);
      return ok(
        t("assistant.canvasNowRoutes", {
          node: refOf(target),
          network: network?.name ?? t("assistant.canvasTheNetwork"),
          pending: pending ? "true" : "false",
        }),
      );
    }

    default:
      return fail(t("assistant.canvasUnknownNodeAction", { action: action.action }));
  }
}

function rename(target: Node, name: string, d: BridgeDeps): AgentStepResult {
  const t = d.t;
  if (isGroupNode(target)) {
    const group = getNodeGroup(target);
    if (isSystemAllGroup(group, d)) {
      return fail(t("assistant.canvasAllNotRenamable"));
    }
    if (!canRenameGroup(group)) {
      return fail(
        t("assistant.canvasIdpGroupNotRenamable", { name: group?.name ?? "" }),
      );
    }
    const taken = groupNameTaken(name, d, target.id);
    if (taken) return fail(taken);
    d.renameGroup(target, name);
    return ok(t("assistant.canvasRenamedGroup", { from: group?.name ?? "", to: name }));
  }
  if ((target.data as { placeholderKind?: string })?.placeholderKind) {
    d.renamePlaceholder(target.id, name);
    return ok(t("assistant.canvasRenamedPlaceholder", { name }));
  }
  if (target.id.startsWith("resource-new-")) {
    d.renameResource(target.id, name);
    return ok(t("assistant.canvasRenamedResource", { name }));
  }
  if (isDraftNetworkNode(target)) {
    d.renameDraftNetwork(target, name);
    return ok(t("assistant.canvasRenamedNetwork", { name }));
  }
  if (canRenamePeerNode(target)) {
    return fail(
      t("assistant.canvasPeerRenameNotDraft"),
    );
  }
  return fail(
    t("assistant.canvasCannotRename", { node: refOf(target) }),
  );
}

function isSystemAllGroup(group: Group | undefined, d: BridgeDeps): boolean {
  if (!group) return false;
  if (isAllGroup(group)) return true;
  return (
    !!group.id &&
    isAllGroup(d.data.groups?.find((g: Group) => g.id === group.id))
  );
}

function liveSetupKeyRefusal(
  target: Node,
  d: BridgeDeps,
  guarded = liveSetupKeyGuards(d.reactFlow.getNodes()),
): string | null {
  if (!guarded.has(target.id)) return null;
  return d.t("assistant.canvasSetupKeyGuard", {
    node: refOf(target),
    where: holdsLiveSetupKey(target.data) ? "self" : "row",
  });
}

function deleteRefusal(
  target: Node,
  d: BridgeDeps,
  guarded?: Set<string>,
): string | null {
  const t = d.t;
  if (isGroupNode(target)) {
    const group = getNodeGroup(target);
    if (isSystemAllGroup(group, d)) {
      return t("assistant.canvasAllNotDeletable");
    }
    if (group && !isNewGroup(group) && !d.canDeleteGroup(group)) {
      return t("assistant.canvasGroupNotDeletable", { name: group.name });
    }
  }
  const keyed = liveSetupKeyRefusal(target, d, guarded);
  if (keyed) return keyed;
  if (isGroupNode(target)) return null;
  if (isExistingResource(target)) return null;
  return d.canRemoveNode(target) ? null : t("assistant.canvasCannotBeRemoved", { node: refOf(target) });
}

const isExistingResource = (target: Node) =>
  target.type === NodeType.ResourceNode &&
  !target.id.startsWith("resource-new-");

function deleteInDraft(target: Node, d: BridgeDeps): AgentStepResult {
  const t = d.t;
  if (isGroupNode(target)) {
    const group = getNodeGroup(target);
    d.deleteGroup(target);
    return ok(
      isNewGroup(group)
        ? t("assistant.canvasRemovedDraftGroup", { name: group?.name ?? "" })
        : t("assistant.canvasMarkedGroupForDeletion", { name: group?.name ?? "" }),
    );
  }
  if (isExistingResource(target)) {
    d.deleteResource(target.id);
    return ok(t("assistant.canvasMarkedForDeletion", { node: refOf(target) }));
  }
  d.removeNode(target);
  return ok(t("assistant.canvasRemovedFromDraft", { node: refOf(target) }));
}

const isPolicyCard = (node: Node) =>
  node.type === NodeType.PolicyNode || node.type === NodeType.AgentPolicyNode;

type PolicyState = {
  changes: BridgeDeps["changes"];
  canvas: Map<string, CanvasPolicy>;
};

function canvasPolicies(d: BridgeDeps): PolicyState["canvas"] {
  const edges = d.reactFlow.getEdges();
  const found = new Map<string, CanvasPolicy>();
  d.reactFlow.getNodes().forEach((n) => {
    if (n.type === NodeType.PolicyNode) {
      const policy = (n.data as { policy?: Policy })?.policy;
      if (!policy) return;
      found.set(n.id, {
        name: policy.name,
        key: policySidesKey(policy),
        existing: !n.id.startsWith("policy-new-"),
        entity: policyEntityKey("policy", policy.id ?? n.id),
      });
    }
    if (n.type === NodeType.AgentPolicyNode) {
      const data = n.data as { id?: string; name?: string };
      const ends = edges
        .filter((e) => e.source === n.id || e.target === n.id)
        .map((e) => (e.source === n.id ? `>${e.target}` : `<${e.source}`))
        .sort();
      found.set(n.id, {
        name: data?.name ?? "Agent policy",
        key: JSON.stringify(ends),
        existing: !data?.id?.startsWith("new-"),
        entity: policyEntityKey("agent", data?.id ?? n.id),
      });
    }
  });
  return found;
}

const policyState = (d: BridgeDeps): PolicyState => ({
  changes: d.changes,
  canvas: canvasPolicies(d),
});

async function policyFallout(
  before: PolicyState,
  deps: Deps,
): Promise<string> {
  await settle();
  await settle();
  const d = deps();
  const stripped = strippedCanvasPolicies(before.canvas, canvasPolicies(d));
  markByAssistant(
    d,
    stripped.map((p) => p.id),
  );
  return consequencesText(
    policyConsequences(before.changes, d.changes),
    stripped,
    d.t,
  );
}

function markByAssistant(d: BridgeDeps, nodeIds: string[]): string[] {
  const fresh = d.reactFlow
    .getNodes()
    .filter(
      (n) =>
        nodeIds.includes(n.id) &&
        isPolicyCard(n) &&
        !(n.data as { byAssistant?: boolean })?.byAssistant,
    )
    .map((n) => n.id);
  setByAssistant(d, fresh, true);
  return fresh;
}

const unmarkByAssistant = (d: BridgeDeps, nodeIds: string[]) =>
  setByAssistant(d, nodeIds, false);

function setByAssistant(d: BridgeDeps, nodeIds: string[], value: boolean) {
  if (nodeIds.length === 0) return;
  d.reactFlow.setNodes((prev) => {
    const stale = (n: Node) =>
      nodeIds.includes(n.id) &&
      !!(n.data as { byAssistant?: boolean })?.byAssistant !== value;
    if (!prev.some(stale)) return prev;
    return prev.map((n) =>
      stale(n) ? { ...n, data: { ...n.data, byAssistant: value || undefined } } : n,
    );
  });
}

function laneFor(kind: AgentAddItem["kind"], role?: AgentAddItem["role"]): Lane {
  if (kind === "new_policy" || kind === "existing_policy") return "center";
  if (kind === "new_agent_policy" || kind === "existing_agent_policy")
    return "center";
  if (kind === "new_provider" || kind === "existing_provider") return "right";
  if (role === "source") return "left";
  if (role === "destination") return "right";
  if (
    kind === "new_network" ||
    kind === "existing_network" ||
    kind === "new_resource"
  ) {
    return "right";
  }
  if (kind === "new_group" || kind === "existing_group") {
    return placement.left > placement.right ? "right" : "left";
  }
  return "left";
}

function nextPlacement(
  kind: AgentAddItem["kind"],
  role: AgentAddItem["role"],
  d: BridgeDeps,
): { x: number; y: number; lane: Lane } {
  if (!placement.anchor) {
    const top = d.reactFlow.getNodes().filter((n) => !n.parentId);
    if (top.length === 0) {
      placement.anchor = { x: 0, y: 0 };
    } else {
      const xs = top.map((n) => n.position.x);
      const ys = top.map((n) => n.position.y + (n.measured?.height ?? 120));
      placement.anchor = {
        x: (Math.min(...xs) + Math.max(...xs)) / 2,
        y: Math.max(...ys) + 260,
      };
    }
  }
  const lane = laneFor(kind, role);
  const index = placement[lane]++;
  return {
    x: placement.anchor.x + LANE_X[lane],
    y: placement.anchor.y + index * LANE_PITCH,
    lane,
  };
}

function frameBuildArea(d: BridgeDeps, lane: Lane) {
  if (!placement.anchor) return;
  const at = LANE_X[lane];
  const span = placement.framed;
  if (span && at >= span.min && at <= span.max) return;
  const min = Math.min(at, span?.min ?? at);
  const max = Math.max(at, span?.max ?? at);
  placement.framed = { min, max };
  const { x, y } = placement.anchor;
  void d.reactFlow.fitBounds(
    {
      x: x + min - BUILD_AREA_MARGIN,
      y: y - BUILD_AREA_MARGIN,
      width: max - min + BUILD_AREA_MARGIN * 2 + 300, // plus one node width
      height: BUILD_AREA_HEIGHT,
    },
    { duration: 500 },
  );
}

async function revealNode(nodeId: string, d: BridgeDeps) {
  // React Flow computes fit bounds from measured nodes only, so fitting before
  // the new node is measured leaves it out.
  for (let i = 0; i < 12; i++) {
    const n = d.reactFlow.getNodes().find((x) => x.id === nodeId);
    if ((n?.measured?.width ?? 0) > 0 || Number(n?.style?.width) > 0) break;
    await nextFrame();
  }

  const node = d.reactFlow.getNodes().find((n) => n.id === nodeId);
  if (!node) return;
  const pane = document.querySelector<HTMLElement>(".react-flow");
  const rect = pane?.getBoundingClientRect();
  if (!rect || rect.width === 0) return;

  const vp = d.reactFlow.getViewport();
  // `||`, not `??`: `Number(undefined)` is NaN, which `??` lets through.
  const width = node.measured?.width || Number(node.style?.width) || 200;
  const height = node.measured?.height || Number(node.style?.height) || 100;
  const cx = node.position.x + width / 2;
  const cy = node.position.y + height / 2;
  const screenX = cx * vp.zoom + vp.x;
  const screenY = cy * vp.zoom + vp.y;
  const margin = 80;
  const visible =
    screenX > margin &&
    screenY > margin &&
    screenX < rect.width - margin &&
    screenY < rect.height - margin;
  if (visible) return;

  void d.reactFlow.fitView({
    nodes: d.reactFlow.getNodes().filter((n) => !n.hidden && !n.parentId),
    padding: 0.15,
    duration: 500,
    maxZoom: 0.8,
  });
}

// Not `addMemberToGroup`: a user's membership lives on the user (`auto_groups`),
// and that writer silently ignores anything but a peer or resource.
function assignUserToGroup(
  user: { id?: string; name?: string; email?: string; auto_groups?: string[] },
  group: Node,
  d: BridgeDeps,
): AgentStepResult {
  const t = d.t;
  const groupData = getNodeGroup(group);
  const label = user.name || user.email || user.id || t("assistant.canvasThatUser");
  if (!user.id) return fail(t("assistant.canvasUserHasNoId", { label }));

  const ref = groupData?.id || (d.draft.isDraft ? groupData?.name : undefined);
  if (!ref)
    return fail(
      t("assistant.canvasCannotReferenceGroup", {
        hasName: groupData?.name ? "true" : "false",
        name: groupData?.name ?? "",
      }),
    );

  // A draft group has no id yet, so the ref above is its name. The changeset
  // wins over `auto_groups`, which misses groups added earlier in this draft.
  const pending = d.changes.find(
    (c) => c.type === "update-user-groups" && c.userId === user.id,
  );
  const current =
    pending?.type === "update-user-groups"
      ? pending.groupRefs
      : (user.auto_groups ?? []);
  if (current.includes(ref)) {
    return ok(
      t("assistant.canvasUserAlreadyInGroup", { label, name: groupData?.name ?? "" }),
    );
  }

  d.trackUpdateUserGroups({
    userId: user.id,
    name: label,
    baseGroupRefs: user.auto_groups ?? [],
    groupRefs: [...current, ref],
    addedGroupNames: [groupData?.name ?? ""],
    removedGroupNames: [],
  });
  return ok(t("assistant.canvasAddedUserToGroup", { label, name: groupData?.name ?? "" }));
}

async function assignEntityToGroup(
  action: AgentNodeAction,
  d: BridgeDeps,
): Promise<AgentStepResult> {
  const t = d.t;
  const group = d.reactFlow.getNodes().find((n) => n.id === action.group);
  if (!group || !isGroupNode(group))
    return fail(t("assistant.canvasNotAGroupNode", { group: action.group ?? "(no group)" }));

  const peer = d.data.peers?.find((p: Peer) => p.id === action.node);
  const resource = peer
    ? undefined
    : d.data.networkResources?.find(
        (r: NetworkResource) => r.id === action.node,
      );
  if (!peer && !resource) {
    const user = d.data.users?.find((u) => u.id === action.node);
    if (user) return assignUserToGroup(user, group, d);
  }
  if (!peer && !resource) {
    return fail(
      t("assistant.canvasNotAPeerResourceOrUser", { node: action.node }),
    );
  }

  const itemId = action.node;
  if (groupContainsItem(group, itemId)) {
    return ok(
      t("assistant.canvasAlreadyInGroup", { name: getNodeGroup(group)?.name ?? "" }),
    );
  }

  const card = d.reactFlow.getNodes().find((n) => {
    if (peer) {
      const nodePeer =
        (n.data as { peer?: Peer })?.peer ?? getPlaceholderPeer(n);
      return nodePeer?.id === peer.id;
    }
    return (
      (n.data as { resource?: NetworkResource })?.resource?.id === resource?.id
    );
  });

  d.addMemberToGroup(group, {
    peer,
    resource,
    itemId: action.node,
    draggedNodeId: card?.id,
    keepFramedCard: true,
  });
  const what = peer ? card?.id ?? action.node : `“${resource?.name}”`;
  let filled: Node | undefined;
  for (let i = 0; i < 20; i++) {
    await settle();
    filled = d.reactFlow.getNodes().find((n) => n.id === group.id);
    if (filled && groupContainsItem(filled, itemId)) break;
    await wait(25);
  }
  if (!filled || !groupContainsItem(filled, itemId)) {
    return fail(
      t("assistant.canvasJoinRefused", {
        what,
        name: getNodeGroup(group)?.name ?? "",
      }),
    );
  }
  return ok(
    t("assistant.canvasAddedEntityToGroup", {
      what,
      name: getNodeGroup(group)?.name ?? "",
      kept: card ? "card" : "plain",
    }),
  );
}

function groupNameTaken(
  name: string,
  d: BridgeDeps,
  exceptNodeId?: string,
): string | null {
  if (name.trim().toLowerCase() === "all")
    return d.t("assistant.canvasAllNameReserved");
  const own = exceptNodeId
    ? getNodeGroup(d.reactFlow.getNodes().find((n) => n.id === exceptNodeId))
    : undefined;
  const ownName = own?.name;
  const clash =
    d.data.groups?.some(
      (g: Group) => g.name === name && !(own?.id && g.id === own.id),
    ) ||
    d.reactFlow
      .getNodes()
      .some((n) => n.id !== exceptNodeId && getNodeGroup(n)?.name === name) ||
    d.changes.some(
      (c) =>
        c.type === "create-group" &&
        c.name === name &&
        c.clientId !== exceptNodeId &&
        c.name !== ownName,
    );
  return clash
    ? d.t("assistant.canvasGroupNameTaken", { name })
    : null;
}

function destinationIsResourceOnly(
  rule: Policy["rules"][number],
  d: BridgeDeps,
): boolean {
  if (rule.destinationResource) return true;
  const destinations = (rule.destinations ?? []) as (Group | string)[];
  if (destinations.length === 0) return false;
  return destinations.every((entry) => {
    const group =
      typeof entry === "string"
        ? d.data.groups?.find((g: Group) => g.id === entry)
        : entry;
    const peers = group?.peers_count ?? (group?.peers as unknown[] | undefined)?.length ?? 0;
    const resources =
      group?.resources_count ?? (group?.resources as unknown[] | undefined)?.length ?? 0;
    return resources > 0 && peers === 0;
  });
}

const policyOn = (nodeId: string, d: BridgeDeps): Policy | undefined =>
  (d.reactFlow.getNodes().find((n) => n.id === nodeId)?.data as { policy?: Policy })?.policy;

const takesPorts = (protocol: string | undefined) =>
  protocol === "tcp" || protocol === "udp";

const portsGiven = (edit: AgentPolicyEdit) =>
  edit.ports !== undefined || edit.portRanges !== undefined;

function editLanded(edit: AgentPolicyEdit, policy: Policy | undefined): boolean {
  const rule = policy?.rules?.[0];
  if (!rule) return false;
  if (edit.protocol !== undefined && rule.protocol !== edit.protocol) return false;
  if (portsGiven(edit) && takesPorts(rule.protocol)) {
    if ((rule.ports ?? []).join(",") !== (edit.ports ?? []).join(",")) return false;
    if (!samePortRanges(rule.port_ranges, edit.portRanges)) return false;
  }
  if (edit.bidirectional !== undefined && rule.bidirectional !== edit.bidirectional) return false;
  return true;
}

function editPolicy(edit: AgentPolicyEdit, d: BridgeDeps): AgentStepResult {
  const t = d.t;
  const node = d.reactFlow.getNodes().find((n) => n.id === edit.node);
  const current = (node?.data as { policy?: Policy })?.policy;
  if (!node || !current)
    return fail(t("assistant.canvasNotAPolicy", { node: edit.node }));

  const rule = current.rules?.[0];
  if (!rule) return fail(t("assistant.canvasNoRuleToEdit"));

  if (edit.bidirectional === true && destinationIsResourceOnly(rule, d)) {
    return fail(
      t("assistant.canvasDestinationResourceOneWay"),
    );
  }

  const protocol = edit.protocol ?? rule.protocol;
  const given = portsGiven(edit);
  // The API rejects ports on anything but TCP/UDP, so a switch away clears them.
  const portsAllowed = takesPorts(protocol);
  if (given && !portsAllowed) {
    return fail(
      t("assistant.canvasPortsNeedTcpUdp", { protocol }),
    );
  }

  let ports: string[] = [];
  let ranges: PortRange[] = [];
  if (portsAllowed) {
    ports = given ? edit.ports ?? [] : rule.ports ?? [];
    ranges = given ? edit.portRanges ?? [] : rule.port_ranges ?? [];
  }

  const next: Policy = {
    ...current,
    name: edit.name ?? current.name,
    description: edit.description ?? current.description,
    enabled: edit.enabled ?? current.enabled,
    rules: [
      {
        ...rule,
        name: edit.name ?? rule.name,
        description: edit.description ?? rule.description,
        enabled: edit.enabled ?? rule.enabled,
        protocol,
        ports,
        port_ranges: ranges.length > 0 ? ranges : undefined,
        bidirectional: edit.bidirectional ?? rule.bidirectional,
      },
      ...(current.rules?.slice(1) ?? []),
    ],
  };

  d.updateDraftPolicy(next);

  const landed = `${protocol}${portsLabel(ports, ranges, t)}${
    next.rules?.[0]?.bidirectional ? t("assistant.canvasBothDirections") : ""
  }`;
  return ok(
    t("assistant.canvasUpdatedPolicy", {
      name: next.name,
      disabled: edit.enabled === false ? "true" : "false",
      landed,
    }),
    node.id,
  );
}

// ── describing the canvas ────────────────────────────────────────────────────

const KINDS: Record<string, AgentNodeKind> = {
  [NodeType.PeerNode]: "peer",
  [NodeType.SourcePeerNode]: "peer",
  [NodeType.ExpandedGroupPeer]: "peer",
  [NodeType.GroupNode]: "group",
  [NodeType.SourceGroupNode]: "group",
  [NodeType.DestinationGroupNode]: "group",
  [NodeType.PolicyNode]: "policy",
  [NodeType.NetworkNode]: "network",
  [NodeType.ResourceNode]: "resource",
  [NodeType.DestinationResourceNode]: "resource",
  [NodeType.ResourceGroupNode]: "resource-group",
  [NodeType.ProviderNode]: "provider",
  [NodeType.AgentPolicyNode]: "agent-policy",
  [NodeType.SelectPeerNode]: "selector",
  [NodeType.SelectGroupNode]: "selector",
  [NodeType.SelectUserNode]: "selector",
};

function labelOf(node: Node): string {
  const data = node.data as {
    peer?: { name?: string };
    group?: { name?: string };
    policy?: { name?: string };
    network?: { name?: string };
    resource?: { name?: string };
    placeholderName?: string;
    name?: string;
  };
  return (
    data?.placeholderName ??
    data?.peer?.name ??
    data?.group?.name ??
    data?.policy?.name ??
    data?.network?.name ??
    data?.resource?.name ??
    data?.name ??
    node.id
  );
}

// Peer names must not leave the browser, so a peer is named by its node id,
// which the caller swaps for a token.
function refOf(node: Node): string {
  const kind = KINDS[node.type ?? ""] ?? "other";
  const placeholder = (node.data as { placeholderKind?: string })
    ?.placeholderKind;
  if (kind === "peer" && !placeholder) return node.id;
  return `“${labelOf(node)}”`;
}

function entityOf(node: Node): AgentNode["entity"] {
  // Checked by node type: provider and agent-policy cards keep their record id
  // in `data.id`, which other cards use for something else.
  const type = KINDS[node.type ?? ""] ?? "other";
  if (type === "provider" || type === "agent-policy") {
    const recordId = (node.data as { id?: string })?.id;
    if (!recordId || recordId.startsWith("new-")) return undefined;
    return {
      kind: type === "provider" ? "provider" : "agent_policy",
      id: recordId,
    };
  }
  const data = node.data as {
    peer?: { id?: string };
    group?: { id?: string };
    policy?: { id?: string };
    network?: { id?: string };
    resource?: { id?: string };
  };
  const pairs = [
    ["peer", data?.peer?.id],
    ["group", data?.group?.id],
    ["policy", data?.policy?.id],
    ["network", data?.network?.id],
    ["resource", data?.resource?.id],
  ] as const;
  for (const [kind, id] of pairs) {
    if (id && !id.startsWith("new-")) return { kind, id };
  }
  return undefined;
}

function describeNode(
  node: Node,
  d: BridgeDeps,
  guarded: Set<string>,
): AgentNode {
  const kind = KINDS[node.type ?? ""] ?? "other";
  const placeholder = (
    node.data as { placeholderKind?: AgentNode["placeholder"] }
  )?.placeholderKind;
  const isDraft = d.draft.isDraft;

  return {
    nodeId: node.id,
    kind,
    label: labelOf(node),
    entity: entityOf(node),
    placeholder,
    enabled: (node.data as { enabled?: boolean })?.enabled ?? true,
    parentNodeId: node.parentId,
    frame: isFrameNode(node) || undefined,
    can: {
      rename:
        isDraft &&
        (isGroupNode(node)
          ? !isSystemAllGroup(getNodeGroup(node), d) &&
            canRenameGroup(getNodeGroup(node))
          : !!placeholder ||
            node.id.startsWith("resource-new-") ||
            isDraftNetworkNode(node)),
      remove: isDraft && d.canRemoveNode(node) && !guarded.has(node.id),
      delete: isDraft && deleteRefusal(node, d, guarded) === null,
    },
  };
}

const kindsOf = (from: Node, to: Node) =>
  new Set([from, to].map((n) => KINDS[n.type ?? ""] ?? "other"));

function dialogNote(from: Node, to: Node, t: Translate): string {
  const kinds = kindsOf(from, to);
  if (kinds.has("agent-policy")) {
    return t("assistant.canvasDialogAgentPolicy");
  }
  if (kinds.has("provider")) {
    return t("assistant.canvasDialogWizard");
  }
  if (!kinds.has("policy")) {
    return t("assistant.canvasDialogCreatePolicy");
  }
  if (kinds.has("network")) {
    return t("assistant.canvasDialogPicker");
  }
  return t("assistant.canvasDialogGeneric");
}

function nothingConnected(from: Node, to: Node, sourceHandle: string, t: Translate): string {
  const policyNode = [to, from].find((n) => n.type === NodeType.PolicyNode);
  if (policyNode) {
    const other = policyNode.id === from.id ? to : from;
    const side = connectSide(policyNode.id === from.id, sourceHandle);
    const policy = (policyNode.data as { policy?: Policy })?.policy;
    return t("assistant.canvasNothingWasConnectedSide", {
      other: refOf(other),
      policy: refOf(policyNode),
      reason: describePolicySide(policy, side, t),
    });
  }
  const kinds = kindsOf(from, to);
  let why = t("assistant.canvasWhyGeneric");
  if (kinds.has("agent-policy")) {
    why =
      kinds.has("provider") || kinds.has("group")
        ? t("assistant.canvasWhyAgentPolicyHasIt")
        : t("assistant.canvasWhyAgentPolicyEnds");
  } else if (kinds.has("provider") && !kinds.has("group")) {
    why = t("assistant.canvasWhyProviderEnds");
  }
  return t("assistant.canvasNothingConnectedWhy", {
    from: refOf(from),
    to: refOf(to),
    why,
  });
}

function connectEvidence(d: BridgeDeps): ConnectEvidence {
  const nodes = d.reactFlow.getNodes().map((n) => {
    const data = n.data as {
      policy?: Policy | AgentPolicy;
      draftNetwork?: unknown;
    };
    const policy = data?.policy;
    let sides: string | null = null;
    if (policy && "rules" in policy) sides = policySidesKey(policy);
    else if (policy) {
      sides = JSON.stringify([
        policy.sourceGroups,
        policy.destinationProviderIds,
      ]);
    }
    return [n.id, n.parentId ?? null, sides, data?.draftNetwork ?? null];
  });
  return {
    edges: new Set(d.reactFlow.getEdges().map((e) => e.id)),
    state: JSON.stringify([nodes, d.changes]),
    dialogs: openDialogCount(),
    picker: !!d.draft.networkDestinationPicker,
  };
}

const openDialogCount = (): number =>
  [
    ...document.querySelectorAll('[role="dialog"], [role="alertdialog"]'),
  ].filter(
    (el) =>
      el.getAttribute("data-state") !== "closed" &&
      !el.closest("[data-assistant-panel], [data-radix-popper-content-wrapper]"),
  ).length;

async function leaveDraft(d: BridgeDeps): Promise<AgentStepResult> {
  const t = d.t;
  const artifacts =
    d.hasPendingArtifacts ||
    d.reactFlow.getNodes().some((n) => holdsSessionArtifacts(n.data));
  if (artifacts && d.changes.length === 0) {
    const agreed = await d.confirm({
      title: t("assistant.canvasLeaveDraftTitle"),
      description: t("assistant.canvasLeaveDraftDescription"),
      confirmText: t("assistant.canvasLeaveDraftConfirm"),
      cancelText: t("assistant.canvasLeaveDraftStay"),
      type: "warning",
    });
    if (!agreed) {
      return fail(t("assistant.canvasUserKeptDraft"));
    }
  }
  const left = await d.discardAndExit();
  return left
    ? ok(t("assistant.canvasLeftDraftDiscarded"))
    : fail(t("assistant.canvasUserKeptDraft"));
}

// The connect rules read the side off the start handle, and silently drop a
// resource or network frame that claims the source (right) side.
function startHandle(from: Node, to: Node): string {
  const kind = KINDS[from.type ?? ""] ?? "other";
  const destinationOnly = kind === "resource" || kind === "network";
  return to.type === NodeType.PolicyNode && destinationOnly
    ? "sl-connect"
    : "sr-connect";
}

const onCanvas = (nodeId: string, d: BridgeDeps): boolean =>
  d.reactFlow.getNodes().some((n) => n.id === nodeId);

const frameRef = (frame: Node) => {
  const network = (frame.data as { network?: { id?: string; name?: string } })
    ?.network;
  return {
    networkId: network?.id ?? frame.id.replace("network-", ""),
    name: network?.name ?? "Network",
  };
};

const resolveNetwork = (
  target: string | undefined,
  d: BridgeDeps,
): Network | undefined =>
  target
    ? d.data.networks?.find((n) => n.id === target || n.name === target)
    : undefined;

function resolveSubject(
  view: string,
  target: string | undefined,
  d: BridgeDeps,
): { id?: string; detail: string } {
  const t = d.t;
  const userId = d.canvas.loggedInUser?.id;
  if (!target) return { detail: t("assistant.canvasOpenedView", { view }) };

  if (view === "peers") {
    const peer =
      target === "self"
        ? d.data.peers?.find((p: Peer) => p.user_id === userId)
        : d.data.peers?.find((p: Peer) => p.id === target);
    return peer
      ? { id: peer.id, detail: t("assistant.canvasOpenedPeerForDevice") }
      : { detail: t("assistant.canvasNoPeerMatch", { ref: target }) };
  }
  if (view === "users") {
    const user =
      target === "self"
        ? d.data.users?.find((u) => u.id === userId)
        : d.data.users?.find((u) => u.id === target);
    return user
      ? { id: user.id, detail: t("assistant.canvasOpenedUserForUser") }
      : { detail: t("assistant.canvasNoUserMatch", { ref: target }) };
  }
  if (view === "groups") {
    const group = d.data.groups?.find(
      (g: Group) => g.id === target || g.name === target,
    );
    return group
      ? { id: group.id, detail: t("assistant.canvasOpenedGroupForGroup", { name: group.name }) }
      : { detail: t("assistant.canvasNoGroupMatch", { ref: target }) };
  }
  return { detail: t("assistant.canvasOpenedView", { view }) };
}
