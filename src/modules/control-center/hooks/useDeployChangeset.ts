import { ExitNode } from "@/interfaces/ExitNode";
import { notify } from "@components/Notification";
import { useApiCall } from "@utils/api";
import { normalizeHostCIDR } from "@utils/ip";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { mutate } from "swr";
import { usePermissions } from "@/contexts/PermissionsProvider";
import { useTranslations } from "@/i18n/LocaleProvider";
import { Group } from "@/interfaces/Group";
import { Network, NetworkResource, NetworkRouter } from "@/interfaces/Network";
import { Peer } from "@/interfaces/Peer";
import { Policy, PolicyRuleResource } from "@/interfaces/Policy";
import { User } from "@/interfaces/User";
import { useAIProviders } from "@/modules/agent-network/AIProvidersProvider";
import {
  CHANGE_DEPLOY_ORDER,
  CHANGE_PERMISSION,
  DraftChange,
  getChangeApiCall,
  getChangeLabel,
  useDraftChangeset,
} from "@/modules/control-center/draft/DraftChangesetContext";
import { useControlCenterData } from "@/modules/control-center/hooks/useControlCenterData";
import {
  deletedGroupRefs,
  pendingGroupDeletions,
} from "@/modules/control-center/utils/change-cascade";
import {
  groupCreateBody,
  groupUpdateBody,
  mergeGroupMembers,
  networkCreateBody,
  networkUpdateBody,
  peerRequiresMasquerade,
  policyRequestBody,
  RequestResolvers,
  resourceCreateBody,
  resourceUpdateBody,
  routerCreateBody,
  routerUpdateBody,
} from "@/modules/control-center/utils/changeset-request";
import {
  isDeployablePolicy,
  isDraftPeerId,
} from "@/modules/control-center/utils/helpers";

// Executes the draft changeset in CHANGE_DEPLOY_ORDER, stopping on the first failure.
export type DeployStatus = "deploying" | "done" | "error";

// Read by DraftHistoryContext: undo/redo must be inert while a run is in flight, or
// a retry re-sends payloads the user never re-approved. Module-level: no shared parent.
export const deployInFlight = { current: false };

// Identifies a change BY CONTENT: ids stay stable across an edit.
const changeSignature = (change: DraftChange) => JSON.stringify(change);

// The signature IS the serialized change, so it doubles as a record of what the
// earlier run actually sent.
const parseSignature = <T extends DraftChange>(sig?: string): T | undefined => {
  if (!sig) return undefined;
  try {
    return JSON.parse(sig) as T;
  } catch {
    return undefined;
  }
};

