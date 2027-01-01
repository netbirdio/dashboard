import type { MessageId, Translate } from "@/i18n/translate";
import { englishTranslations } from "@/i18n/translate";
import type { AgentAddItem, AgentCanvasAction, AgentCanvasSnapshot, AgentDraftAction, AgentNavigateInput, AgentNode, AgentNodeAction, AgentPolicyEdit, AgentPortRange, AgentStepResult, CanvasAgentApi } from "./canvas";
import { getCanvasAgent, waitForCanvasAgent } from "./canvas";
import type { ToolOutcome } from "./contract";
import { ownEntry } from "./own";
import type { BrowserToolContext, ControlCenterDescribeTrail, ControlCenterToolAction } from "./tools";

export { beginAgentTurn } from "./canvas";

const textOf = (value: unknown): string | undefined =>
  typeof value === "string" && value.trim() ? value.trim() : undefined;

const nonEmptyString = (value: unknown): string | undefined =>
  typeof value === "string" && value.trim() ? value : undefined;

const humanize = (value: string): string =>
  value
    .split(/[_\s]+/)
    .filter(Boolean)
    .map((word) => word[0].toUpperCase() + word.slice(1))
    .join(" ");

const quoted = (value?: string): string | undefined =>
  value ? `'${value}'` : undefined;

const labelFor = (table: Record<string, string>, key: string | undefined): string | undefined =>
  key === undefined ? undefined : ownEntry(table, key);

export const CONTROL_CENTER_HREF = "/control-center";

export async function runControlCenterTool(
  action: ControlCenterToolAction,
  rawInput: unknown,
  ctx: BrowserToolContext,
  t: Translate = englishTranslations,
): Promise<ToolOutcome> {
  const input = (rawInput ?? {}) as Record<string, unknown>;

  let api = getCanvasAgent();
  if (!api) {
    if (!ctx.onControlCenterPage()) ctx.navigate(CONTROL_CENTER_HREF);
    api = await waitForCanvasAgent(ctx.canvasWaitMs);
  }
  if (!api) {
    return {
      ok: false,
      content: t("assistant.ccNotOpen"),
    };
  }

  return action(input, api, t);
}

function describeNode(node: AgentNode): Record<string, unknown> {
  return {
    id: node.nodeId,
    kind: node.kind,
    name: node.label,
    ...(node.entity ? { entity: node.entity } : {}),
    ...(node.placeholder ? { placeholder: node.placeholder } : {}),
    ...(node.enabled ? {} : { enabled: false }),
    ...(node.parentNodeId ? { inside: node.parentNodeId } : {}),
    ...(node.frame ? { frame: true } : {}),
    can: node.can,
  };
}

const CANVAS_SHARES_BYTES = { nodes: 20_000, edges: 8_000, pending_changes: 4_000 };
const REPORT_MAX_STEPS = 40;

const utf8 = new TextEncoder();

function fitting<T>(items: readonly T[], budget: number): T[] {
  let used = 0;
  let count = 0;
  for (const item of items) {
    used += utf8.encode(JSON.stringify(item)).length + 1;
    if (used > budget) break;
    count += 1;
  }
  return items.slice(0, count);
}

type Truncated = Record<string, { shown: number; total: number }>;

function truncation(counts: Record<string, [shown: number, total: number]>): { truncated?: Truncated } {
  const cut = Object.entries(counts).filter(([, [shown, total]]) => shown < total);
  if (cut.length === 0) return {};
  return { truncated: Object.fromEntries(cut.map(([key, [shown, total]]) => [key, { shown, total }])) };
}

export function snapshotReport(
  snapshot: AgentCanvasSnapshot,
): Record<string, unknown> {
  const nodes = fitting(snapshot.nodes.map(describeNode), CANVAS_SHARES_BYTES.nodes);
  // An edge to a node the model cannot see would name an id it has never been given.
  const shown = new Set(nodes.map((node) => node.id));
  const edges = fitting(
    snapshot.edges.filter((edge) => shown.has(edge.from) && shown.has(edge.to)),
    CANVAS_SHARES_BYTES.edges,
  );
  const changes = fitting(snapshot.changes, CANVAS_SHARES_BYTES.pending_changes);
  return {
    mode: snapshot.mode,
    view: snapshot.view,
    ...(snapshot.subject ? { subject: snapshot.subject } : {}),
    ...(snapshot.drilledNetwork
      ? { drilled_into: snapshot.drilledNetwork }
      : {}),
    nodes,
    edges,
    pending_changes: changes,
    ...truncation({
      nodes: [nodes.length, snapshot.nodes.length],
      edges: [edges.length, snapshot.edges.length],
      pending_changes: [changes.length, snapshot.changes.length],
    }),
  };
}

