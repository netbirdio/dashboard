import { describe, expect, it } from "vitest";
import { getLicenseUrl } from "@/modules/billing/trial/licenseUrl";

describe("getLicenseUrl", () => {
  it("tags the on-prem pricing link and keeps the anchor after the query", () => {
    expect(getLicenseUrl({ feature: "TRAFFIC_EVENTS" })).toBe(
      "https://netbird.io/pricing?utm_source=dashboard_oss&utm_campaign=get_license&utm_content=traffic_events#on-prem",
    );
  });

  it("points Agent Network-only deployments at the Agent Network pricing page", () => {
    expect(
      getLicenseUrl({ feature: "EDR", agentNetworkOnly: true }),
    ).toBe(
      "https://netbird.ai/pricing?utm_source=dashboard_oss&utm_campaign=get_license&utm_content=edr",
    );
  });

  it("omits utm_content when no feature is given", () => {
    expect(getLicenseUrl({})).toBe(
      "https://netbird.io/pricing?utm_source=dashboard_oss&utm_campaign=get_license#on-prem",
    );
  });
});