export function useDeployChangeset() {
  const t = useTranslations();
  const { changes } = useDraftChangeset();
  const { permission } = usePermissions();
  const { groups, networks, networkResources, users, peers } =
    useControlCenterData();
  // Draft client ids → real API ids, persisted across deploy() calls so retries resolve them.
  const networkClientToId = useRef(new Map<string, string>());
  const resourceClientToId = useRef(
    new Map<string, { id: string; type?: NetworkResource["type"] }>(),
  );
  const groupRequest = useApiCall<Group>("/groups", true);
  const policyRequest = useApiCall<Policy>("/policies", true);
  const networkRequest = useApiCall<Network>("/networks", true);
  const resourceRequest = useApiCall<NetworkResource>("/networks", true);
  const routerRequest = useApiCall<NetworkRouter>("/networks", true);
  const userRequest = useApiCall<User>("/users", true);
  const peerRequest = useApiCall<Peer>("/peers", true);
  const exitNodeRequest = useApiCall<ExitNode>("/exit-nodes", true);
  // Draft exit node client ids → real ids, like resources: policies name them.
  const exitNodeClientToId = useRef(new Map<string, string>());
  const {
    addProvider,
    updateProvider: saveProvider,
    deleteProvider,
    addPolicy: addAgentPolicy,
    updatePolicy: saveAgentPolicy,
    deletePolicy: removeAgentPolicy,
  } = useAIProviders();
  const providerClientToId = useRef(new Map<string, string>());
  const [isDeploying, setIsDeploying] = useState(false);
  // Succeeded changes are NOT removed; they stay visible with a check.
  const [deployStatus, setDeployStatus] = useState<
    Record<string, DeployStatus>
  >({});
  // change id → the payload deployed under it, so a retry can spot an edit.
  const doneSignatures = useRef(new Map<string, string>());
  // change id → what its create returned, so an edit retries as a PUT.
  const createdIds = useRef(
    new Map<string, { id: string; networkId?: string }>(),
  );
  useEffect(() => {
    if (changes.length === 0 && doneSignatures.current.size > 0) {
      doneSignatures.current.clear();
      createdIds.current.clear();
      setDeployStatus({});
    }
  }, [changes.length]);

  const deploy = useCallback(async (): Promise<boolean> => {
    setIsDeploying(true);
    deployInFlight.current = true;

    // Group name → id, updated as groups get created. Names aren't unique account-wide,
    // so a name carried by more than one group is recorded as ambiguous.
    const nameToId = new Map<string, string>();
    const ambiguousNames = new Set<string>();
    groups?.forEach((g) => {
      if (!g.id) return;
      if (nameToId.has(g.name)) ambiguousNames.add(g.name);
      else nameToId.set(g.name, g.id);
    });
    const liveGroupIds = new Set(
      (groups ?? []).map((g) => g.id).filter(Boolean) as string[],
    );

    const groupIdForName = (name: string) => {
      if (ambiguousNames.has(name)) {
        throw new Error(
          t("controlCenter.moreThanOneGroupIsNamedRenameOne", { name: name }),
        );
      }
      return nameToId.get(name);
    };

    const providerClientMap = providerClientToId.current;
    const resolveProviderIds = (ids: string[] | undefined) =>
      (ids ?? []).map((id) => {
        if (!id.startsWith("new-")) return id;
        const mapped = providerClientMap.get(id);
        if (!mapped) {
          throw new Error(t("controlCenter.aProviderThisPolicyPointsAtWasNot"));
        }
        return mapped;
      });

    const networkClientMap = networkClientToId.current;
    const resourceClientMap = resourceClientToId.current;
    const resolveNetworkId = (change: {
      networkId?: string;
      networkClientId?: string;
      networkName: string;
    }) => {
      const mapped =
        change.networkId ??
        (change.networkClientId
          ? networkClientMap.get(change.networkClientId)
          : undefined);
      if (mapped) return mapped;
      // Retry fallback: a network created in an earlier run is gone from the map.
      // Names aren't unique, so an ambiguous match must not pick one at random.
      const byName = (networks ?? []).filter(
        (n) => n.name === change.networkName,
      );
      if (byName.length > 1) {
        throw new Error(
          t("controlCenter.moreThanOneNetworkIsNamedRenameOne", {
            changeNetworkName: change.networkName,
          }),
        );
      }
      const id = byName[0]?.id;
      if (!id) {
        throw new Error(
          t("controlCenter.networkIsMissingItMayHaveBeenRemoved", {
            changeNetworkName: change.networkName,
          }),
        );
      }
      return id;
    };

    const resolveGroupIds = (list?: (Group | string)[] | null) => {
      if (!list) return undefined;
      return list.map((g) => {
        if (typeof g === "string") return g;
        const id = g.id ?? groupIdForName(g.name);
        if (!id) {
          throw new Error(
            t("controlCenter.groupIsMissingItMayHaveBeenRemoved", {
              g: g.name,
            }),
          );
        }
        return id;
      });
    };

    const exitNodeClientMap = exitNodeClientToId.current;

    // Draft resources and exit nodes deploy before policies, so their "new-…"
    // ids resolve here.
    const resolveResource = (
      r?: PolicyRuleResource,
    ): PolicyRuleResource | undefined => {
      if (!r) return undefined;
      if (!r.id.startsWith("new-")) return r;
      if (r.type === "exit_node") {
        const exitNodeId = exitNodeClientMap.get(r.id);
        if (!exitNodeId) {
          throw new Error(
            t("controlCenter.aReferencedExitNodeIsMissingItMayHave"),
          );
        }
        return { id: exitNodeId, type: "exit_node" };
      }
      const created = resourceClientMap.get(r.id);
      if (!created) {
        throw new Error(
          t("controlCenter.aReferencedResourceIsMissingItMayHave"),
        );
      }
      return { id: created.id, type: created.type ?? r.type };
    };

    // A peer installed moments ago can be missing from the `/peers` snapshot,
    // or be in it before it has reported its OS, which would read as Linux.
    // Its router is not written from the saved masquerade value then,
    // because a retry skips a router that already deployed and would never correct it.
    const routingPeers = new Map((peers ?? []).map((p) => [p.id, p]));
    const loadRoutingPeer = async (peerId?: string) => {
      if (!peerId || isDraftPeerId(peerId)) return;
      if (routingPeers.get(peerId)?.os) return;
      const peer = await peerRequest.get(`/${peerId}`).catch(() => undefined);
      if (!peer?.os) {
        throw new Error(
          t("controlCenter.theRoutingPeersOperatingSystemIsNot"),
        );
      }
      routingPeers.set(peerId, peer);
    };

    const resolvers: RequestResolvers = {
      resolveGroupIds,
      resolveResource,
      resolveNetworkId,
      // The id is the unambiguous half of the name-or-id union, so it is tried FIRST.
      // previewResolvers resolves in the same order: the code view is what the user approves.
      groupIdForRef: (ref) => {
        if (liveGroupIds.has(ref)) return ref;
        const id = groupIdForName(ref);
        if (id) return id;
        throw new Error(
          t("controlCenter.groupIsMissingItMayHaveBeenRemoved2", { ref: ref }),
        );
      },
      peerIdForRef: (ref) => {
        if (!isDraftPeerId(ref)) return ref;
        throw new Error(
          t("controlCenter.aRoutingPeerIsNotInstalledYetInstall"),
        );
      },
      peerRequiresMasquerade: (ref) =>
        peerRequiresMasquerade(Array.from(routingPeers.values()), ref),
      normalizeAddress: normalizeHostCIDR,
      // The group POST/PUT sends resources as {id, type} objects.
      resourceType: (id) =>
        resourceClientMap.get(id)?.type ??
        networkResources?.find((res) => res.id === id)?.type,
    };

    // Draft resources in THIS changeset resolve to real ids before policies deploy.
    const trackedResourceClientIds = new Set(
      changes.flatMap((c) =>
        c.type === "create-resource" || c.type === "create-exit-node"
          ? [c.clientId]
          : [],
      ),
    );

    // The upstream gate in ReviewDeployModal is keyed on a DIFFERENT entity, so
    // the sink checks the policy itself rather than trusting the two to agree.
    const assertDeployable = (policy: Policy) => {
      if (isDeployablePolicy(policy, trackedResourceClientIds)) return;
      throw new Error(t("controlCenter.itStillReferencesAPeerOrResourceThat"));
    };

    // Resources and routers deploy BEFORE delete-group, and a landed reference fails
    // the DELETE on every retry — the sink refuses it, not just the UI.
    const doomedGroups = pendingGroupDeletions(changes);
    const assertNoDoomedGroups = (change: DraftChange) => {
      const refs = deletedGroupRefs(change, doomedGroups);
      if (refs.length === 0) return;
      const names = refs.map((id) => `"${doomedGroups.get(id)}"`).join(", ");
      throw new Error(
        t("controlCenter.itReferencesOtherWhichThisDeployAlsoDeletes", {
          refs: refs.length,
          names: names,
        }),
      );
    };

    const deployedPayload = <T extends DraftChange>(change: T) =>
      parseSignature<T>(doneSignatures.current.get(change.id));

    // Create and update bodies share a shape.
    const executeChange = async (
      change: DraftChange,
      created?: { id: string; networkId?: string },
    ) => {
      const createdId = created?.id;
      // A resource or router lives under the network its POST ran against; if the
      // change has since moved, the retry refuses rather than PUT a wrong path.
      const createdUnder = (networkId: string) => {
        if (!created) return undefined;
        if (created.networkId !== networkId) {
          throw new Error(
            t("controlCenter.itWasAlreadyCreatedInAnotherNetworkRemove"),
          );
        }
        return created.id;
      };
      switch (change.type) {
        case "create-group": {
          // The retry merges onto a fresh read like update-group below;
          // removals are derived by diffing against what this run sent.
          let saved: Group | undefined;
          if (createdId) {
            const base = await groupRequest.get(`/${createdId}`);
            if (!base) throw new Error(t("controlCenter.groupNoLongerExists"));
            const sent = deployedPayload(change);
            saved = await groupRequest.put(
              groupUpdateBody(
                change.name,
                mergeGroupMembers(
                  base,
                  {
                    peerIds: change.peerIds,
                    resourceIds: change.resourceIds,
                    removedPeerIds: sent?.peerIds.filter(
                      (id) => !change.peerIds.includes(id),
                    ),
                    removedResourceIds: sent?.resourceIds.filter(
                      (id) => !change.resourceIds.includes(id),
                    ),
                  },
                  resolvers,
                ),
              ),
              `/${createdId}`,
            );
          } else {
            saved = await groupRequest.post(groupCreateBody(change, resolvers));
          }
          if (saved?.id) {
            nameToId.set(saved.name, saved.id);
            liveGroupIds.add(saved.id);
            // A by-name ref after this create means the group it just made, so
            // the name is no longer ambiguous for the rest of the run.
            ambiguousNames.delete(saved.name);
            createdIds.current.set(change.id, { id: saved.id });
          }
          return;
        }
        case "update-group": {
          // The PUT sends the FULL member list, so it merges onto a FRESH read:
          // the SWR snapshot would erase members another admin added since.
          const base = await groupRequest.get(`/${change.groupId}`);
          if (!base) throw new Error(t("controlCenter.groupNoLongerExists"));
          const updated = await groupRequest.put(
            groupUpdateBody(
              change.name,
              mergeGroupMembers(base, change, resolvers),
            ),
            `/${change.groupId}`,
          );
          if (updated?.id) nameToId.set(updated.name, updated.id);
          return;
        }
        case "create-network": {
          const body = networkCreateBody(change);
          const saved = createdId
            ? await networkRequest.put(body, `/${createdId}`)
            : await networkRequest.post(body);
          if (saved?.id) {
            networkClientMap.set(change.clientId, saved.id);
            createdIds.current.set(change.id, { id: saved.id });
          }
          return;
        }
        case "update-network": {
          await networkRequest.put(
            networkUpdateBody(change),
            `/${change.networkId}`,
          );
          return;
        }
        case "create-resource": {
          assertNoDoomedGroups(change);
          const networkId = resolveNetworkId(change);
          const body = resourceCreateBody(change, resolvers);
          const existing = createdUnder(networkId);
          const saved = existing
            ? await resourceRequest.put(
                body,
                `/${networkId}/resources/${existing}`,
              )
            : await resourceRequest.post(body, `/${networkId}/resources`);
          if (saved?.id) {
            resourceClientMap.set(change.clientId, {
              id: saved.id,
              type: saved.type,
            });
            createdIds.current.set(change.id, { id: saved.id, networkId });
          }
          return;
        }
        case "create-router": {
          assertNoDoomedGroups(change);
          const networkId = resolveNetworkId(change);
          await loadRoutingPeer(change.peerId);
          const body = routerCreateBody(change, resolvers);
          const existing = createdUnder(networkId);
          const saved = existing
            ? await routerRequest.put(body, `/${networkId}/routers/${existing}`)
            : await routerRequest.post(body, `/${networkId}/routers`);
          if (saved?.id) {
            createdIds.current.set(change.id, { id: saved.id, networkId });
          }
          return;
        }
        case "update-router": {
          assertNoDoomedGroups(change);
          await loadRoutingPeer(change.peerId);
          await routerRequest.put(
            routerUpdateBody(change, resolvers),
            `/${change.networkId}/routers/${change.routerId}`,
          );
          return;
        }
        case "create-policy": {
          assertDeployable(change.policy);
          const body = policyRequestBody(change.policy, resolvers);
          const saved = createdId
            ? await policyRequest.put(body, `/${createdId}`)
            : await policyRequest.post(body);
          if (saved?.id) createdIds.current.set(change.id, { id: saved.id });
          return;
        }
        case "update-policy": {
          assertDeployable(change.policy);
          await policyRequest.put(
            policyRequestBody(change.policy, resolvers),
            `/${change.policyId}`,
          );
          return;
        }
        case "delete-policy": {
          await policyRequest.del("", `/${change.policyId}`);
          return;
        }
        case "delete-group": {
          await groupRequest.del("", `/${change.groupId}`);
          return;
        }
        case "update-resource": {
          assertNoDoomedGroups(change);
          await resourceRequest.put(
            resourceUpdateBody(change, resolvers),
            `/${change.networkId}/resources/${change.resourceId}`,
          );
          return;
        }
        case "delete-resource": {
          await resourceRequest.del(
            "",
            `/${change.networkId}/resources/${change.resourceId}`,
          );
          return;
        }
        case "delete-network": {
          await networkRequest.del("", `/${change.networkId}`);
          return;
        }
        case "create-exit-node": {
          if (createdId) {
            await exitNodeRequest.put(change.request, `/${createdId}`);
            exitNodeClientMap.set(change.clientId, createdId);
            return;
          }
          const saved = await exitNodeRequest.post(change.request);
          if (!saved?.id) throw new Error(t("controlCenter.theExitNodeWasNotCreated"));
          exitNodeClientMap.set(change.clientId, saved.id);
          createdIds.current.set(change.id, { id: saved.id });
          return;
        }
        case "update-exit-node": {
          await exitNodeRequest.put(change.request, `/${change.exitNodeId}`);
          return;
        }
        case "delete-exit-node": {
          await exitNodeRequest.del("", `/${change.exitNodeId}`);
          return;
        }
        case "create-provider": {
          if (createdId) {
            const ok = await saveProvider(createdId, change.input);
            if (!ok) {
              throw new Error(
                t("controlCenter.providerWasNotSaved", { change: change.name }),
              );
            }
            providerClientMap.set(change.clientId, createdId);
            return;
          }
          const saved = await addProvider(change.input);
          if (!saved?.id)
            throw new Error(t("controlCenter.theProviderWasNotCreated"));
          providerClientMap.set(change.clientId, saved.id);
          createdIds.current.set(change.id, { id: saved.id });
          return;
        }
        case "update-provider": {
          const ok = await saveProvider(change.providerId, change.updates);
          if (!ok)
            throw new Error(
              t("controlCenter.providerWasNotSaved", { change: change.name }),
            );
          return;
        }
        case "delete-provider": {
          const ok = await deleteProvider(change.providerId);
          if (!ok) {
            throw new Error(
              t("controlCenter.providerWasNotDeleted", { change: change.name }),
            );
          }
          return;
        }
        case "create-agent-policy": {
          const policy = {
            ...change.policy,
            sourceGroups: change.policy.sourceGroups.map(
              resolvers.groupIdForRef,
            ),
            destinationProviderIds: resolveProviderIds(
              change.policy.destinationProviderIds,
            ),
          };
          if (createdId) {
            const ok = await saveAgentPolicy(createdId, policy);
            if (!ok) {
              throw new Error(
                t("controlCenter.agentPolicyWasNotSaved", {
                  change: change.name,
                }),
              );
            }
            return;
          }
          const saved = await addAgentPolicy(policy);
          if (!saved?.id)
            throw new Error(t("controlCenter.theAgentPolicyWasNotCreated"));
          createdIds.current.set(change.id, { id: saved.id });
          return;
        }
        case "update-agent-policy": {
          const ok = await saveAgentPolicy(change.agentPolicyId, {
            ...change.policy,
            ...(change.policy.sourceGroups
              ? {
                  sourceGroups: change.policy.sourceGroups.map(
                    resolvers.groupIdForRef,
                  ),
                }
              : {}),
            ...(change.policy.destinationProviderIds
              ? {
                  destinationProviderIds: resolveProviderIds(
                    change.policy.destinationProviderIds,
                  ),
                }
              : {}),
          });
          if (!ok) {
            throw new Error(
              t("controlCenter.agentPolicyWasNotSaved", {
                change: change.name,
              }),
            );
          }
          return;
        }
        case "delete-agent-policy": {
          const ok = await removeAgentPolicy(change.agentPolicyId);
          if (!ok) {
            throw new Error(
              t("controlCenter.agentPolicyWasNotDeleted", {
                change: change.name,
              }),
            );
          }
          return;
        }
        case "update-user-groups": {
          const live = users?.find((u) => u.id === change.userId);
          if (!live) {
            throw new Error(
              t("controlCenter.userIsMissingTheyMayHaveBeenRemoved", {
                change: change.name,
              }),
            );
          }
          await userRequest.put(
            {
              ...live,
              auto_groups: change.groupRefs.map(resolvers.groupIdForRef),
            },
            `/${change.userId}`,
          );
          return;
        }
      }
    };

    // install-peer entries aren't API calls; the user performs them by hand.
    const ordered = changes
      .filter((c) => c.type !== "install-peer")
      .sort(
        (a, b) =>
          CHANGE_DEPLOY_ORDER.indexOf(a.type) -
          CHANGE_DEPLOY_ORDER.indexOf(b.type),
      );

    // Refused BEFORE the first request: a mid-run 403 leaves the account half-changed
    // and every retry fails at the same place.
    const forbidden = ordered.filter((c) => {
      const needed =
        CHANGE_PERMISSION[c.type as keyof typeof CHANGE_PERMISSION];
      return needed && !permission[needed.module]?.[needed.action];
    });
    if (forbidden.length > 0) {
      setIsDeploying(false);
      deployInFlight.current = false;
      notify({
        title: t("controlCenter.deployFailed"),
        description: t("controlCenter.youDonTHavePermissionToRemoveOther", {
          getChangeApiCallC: forbidden
            .map((c) => getChangeApiCall(c))
            .join(", "),
          forbidden: forbidden.length,
        }),
        backgroundColor: "bg-red-500",
      });
      return false;
    }

    // A policy carrying both would be written and then destroyed. The trackers
    // keep them exclusive; this refuses to guess if a future path breaks that.
    const contradicted = ordered.find(
      (c) =>
        c.type === "delete-policy" &&
        ordered.some(
          (o) => o.type === "update-policy" && o.policyId === c.policyId,
        ),
    );
    if (contradicted) {
      setIsDeploying(false);
      deployInFlight.current = false;
      notify({
        title: t("controlCenter.deployFailed"),
        description: t("controlCenter.policyIsMarkedBothForUpdateAndFor", {
          string_Policy:
            (contradicted as { name?: string }).name ?? t("common.policy"),
        }),
        backgroundColor: "bg-red-500",
      });
      return false;
    }

    const run = async () => {
      for (const change of ordered) {
        // Coalescing keeps a change's id across edits, so compare the payload too.
        const deployed = doneSignatures.current.get(change.id);
        if (deployed !== undefined && deployed === changeSignature(change)) {
          continue;
        }
        setDeployStatus((p) => ({ ...p, [change.id]: "deploying" }));
        try {
          await executeChange(change, createdIds.current.get(change.id));
        } catch (err) {
          setDeployStatus((p) => ({ ...p, [change.id]: "error" }));
          const label = getChangeLabel(change, t).title;
          const e = err as { message?: string; code?: number };
          // Failed + remaining changes stay in the draft for a retry.
          throw {
            message: t("controlCenter.changeError", {
              label: label,
              requestFailed: e?.message ?? t("controlCenter.apiRequestFailed"),
            }),
            code: e?.code ?? 0,
          };
        }
        doneSignatures.current.set(change.id, changeSignature(change));
        setDeployStatus((p) => ({ ...p, [change.id]: "done" }));
      }
    };

    // Progress shows per-change in the modal, so only a failure raises a toast.
    try {
      await run();
      return true;
    } catch (err) {
      // The no-op catch avoids an unhandled rejection before notify attaches its handler.
      const rejected = Promise.reject(err);
      void rejected.catch(() => {});
      notify({
        title: t("controlCenter.deployFailed"),
        // Only reached on rejection, where the toast renders the error instead.
        description: t("controlCenter.theDeployStoppedOnAFailedChange"),
        promise: rejected,
      });
      return false;
    } finally {
      // Await revalidation so the live view rebuilds from fresh data on exit.
      await Promise.all([
        mutate("/groups"),
        mutate("/policies"),
        mutate("/networks"),
        mutate("/networks/resources"),
        mutate("/users?service_user=false"),
        mutate("/exit-nodes"),
      ]).catch(() => {});
      setIsDeploying(false);
      deployInFlight.current = false;
    }
  }, [
    t,
    changes,
    permission,
    groups,
    networks,
    networkResources,
    users,
    peers,
    peerRequest,
    exitNodeRequest,
    groupRequest,
    policyRequest,
    networkRequest,
    resourceRequest,
    routerRequest,
    userRequest,
    addProvider,
    saveProvider,
    deleteProvider,
    addAgentPolicy,
    saveAgentPolicy,
    removeAgentPolicy,
  ]);

  // "done" holds only while the payload matches what the run sent; an edited
  // change gets its row menu back and re-sends on retry.
  const effectiveStatus = useMemo(() => {
    let out: Record<string, DeployStatus> | null = null;
    for (const change of changes) {
      if (
        deployStatus[change.id] === "done" &&
        doneSignatures.current.get(change.id) !== changeSignature(change)
      ) {
        out = out ?? { ...deployStatus };
        delete out[change.id];
      }
    }
    return out ?? deployStatus;
  }, [changes, deployStatus]);

  return { deploy, isDeploying, deployStatus: effectiveStatus };
}