function stepLines(lines: string[]): { steps: string[]; truncated?: Truncated } {
  const steps = lines.slice(-REPORT_MAX_STEPS);
  return { steps, ...truncation({ steps: [steps.length, lines.length] }) };
}

export function reportSteps(
  steps: AgentStepResult[],
  api: CanvasAgentApi,
): ToolOutcome {
  const before = api.drainNotices().map((notice) => `· ${notice}`);
  const lines = steps.map((s, i) => {
    // A step that created a node is the only way the model learns its id.
    const suffix = s.nodeId ? ` (${s.nodeId})` : "";
    return `${i + 1}. ${s.ok ? "done" : "failed"}: ${s.detail}${suffix}`;
  });
  const reported = stepLines([...before, ...lines]);
  return {
    ok: !(steps.length > 0 && steps.every((s) => !s.ok)),
    content: JSON.stringify({
      ...reported,
      canvas: snapshotReport(api.getSnapshot()),
    }),
  };
}

export const getCanvasSnapshot: ControlCenterToolAction = async (
  _input,
  api,
) => {
  // Drained here too, or the notices would surface later attributed to the next tool's steps.
  const notices = api.drainNotices().map((notice) => `· ${notice}`);
  const { truncated: stepsTruncated, ...steps } = stepLines(notices);
  const snapshot = snapshotReport(api.getSnapshot());
  const truncated = { ...stepsTruncated, ...(snapshot.truncated as Truncated | undefined) };
  return {
    ok: true,
    content: JSON.stringify({
      ...(notices.length > 0 ? steps : {}),
      ...snapshot,
      ...(Object.keys(truncated).length > 0 ? { truncated } : {}),
    }),
  };
};

const str = (value: unknown): string => (typeof value === "string" ? value : "");

const refusal = (content: string): ToolOutcome => ({ ok: false, content });

const optionsOf = (table: Record<string, unknown>): string =>
  Object.keys(table).map((key) => `\`${key}\``).join(", ");

const VIEW_LABELS: Record<AgentNavigateInput["view"], string> = {
  peers: "Peers",
  users: "Users",
  groups: "Groups",
  networks: "Networks",
  network: "Network",
};

export const gotoView: ControlCenterToolAction = async (input, api, t = englishTranslations) => {
  const view = str(input.view);
  if (!ownEntry(VIEW_LABELS, view)) {
    return refusal(t("assistant.ccUnknownView", { view, views: optionsOf(VIEW_LABELS) }));
  }
  const step = await api.goToView({
    view: view as AgentNavigateInput["view"],
    target: typeof input.target === "string" ? input.target : undefined,
  });
  return reportSteps([step], api);
};

export const describeGotoView: ControlCenterDescribeTrail = (input) => {
  const view = nonEmptyString(input.view);
  const target = textOf(input.target);
  return { detail: quoted(target ?? (view ? humanize(view) : undefined)) };
};

// Trail labels for the draft actions; the English values double as the validity table.
const DRAFT_ACTION_LABELS: Record<AgentDraftAction, string> = {
  new_empty: "Start an empty draft",
  from_current_view: "Start a draft from this view",
  exit: "Leave the draft",
};

const DRAFT_ACTION_LABEL_IDS: Record<AgentDraftAction, MessageId> = {
  new_empty: "assistant.draftStartEmpty",
  from_current_view: "assistant.draftStartFromCurrentView",
  exit: "assistant.draftLeave",
};

export const createDraft: ControlCenterToolAction = async (input, api, t = englishTranslations) => {
  const action = str(input.action);
  if (!ownEntry(DRAFT_ACTION_LABELS, action)) {
    return refusal(t("assistant.ccUnknownDraftAction", { action, actions: optionsOf(DRAFT_ACTION_LABELS) }));
  }
  const step = await api.draftAction(action as AgentDraftAction);
  return reportSteps([step], api);
};

