import { describe, expect, it } from "vitest";
import {
  getConnectorConflict,
  getOktaIntegrationRequest,
  getOktaSyncMode,
  getOktaTokenRequest,
  getSelectableConnectorId,
} from "./oktaSyncMode";

const connector = "okta-dcfupkn5v1f000b381gg";

describe("getOktaSyncMode", () => {
  it("needs the Okta SSO connection on NetBird Cloud, embedded IdP or not", () => {
    expect(getOktaSyncMode(true, false)).toBe("sso");
    expect(getOktaSyncMode(true, true)).toBe("sso");
  });

  it("uses an Okta connector on self-hosted with the embedded IdP", () => {
    expect(getOktaSyncMode(false, true)).toBe("connector");
  });

  it("is unavailable on self-hosted without the embedded IdP", () => {
    expect(getOktaSyncMode(false, false)).toBe("unavailable");
  });
});

describe("getOktaIntegrationRequest", () => {
  it("names a Cloud integration after the SSO connection, as before", () => {
    expect(getOktaIntegrationRequest("sso", "okta-conn", "")).toEqual({
      connection_name: "okta-conn",
    });
  });

  it("keeps a connector picked on Cloud, as before", () => {
    expect(getOktaIntegrationRequest("sso", "okta-conn", connector)).toEqual({
      connection_name: "okta-conn",
      connector_id: connector,
    });
  });

  it("waits for the SSO connection on Cloud", () => {
    expect(getOktaIntegrationRequest("sso", undefined, connector)).toBeUndefined();
  });

  it("names a self-hosted integration after its connector", () => {
    expect(getOktaIntegrationRequest("connector", undefined, connector)).toEqual({
      connection_name: connector,
      connector_id: connector,
    });
  });

  it("ignores a stray SSO connection on self-hosted", () => {
    expect(getOktaIntegrationRequest("connector", "okta-conn", connector)).toEqual({
      connection_name: connector,
      connector_id: connector,
    });
  });

  it("waits for a connector on self-hosted", () => {
    expect(getOktaIntegrationRequest("connector", undefined, "")).toBeUndefined();
  });

  it("never creates one where Okta sync is unavailable", () => {
    expect(getOktaIntegrationRequest("unavailable", "okta-conn", connector)).toBeUndefined();
  });
});

describe("getOktaTokenRequest", () => {
  it("sends the SSO connection name on Cloud, as before", () => {
    expect(getOktaTokenRequest("sso", "okta-conn")).toEqual({
      connection_name: "okta-conn",
    });
  });

  it("sends an empty body on self-hosted", () => {
    expect(getOktaTokenRequest("connector", undefined)).toEqual({});
  });
});

describe("getSelectableConnectorId", () => {
  const providers = [
    { id: connector, type: "okta" },
    { id: "oidc-dcfupkn5v1f000b381h0", type: "oidc" },
  ];

  it("keeps a pick that is still an Okta connector", () => {
    expect(getSelectableConnectorId(connector, providers)).toBe(connector);
  });

  it("drops a pick whose connector was deleted", () => {
    expect(getSelectableConnectorId(connector, [])).toBe("");
    expect(
      getSelectableConnectorId(connector, [{ id: "okta-other", type: "okta" }]),
    ).toBe("");
  });

  it("drops a pick that is not an Okta connector", () => {
    expect(getSelectableConnectorId("oidc-dcfupkn5v1f000b381h0", providers)).toBe("");
  });

  it("has nothing to keep before the connectors have loaded or without a pick", () => {
    expect(getSelectableConnectorId(connector, undefined)).toBe("");
    expect(getSelectableConnectorId("", providers)).toBe("");
  });
});

describe("getConnectorConflict", () => {
  it("lets a setup resume with the connector the integration has", () => {
    expect(getConnectorConflict("connector", connector, connector)).toBeUndefined();
  });

  it("refuses another connector than the integration's, naming the way out", () => {
    expect(
      getConnectorConflict("connector", connector, "okta-other"),
    ).toMatch(/Delete it .* then set it up again/);
  });

  it("has nothing to compare without an integration or with one that has no connector", () => {
    expect(getConnectorConflict("connector", undefined, connector)).toBeUndefined();
    expect(getConnectorConflict("connector", "", connector)).toBeUndefined();
  });

  it("leaves NetBird Cloud alone, where the connector is not picked here", () => {
    expect(getConnectorConflict("sso", connector, "")).toBeUndefined();
  });
});
