import { PlanFeatures } from "@/cloud/cloud-hooks/useIsFeatureLocked";

const ON_PREM_PRICING_URL = "https://netbird.io/pricing";
const AGENT_NETWORK_PRICING_URL = "https://netbird.ai/pricing";

export const getLicenseUrl = ({
  feature,
  agentNetworkOnly = false,
}: {
  feature?: keyof typeof PlanFeatures;
  agentNetworkOnly?: boolean;
}) => {
  const url = new URL(
    agentNetworkOnly ? AGENT_NETWORK_PRICING_URL : ON_PREM_PRICING_URL,
  );
  url.searchParams.set("utm_source", "dashboard_oss");
  url.searchParams.set("utm_campaign", "get_license");
  if (feature) url.searchParams.set("utm_content", feature.toLowerCase());
  if (!agentNetworkOnly) url.hash = "on-prem";
  return url.toString();
};
