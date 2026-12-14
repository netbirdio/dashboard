import { SSOConnection } from "@/interfaces/IdentityProvider";

// Entra ID reaches Auth0 either as an enterprise connection (strategy "waad",
// tenant-specific name) or as the "azure-oauth2" social connection.
const isAzure = (strategy: string, name: string) =>
  strategy === "waad" || name === "azure-oauth2";

/**
 * Finds the Entra connection to prefix SCIM user ids with, preferring the one
 * the user signed in with ("waad|con-tRTIsw|<id>") over the auth service list.
 */
export const resolveAzureConnection = (
  ssos?: SSOConnection[],
  sub?: string | null,
): SSOConnection | undefined => {
  const [strategy, name, ...rest] = (sub ?? "").split("|");

  if (rest.length === 0 || !isAzure(strategy, name)) {
    return ssos?.find((sso) => isAzure(sso.strategy, sso.name));
  }

  return (
    ssos?.find((sso) => sso.strategy === strategy && sso.name === name) ?? {
      strategy,
      name,
      provider: name,
      id: "none", // derived from the user profile, so no real connection id
    }
  );
};