export const describeCreateDraft: ControlCenterDescribeTrail = (input, t = englishTranslations) => {
  const action = nonEmptyString(input.action);
  const labelId = action ? ownEntry(DRAFT_ACTION_LABEL_IDS, action) : undefined;
  if (labelId) return { label: t(labelId) };
  return { detail: quoted(action ? humanize(action) : undefined) };
};

const ADD_NEEDS_KIND: MessageId = "assistant.ccNeedsKind";

const MAX_PORT = 65535;

const isPort = (value: number) => Number.isInteger(value) && value >= 1 && value <= MAX_PORT;

export type ParsedPorts =
  | { ok: true; ports?: string[]; portRanges?: AgentPortRange[] }
  | { ok: false; error: string };

export function parsePorts(value: unknown, t: Translate = englishTranslations): ParsedPorts {
  if (value === undefined || value === null) return { ok: true };
  if (typeof value === "string" && !value.trim()) return { ok: true };
  let entries: unknown[];
  if (Array.isArray(value)) entries = value;
  else if (typeof value === "string") entries = value.split(",");
  else entries = [value];

  const bad = (entry: unknown): ParsedPorts => ({
    ok: false,
    error: t("assistant.ccPortsInvalid", { value: JSON.stringify(entry), max: MAX_PORT }),
  });

  const singles: number[] = [];
  const ranges: AgentPortRange[] = [];
  for (const entry of entries) {
    if (typeof entry !== "string" && typeof entry !== "number") return bad(entry);
    const text = String(entry).trim();
    const range = /^(\d+)\s*-\s*(\d+)$/.exec(text);
    if (range) {
      const start = Number(range[1]);
      const end = Number(range[2]);
      if (!isPort(start) || !isPort(end) || start > end) return bad(entry);
      if (start === end) singles.push(start);
      else ranges.push({ start, end });
      continue;
    }
    if (!/^\d+$/.test(text) || !isPort(Number(text))) return bad(entry);
    singles.push(Number(text));
  }

  if (ranges.length === 0) return { ok: true, ports: singles.map(String) };
  return {
    ok: true,
    ports: [],
    portRanges: [...ranges, ...singles.map((port) => ({ start: port, end: port }))],
  };
}

const toAddItem = (input: Record<string, unknown>, ports: ParsedPorts & { ok: true }): AgentAddItem => ({
  kind: String(input.kind) as AgentAddItem["kind"],
  ref: nonEmptyString(input.ref),
  role: nonEmptyString(input.role) as AgentAddItem["role"],
  bidirectional: typeof input.bidirectional === "boolean" ? input.bidirectional : undefined,
  protocol: nonEmptyString(input.protocol) as AgentAddItem["protocol"],
  ports: ports.ports,
  portRanges: ports.portRanges,
  name: nonEmptyString(input.name),
  description: nonEmptyString(input.description),
  address: nonEmptyString(input.address),
  network: nonEmptyString(input.network),
  members: Array.isArray(input.members)
    ? input.members.filter((m): m is string => typeof m === "string" && !!m)
    : undefined,
});

export const MAX_BATCH = 25;

const tooMany = (tool: string, key: string, count: number, t: Translate): string =>
  t("assistant.ccTooMany", { tool, key, count, max: MAX_BATCH });

const listOf = (input: Record<string, unknown>, key: string): Record<string, unknown>[] => {
  const list = input[key];
  if (Array.isArray(list)) {
    return list.filter((x): x is Record<string, unknown> => !!x && typeof x === "object" && !Array.isArray(x));
  }
  return [input];
};

// A policy born without a protocol allows everything, and a follow-up edit to narrow it can be lost.
const POLICY_NEEDS_PROTOCOL: MessageId = "assistant.ccPolicyNeedsProtocol";

const PROTOCOLS = ["all", "tcp", "udp", "icmp"];

const badProtocol = (protocol: string, t: Translate): string =>
  t("assistant.ccBadProtocol", { protocol });

