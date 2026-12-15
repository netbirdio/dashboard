/**
 * How the Okta sync card connects, by deployment:
 * - "sso": NetBird Cloud. The integration hangs off the account's Okta SSO
 *   connection, which the auth service provides and the Single Sign-On tab
 *   sets up; that tab, like the auth service, exists on NetBird Cloud only.
 * - "connector": self-hosted with the embedded IdP. There is no auth service, so
 *   the admin picks an Okta connector from Settings > Identity Providers.
 * - "unavailable": self-hosted without the embedded IdP. There is no Okta
 *   connector to pick and no auth service to learn an Okta SSO connection from,
 *   so the card offers no setup and points to Generic SCIM.
 */
export type OktaSyncMode = "sso" | "connector" | "unavailable";

export const getOktaSyncMode = (
  netbirdCloud: boolean,
  embeddedIdP: boolean,
): OktaSyncMode => {
  if (netbirdCloud) return "sso";
  return embeddedIdP ? "connector" : "unavailable";
};

export type OktaIntegrationRequest = {
  connection_name: string;
  connector_id?: string;
};

/**
 * The body for POST /integrations/okta-scim-idp, or undefined while it cannot
 * be built yet. On self-hosted the connector ID also serves as the connection
 * name: it is unique and never changes, and the server prefixes every synced
 * group's ID with it (okta|<connection_name>|<id>).
 */
export const getOktaIntegrationRequest = (
  mode: OktaSyncMode,
  ssoConnectionName: string | undefined,
  connectorId: string,
): OktaIntegrationRequest | undefined => {
  if (mode === "sso") {
    if (!ssoConnectionName) return;
    return {
      connection_name: ssoConnectionName,
      ...(connectorId ? { connector_id: connectorId } : {}),
    };
  }
  if (mode === "connector") {
    if (!connectorId) return;
    return { connection_name: connectorId, connector_id: connectorId };
  }
  return;
};

/**
 * The body for POST /integrations/okta-scim-idp/{id}/token. The self-hosted
 * server reads no body there; NetBird Cloud keeps getting the connection name
 * it always got.
 */
export const getOktaTokenRequest = (
  mode: OktaSyncMode,
  ssoConnectionName: string | undefined,
): { connection_name?: string } =>
  mode === "sso" && ssoConnectionName
    ? { connection_name: ssoConnectionName }
    : {};

/**
 * The picked connector if the provider list the page has loaded still has it
 * as an Okta connector, else "". The setup keeps the pick while the page is
 * open, so a connector a refetch no longer returns must not count as picked.
 * One deleted since the last fetch still does; the create's error covers it.
 */
export const getSelectableConnectorId = (
  connectorId: string,
  providers: { id: string; type: string }[] | undefined,
): string =>
  connectorId &&
  providers?.some((p) => p.id === connectorId && p.type === "okta")
    ? connectorId
    : "";

/**
 * The message that refuses a setup on self-hosted when an Okta integration
 * already exists for another connector, else undefined. The integration's
 * connector never changes, so the setup would otherwise hand out the token of
 * an integration bound to a connector the admin did not pick.
 */
export const getConnectorConflict = (
  mode: OktaSyncMode,
  existingConnectorId: string | undefined,
  selectedConnectorId: string,
): string | undefined => {
  if (mode !== "connector" || !existingConnectorId) return;
  if (existingConnectorId === selectedConnectorId) return;
  return "An Okta integration already exists for another connector. Delete it in the Okta integration's Danger Zone, then set it up again with this connector.";
};
