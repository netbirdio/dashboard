import {
  EXIT_NODE_DEFAULT_METRIC,
  EXIT_NODE_MAX_METRIC,
  EXIT_NODE_METRIC_STEP,
  EXIT_NODE_MIN_METRIC,
  EXIT_NODE_NAME_MAX_LENGTH,
  ExitNode,
  ExitNodePeer,
  ExitNodeRequest,
} from "@/interfaces/ExitNode";
import { Group } from "@/interfaces/Group";
import { Peer } from "@/interfaces/Peer";
import { Policy, PolicyRule } from "@/interfaces/Policy";
import { englishTranslations } from "@/i18n/translate";

/** A translator like the one useTranslations() returns. */
type Translate = typeof englishTranslations;

export const EXIT_NODES_DOCS_URL =
  "https://docs.netbird.io/how-to/configuring-default-routes-for-internet-traffic";

/** The node's peers, preferred (lowest metric) first. */
export const sortPeersByMetric = (peers: ExitNodePeer[] = []) =>
  [...peers].sort((a, b) => a.metric - b.metric);

/**
 * High availability needs more than one enabled peer. The badge shows the
 * enabled peers only; a node without any shows no badge.
 */
export const getHighAvailability = (node: Pick<ExitNode, "peers">) => {
  const activePeerCount = (node.peers ?? []).filter((p) => p.enabled).length;
  return {
    activePeerCount,
    hasActivePeers: activePeerCount > 0,
    isHighlyAvailable: activePeerCount > 1,
  };
};

/** The enabled peer with the lowest metric, else the lowest metric overall. */
export const getPrimaryPeer = (
  node: Pick<ExitNode, "peers">,
): ExitNodePeer | undefined => {
  const sorted = sortPeersByMetric(node.peers);
  return sorted.find((p) => p.enabled) ?? sorted[0];
};

export type ExitNodeLocation = {
  country_code: string;
  city_name: string;
  // Shown when traffic can exit in more than one country.
  primary: boolean;
};

/**
 * Where traffic exits: the countries and cities of the enabled peers,
 * ordered by metric so the primary comes first. Falls back to all peers when
 * none is enabled, so a paused node still shows where it would exit.
 */
export const getExitNodeLocations = (
  node: Pick<ExitNode, "peers">,
  peers: Pick<Peer, "id" | "country_code" | "city_name">[] = [],
): { countries: string[]; locations: ExitNodeLocation[] } => {
  const sorted = sortPeersByMetric(node.peers);
  const enabled = sorted.filter((p) => p.enabled);
  const source = enabled.length > 0 ? enabled : sorted;

  const locate = (peerId?: string) => {
    const peer = peers.find((p) => p.id === peerId);
    return {
      country_code: peer?.country_code?.toUpperCase() ?? "",
      city_name: peer?.city_name ?? "",
    };
  };
  // The primary is the preferred peer's location; when that peer has no
  // known location, no location is marked rather than a backup one.
  const preferred = locate(source[0]?.peer_id);

  const rows: Omit<ExitNodeLocation, "primary">[] = [];
  source.forEach((entry) => {
    const { country_code, city_name } = locate(entry.peer_id);
    if (!country_code) return;
    const exists = rows.some(
      (r) => r.country_code === country_code && r.city_name === city_name,
    );
    if (!exists) rows.push({ country_code, city_name });
  });

  const countries: string[] = [];
  rows.forEach((r) => {
    if (!countries.includes(r.country_code)) countries.push(r.country_code);
  });

  return {
    countries,
    locations: rows.map((r) => ({
      ...r,
      primary:
        countries.length > 1 &&
        r.country_code === preferred.country_code &&
        r.city_name === preferred.city_name,
    })),
  };
};

const ruleTargetsExitNode = (rule?: PolicyRule, exitNodeId?: string) =>
  rule?.destinationResource?.type === "exit_node" &&
  (exitNodeId === undefined || rule.destinationResource.id === exitNodeId);

/** The policy's destination is an exit node (any, or the given one). */
export const isExitNodePolicy = (
  policy?: Pick<Policy, "rules">,
  exitNodeId?: string,
) => !!policy?.rules?.some((rule) => ruleTargetsExitNode(rule, exitNodeId));

/** The policies whose destination is this exit node. */
export const getExitNodePolicies = (
  exitNodeId: string | undefined,
  policies: Policy[] = [],
) =>
  exitNodeId
    ? policies.filter((policy) => isExitNodePolicy(policy, exitNodeId))
    : [];