export const addNode: ControlCenterToolAction = async (input, api, t = englishTranslations) => {
  const raw = listOf(input, "items");
  if (raw.length === 0 || raw.some((item) => !nonEmptyString(item.kind))) return refusal(t(ADD_NEEDS_KIND));
  if (raw.length > MAX_BATCH) return refusal(tooMany("control_center_add", "items", raw.length, t));
  const items: AgentAddItem[] = [];
  for (const entry of raw) {
    const ports = parsePorts(entry.ports, t);
    if (!ports.ok) return refusal(ports.error);
    const item = toAddItem(entry, ports);
    if (item.kind === "new_policy") {
      if (!item.protocol) return refusal(t(POLICY_NEEDS_PROTOCOL));
      if (!PROTOCOLS.includes(item.protocol)) {
        return refusal(badProtocol(item.protocol, t));
      }
      const hasPorts = !!item.ports?.length || !!item.portRanges?.length;
      if (hasPorts && item.protocol !== "tcp" && item.protocol !== "udp") {
        return refusal(t("assistant.ccPortsNeedTcpUdp", { protocol: item.protocol }));
      }
    }
    items.push(item);
  }
  const steps = await api.addNodes(items, input.final === true);
  return reportSteps(steps, api);
};

const describeOne = (input: Record<string, unknown>): string | undefined => {
  const kind = nonEmptyString(input.kind);
  return textOf(input.name) ?? textOf(input.ref) ?? (kind ? humanize(kind) : undefined);
};

export const describeAddNode: ControlCenterDescribeTrail = (input) => {
  const items = listOf(input, "items");
  if (items.length > 1) {
    const names = items.map(describeOne).filter((n): n is string => !!n);
    return { detail: quoted(names.join(", ")) };
  }
  return { detail: quoted(describeOne(items[0] ?? input)) };
};

const CONNECT_NEEDS_ENDS: MessageId = "assistant.ccConnectNeedsEnds";

export const connectNodes: ControlCenterToolAction = async (input, api, t = englishTranslations) => {
  const links = listOf(input, "links");
  if (links.length === 0 || links.some((l) => !nonEmptyString(l.from) || !nonEmptyString(l.to))) {
    return { ok: false, content: t(CONNECT_NEEDS_ENDS) };
  }
  if (links.length > MAX_BATCH) return refusal(tooMany("control_center_connect", "links", links.length, t));
  const steps = await api.connectNodes(
    links.map((l) => ({ from: String(l.from), to: String(l.to) })),
    input.final === true,
  );
  return reportSteps(steps, api);
};

export const describeConnectNodes: ControlCenterDescribeTrail = (input, t = englishTranslations) => {
  const links = listOf(input, "links");
  const one = (l: Record<string, unknown>) => {
    const from = quoted(textOf(l.from));
    const to = quoted(textOf(l.to));
    return from && to ? t("assistant.ccConnectFromTo", { from, to }) : from ?? to;
  };
  if (links.length > 1) return { detail: links.map(one).filter(Boolean).join(", ") };
  return { detail: one(links[0] ?? input) };
};

const NODE_ACTION_LABELS: Record<string, string> = {
  rename: "Rename",
  remove: "Remove",
  delete: "Delete",
  enable: "Enable",
  disable: "Disable",
  focus: "Focus",
  unfocus: "Clear focus",
  move: "Move",
  add_to_group: "Add to group",
  route_network: "Set routing peer",
  details: "Open details",
};

const NODE_ACTION_LABEL_IDS: Record<string, MessageId> = {
  rename: "assistant.nodeActionRename",
  remove: "common.remove",
  delete: "common.delete",
  enable: "common.enable",
  disable: "common.disable",
  focus: "assistant.nodeActionFocus",
  unfocus: "assistant.nodeActionClearFocus",
  move: "assistant.nodeActionMove",
  add_to_group: "assistant.nodeActionAddToGroup",
  route_network: "assistant.nodeActionSetRoutingPeer",
  details: "assistant.nodeActionOpenDetails",
};

const NODE_NEEDS_ACTION: MessageId = "assistant.ccNodeNeedsAction";

// NaN coordinates make a node vanish from the layout engine.
function finitePosition(value: unknown): { x: number; y: number } | undefined {
  if (!value || typeof value !== "object") return undefined;
  const x = Number((value as { x?: unknown }).x ?? 0);
  const y = Number((value as { y?: unknown }).y ?? 0);
  if (!Number.isFinite(x) || !Number.isFinite(y)) return undefined;
  return { x, y };
}

