import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchHetznerCatalog } from "./ClusterCloudDeploy";

const deprecation = {
  announced: "2026-01-01T00:00:00Z",
  unavailable_after: "2026-04-01T00:00:00Z",
};

const stubHetznerApi = (responses: Record<string, unknown>) => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      const resource = new URL(url).pathname.replace("/v1/", "");
      const body = responses[resource];
      return body
        ? Response.json(body)
        : Response.json(
            { error: { message: "API functionality was removed" } },
            { status: 410 },
          );
    }),
  );
};

describe("fetchHetznerCatalog", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("offers only server types that can be ordered in each location", async () => {
    stubHetznerApi({
      server_types: {
        server_types: [
          {
            id: 2,
            name: "cx33",
            cores: 4,
            memory: 8,
            locations: [
              { name: "nbg1", available: true, deprecation: null },
              { name: "fsn1", available: false, deprecation: null },
            ],
          },
          {
            id: 1,
            name: "cx23",
            cores: 2,
            memory: 4,
            locations: [
              { name: "nbg1", available: true, deprecation: null },
              { name: "hel1", available: true, deprecation: null },
              { name: "fsn1", available: true, deprecation },
            ],
          },
        ],
      },
      locations: {
        locations: [
          { name: "nbg1", city: "Nuremberg", country: "DE" },
          { name: "fsn1", city: "Falkenstein", country: "DE" },
          { name: "hel1", city: "Helsinki", country: "FI" },
        ],
      },
      ssh_keys: { ssh_keys: [{ id: 7, name: "laptop", public_key: "ssh" }] },
    });

    const catalog = await fetchHetznerCatalog("token");

    expect(catalog.availableTypeIds).toEqual({ nbg1: [1, 2], hel1: [1] });
    expect(catalog.locations).toEqual([
      { name: "hel1", label: "Helsinki, FI (hel1)" },
      { name: "nbg1", label: "Nuremberg, DE (nbg1)" },
    ]);
    expect(catalog.serverTypes.map((t) => t.name)).toEqual(["cx23", "cx33"]);
    expect(catalog.sshKeys).toEqual([{ id: 7, name: "laptop" }]);
  });
});