/** Metric for a peer added next: after the last one, or the default. */
export const getNextMetric = (peers: Pick<ExitNodePeer, "metric">[] = []) => {
  if (peers.length === 0) return EXIT_NODE_DEFAULT_METRIC;
  const max = Math.max(...peers.map((p) => Number(p.metric) || 0));
  return Math.min(EXIT_NODE_MAX_METRIC, max + EXIT_NODE_METRIC_STEP);
};

export const isValidMetric = (metric: number | string) => {
  const value = String(metric).trim();
  if (!/^\d+$/.test(value)) return false;
  const n = Number(value);
  return n >= EXIT_NODE_MIN_METRIC && n <= EXIT_NODE_MAX_METRIC;
};

/**
 * The name's error message, or "" when it is fine (or still empty). Pass the
 * translator from useTranslations() to localize it; the default keeps
 * English so pure-logic callers and tests need no provider.
 */
export const getExitNodeNameError = (
  name: string,
  exitNodes: Pick<ExitNode, "id" | "name">[] = [],
  currentId?: string,
  t: Translate = englishTranslations,
) => {
  const trimmed = name.trim();
  if (trimmed.length > EXIT_NODE_NAME_MAX_LENGTH)
    return t("exitNode.nameTooLong", { max: EXIT_NODE_NAME_MAX_LENGTH });
  const lower = trimmed.toLowerCase();
  if (
    trimmed &&
    exitNodes.some((n) => n.id !== currentId && n.name.toLowerCase() === lower)
  )
    return t("exitNode.nameAlreadyExists");
  return "";
};

/** Peers are valid when there is at least one, one is enabled and every metric is in range. */
export const arePeersValid = (
  peers: { peer_id: string; metric: number | string; enabled: boolean }[],
) =>
  peers.length > 0 &&
  peers.some((p) => p.enabled) &&
  peers.every((p) => isValidMetric(p.metric));

/**
 * A network route to the whole internet: how exit nodes were set up before
 * they had their own API. These still exist until they are converted.
 */
export const isLegacyExitNodeRoute = (route?: { network?: string }) =>
  route?.network === "0.0.0.0/0" || route?.network === "::/0";

/** The writable fields of an exit node: what a PUT sends, in full. */
export const toExitNodeRequest = (exitNode: ExitNode): ExitNodeRequest => ({
  name: exitNode.name,
  description: exitNode.description,
  enabled: exitNode.enabled,
  auto_apply: exitNode.auto_apply,
  peers: exitNode.peers.map(({ peer_id, metric, enabled }) => ({
    peer_id,
    metric,
    enabled,
  })),
});

/** The exit node the peer belongs to; a peer is in one exit node at most. */
export const getPeerExitNode = <T extends Pick<ExitNode, "peers">>(
  exitNodes: T[] = [],
  peerId?: string,
) =>
  peerId
    ? exitNodes.find((n) => n.peers.some((p) => p.peer_id === peerId))
    : undefined;

/** Peer ids used by other exit nodes than `currentId`, mapped to that node's name. */
export const getPeersUsedByOtherExitNodes = (
  exitNodes: ExitNode[] = [],
  currentId?: string,
) => {
  const used = new Map<string, string>();
  exitNodes.forEach((node) => {
    if (node.id === currentId) return;
    node.peers.forEach((p) => used.set(p.peer_id, node.name));
  });
  return used;
};

/**
 * Text the table search matches: name, description, the peers' names and
 * the source groups of the node's policies.
 */
export const getExitNodeSearchText = (
  node: ExitNode,
  peers: Pick<Peer, "id" | "name">[] = [],
  policies: Policy[] = [],
) => {
  const peerNames = node.peers.map(
    (p) => peers.find((peer) => peer.id === p.peer_id)?.name ?? "",
  );
  // Only the rules that target this exit node: a policy can have others.
  const sourceGroups = getExitNodePolicies(node.id, policies).flatMap(
    (policy) =>
      (policy.rules ?? [])
        .filter((rule) => ruleTargetsExitNode(rule, node.id))
        .flatMap((rule) => (rule.sources ?? []) as (Group | string)[])
        .map((s) => (typeof s === "string" ? "" : (s as Group).name)),
  );
  return [node.name, node.description, ...peerNames, ...sourceGroups]
    .filter(Boolean)
    .join(" ");
};