export const editNode: ControlCenterToolAction = async (input, api, t = englishTranslations) => {
  const action = nonEmptyString(input.action);
  if (!nonEmptyString(input.node) || !action) return { ok: false, content: t(NODE_NEEDS_ACTION) };
  if (!labelFor(NODE_ACTION_LABELS, action)) {
    return { ok: false, content: t("assistant.ccNodeUnknownAction", { action }) };
  }
  const steps = await api.editNodes(
    [
      {
        node: String(input.node),
        action: action as AgentNodeAction["action"],
        name: nonEmptyString(input.name),
        group: nonEmptyString(input.group),
        network: nonEmptyString(input.network),
        position: finitePosition(input.position),
      },
    ],
    input.final === true,
  );
  return reportSteps(steps, api);
};

export const describeEditNode: ControlCenterDescribeTrail = (input, t = englishTranslations) => {
  const verb = nonEmptyString(input.action);
  const subject = quoted(textOf(input.node));
  const target = quoted(
    textOf(input.name) ?? textOf(input.group) ?? textOf(input.network),
  );
  const labelId = verb ? ownEntry(NODE_ACTION_LABEL_IDS, verb) : undefined;
  return {
    ...(labelId ? { label: t(labelId) } : {}),
    detail:
      subject && target && verb !== "move"
        ? t("assistant.ccEditNodeTo", { subject, target })
        : subject,
  };
};

export const editPolicy: ControlCenterToolAction = async (input, api, t = englishTranslations) => {
  if (typeof input.node !== "string")
    return { ok: false, content: t("assistant.ccPolicyNeedsNode") };
  const ports = parsePorts(input.ports, t);
  if (!ports.ok) return refusal(ports.error);
  const protocol = nonEmptyString(input.protocol);
  if (protocol && !PROTOCOLS.includes(protocol)) return refusal(badProtocol(protocol, t));
  const step = await api.editPolicy(
    {
      node: input.node,
      name: nonEmptyString(input.name),
      description: typeof input.description === "string" ? input.description : undefined,
      enabled: typeof input.enabled === "boolean" ? input.enabled : undefined,
      protocol: protocol as AgentPolicyEdit["protocol"],
      ports: ports.ports,
      portRanges: ports.portRanges,
      bidirectional:
        typeof input.bidirectional === "boolean"
          ? input.bidirectional
          : undefined,
    },
    input.final === true,
  );
  return reportSteps([step], api);
};

export const describeEditPolicy: ControlCenterDescribeTrail = (input) => ({
  detail: quoted(textOf(input.node)),
});

const CANVAS_ACTION_LABEL_IDS: Record<string, MessageId> = {
  auto_arrange: "assistant.toolArrangeTheCanvas",
  fit_view: "assistant.canvasActionFitView",
  zoom_in: "assistant.canvasActionZoomIn",
  zoom_out: "assistant.canvasActionZoomOut",
};

export const arrangeCanvas: ControlCenterToolAction = async (input, api) => {
  const step = await api.canvasAction(
    str(input.action) as AgentCanvasAction,
  );
  return reportSteps([step], api);
};

export const describeArrangeCanvas: ControlCenterDescribeTrail = (input, t = englishTranslations) => {
  const action = nonEmptyString(input.action);
  const labelId = action ? ownEntry(CANVAS_ACTION_LABEL_IDS, action) : undefined;
  return labelId ? { label: t(labelId) } : {};
};

export interface ControlCenterToolEntry {
  action: ControlCenterToolAction;
  describe?: ControlCenterDescribeTrail;
}

export const CONTROL_CENTER_TOOLS: Record<string, ControlCenterToolEntry> = {
  control_center_state: { action: getCanvasSnapshot },
  control_center_navigate: { action: gotoView, describe: describeGotoView },
  control_center_draft: { action: createDraft, describe: describeCreateDraft },
  control_center_add: { action: addNode, describe: describeAddNode },
  control_center_connect: { action: connectNodes, describe: describeConnectNodes },
  control_center_node: { action: editNode, describe: describeEditNode },
  control_center_policy: { action: editPolicy, describe: describeEditPolicy },
  control_center_canvas: { action: arrangeCanvas, describe: describeArrangeCanvas },
};
