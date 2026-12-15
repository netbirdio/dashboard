// Keeps exit nodes and their policies in the browser, for specs whose exit node
// uses a peer from routeMockPeer(): management rejects a peer it doesn't know
// (422 "Peer … not found"), and the test environment has no real peer to use.
// Exit nodes and policies created while this runs exist only in the browser;
// they are listed after the real ones, and deleting the exit node deletes its
// policies, as management does. Everything else stays real.
import type { APIResponse, Page, Route } from "@playwright/test";

type ExitNode = { id: string; name: string; [key: string]: unknown };

type Rule = {
  sources?: string[] | null;
  destinationResource?: { id: string; type: string };
  [key: string]: unknown;
};

type Policy = {
  id: string;
  name: string;
  rules: Rule[];
  [key: string]: unknown;
};

type Group = { id: string; name: string };

const exitNodePath = /\/api\/exit-nodes(?:\/([^/?]+))?$/;
const policyPath = /\/api\/policies(?:\/([^/?]+))?$/;

export type MockExitNodeRoute = { dispose(): Promise<void> };

export async function routeMockExitNodes(
  page: Page,
): Promise<MockExitNodeRoute> {
  const exitNodes: ExitNode[] = [];
  const policies: Policy[] = [];
  let nextId = 0;
  const newId = (kind: string) => `e2e-mock-${kind}-${++nextId}`;

  // The real list, or none when this management build doesn't serve it.
  const realList = async <T>(
    fetch: () => Promise<APIResponse>,
  ): Promise<T[]> => {
    const response = await fetch();
    if (!response.ok()) return [];
    const json = await response.json().catch(() => []);
    return Array.isArray(json) ? json : [];
  };

  const onExitNodes = async (route: Route) => {
    const request = route.request();
    const id = new URL(request.url()).pathname.match(exitNodePath)?.[1];
    const method = request.method();

    if (method === "GET" && !id) {
      const real = await realList<ExitNode>(() => route.fetch());
      return route.fulfill({ json: [...real, ...exitNodes] });
    }
    if (method === "POST" && !id) {
      const exitNode = { ...request.postDataJSON(), id: newId("exit-node") };
      exitNodes.push(exitNode);
      return route.fulfill({ json: exitNode });
    }
    const mocked = exitNodes.find((n) => n.id === id);
    if (!mocked) return route.fallback();
    if (method === "PUT") {
      Object.assign(mocked, request.postDataJSON(), { id });
      return route.fulfill({ json: mocked });
    }
    if (method === "DELETE") {
      exitNodes.splice(exitNodes.indexOf(mocked), 1);
      const kept = policies.filter(
        (p) => !p.rules.some((r) => r.destinationResource?.id === id),
      );
      policies.splice(0, policies.length, ...kept);
      return route.fulfill({ json: {} });
    }
    return route.fallback();
  };

  const onPolicies = async (route: Route) => {
    const request = route.request();
    const id = new URL(request.url()).pathname.match(policyPath)?.[1];
    const method = request.method();
    const ownsExitNode = (body: Policy) =>
      body.rules?.some((r) =>
        exitNodes.some((n) => n.id === r.destinationResource?.id),
      );

    if (method === "GET" && !id) {
      const real = await realList<Policy>(() => route.fetch());
      // The API returns a rule's source groups as objects, not ids.
      const groupsUrl = request.url().replace(policyPath, "/api/groups");
      const groups = await realList<Group>(() =>
        route.fetch({ url: groupsUrl, method: "GET" }),
      );
      const withGroups = policies.map((p) => ({
        ...p,
        rules: p.rules.map((r) => ({
          ...r,
          sources: (r.sources ?? []).map(
            (s) => groups.find((g) => g.id === s) ?? { id: s, name: s },
          ),
        })),
      }));
      return route.fulfill({ json: [...real, ...withGroups] });
    }
    if (method === "POST" && !id) {
      const body = request.postDataJSON() as Policy;
      // Only a policy for a mocked exit node; management would reject it.
      if (!ownsExitNode(body)) return route.fallback();
      const policy: Policy = {
        ...body,
        id: newId("policy"),
        rules: body.rules.map((r) => ({ ...r, id: newId("rule") })),
      };
      policies.push(policy);
      return route.fulfill({ json: policy });
    }
    const mocked = policies.find((p) => p.id === id);
    if (!mocked) return route.fallback();
    if (method === "DELETE") {
      policies.splice(policies.indexOf(mocked), 1);
      return route.fulfill({ json: {} });
    }
    return route.fallback();
  };

  const isExitNodes = (url: URL) => exitNodePath.test(url.pathname);
  const isPolicies = (url: URL) => policyPath.test(url.pathname);
  await page.route(isExitNodes, onExitNodes);
  await page.route(isPolicies, onPolicies);

  return {
    dispose: async () => {
      await page.unroute(isExitNodes, onExitNodes);
      await page.unroute(isPolicies, onPolicies);
    },
  };
}
