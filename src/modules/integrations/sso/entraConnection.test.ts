import { describe, expect, it } from "vitest";
import { SSOConnection } from "@/interfaces/IdentityProvider";
import { resolveEntraConnection } from "./entraConnection";

const sso = (strategy: string, name: string): SSOConnection => ({
  id: "con_real",
  strategy,
  name,
  provider: name,
});

describe("resolveEntraConnection", () => {
  it("names an enterprise connection from the user id", () => {
    expect(
      resolveEntraConnection([], "waad|con-tRTIsw|00000000-0000-0000"),
    ).toMatchObject({ strategy: "waad", name: "con-tRTIsw" });
  });

  it("detects the azure-oauth2 social connection", () => {
    expect(
      resolveEntraConnection([], "oauth2|azure-oauth2|12345"),
    ).toMatchObject({ strategy: "oauth2", name: "azure-oauth2" });
  });

  it("keeps the real connection id when the auth service reports it", () => {
    const connections = [sso("waad", "con-other"), sso("waad", "con-tRTIsw")];
    expect(resolveEntraConnection(connections, "waad|con-tRTIsw|0000")).toBe(
      connections[1],
    );
  });

  it("does not read a connection out of a two-segment id", () => {
    // Would otherwise prefix users with "auth0|507f1f".
    expect(
      resolveEntraConnection([sso("okta", "con-okta")], "auth0|507f1f"),
    ).toBeUndefined();
  });

  it("falls back to a reported Entra connection for a non-Entra login", () => {
    const connections = [sso("waad", "con-tRTIsw")];
    expect(resolveEntraConnection(connections, "auth0|507f1f")).toBe(
      connections[0],
    );
  });
});
