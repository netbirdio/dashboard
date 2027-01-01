import {
  type MessageFormatElement,
  parse,
  TYPE,
} from "@formatjs/icu-messageformat-parser";
import ts from "typescript";
import type { AbstractIntlMessages } from "use-intl/core";

// Product names and literal labels from third-party consoles stay verbatim.
export const untranslatedNames = new Set([
  "agentNetwork.anthropicSdk",
  "agentNetwork.claudeCode",
  "agentNetwork.codex",
  "agentNetwork.kimiCli",
  "agentNetwork.openaiSdk",
  "agentNetwork.shell",
  "agentNetwork.tokens",
  "dns.cloudflareDns",
  "dns.googleDns",
  "dns.quad9Dns",
  "integrations.edrAzureActiveDirectory",
  "integrations.idpEntraId",
  "integrations.idpEntraIdApi",
  "integrations.idpEntraScimName",
  "integrations.idpGoogleGroupsLabel",
  "integrations.idpGoogleRead",
  "integrations.idpGoogleReadOnlyRole",
  "integrations.idpGoogleUsersLabel",
  "integrations.idpGoogleWorkspace",
  "integrations.idpJumpcloud",
  "integrations.idpOkta",
  "integrations.streamingPlatformDatadogLabel",
  "integrations.streamingPlatformFirehoseLabel",
  "integrations.streamingPlatformS3Label",
  "mcp.clientClaude",
  "mcp.clientClaudeCode",
  "mcp.clientCodex",
  "mcp.clientCursor",
  "mcp.clientGeminiCli",
  "mcp.clientVscode",
  "mcp.title",
  "mfa.netBirdMFA",
  "notifications.webhookURL",
  "peer.android",
  "peers.netbirdIp",
  "peers.netbirdIpv6",
  "remoteAccess.vncCtrlAltDel",
  "remoteAccess.vncDocumentTitle",
  "webhooks.httpsApiExampleComWebhook",
]);

export function flatten(
  messages: AbstractIntlMessages,
  prefix = "",
): [string, string][] {
  return Object.entries(messages).flatMap(([key, value]) => {
    const path = prefix ? `${prefix}.${key}` : key;
    return typeof value === "string" ? [[path, value]] : flatten(value, path);
  });
}

export function catalogHasKey(
  catalog: AbstractIntlMessages,
  key: string,
): boolean {
  const message = key
    .split(".")
    .reduce<unknown>(
      (node, part) =>
        node && typeof node === "object" && part in node
          ? (node as Record<string, unknown>)[part]
          : undefined,
      catalog,
    );
  return typeof message === "string";
}

export function literalText(message: string): string {
  function visit(elements: MessageFormatElement[]): string {
    return elements
      .map((element) => {
        if (element.type === TYPE.literal) return element.value;
        if (element.type === TYPE.tag) return visit(element.children);
        if (element.type === TYPE.select || element.type === TYPE.plural)
          return Object.values(element.options)
            .map((option) => visit(option.value))
            .join(" ");
        return "";
      })
      .join("");
  }
  return visit(parse(message));
}

/**
 * Collects every string literal in a TypeScript source text, including the
 * static pieces of template literals. Message ids are always static literals
 * here: `MessageId` is derived from the catalog, so dynamic keys do not
 * type-check.
 */
export function sourceStringLiterals(fileName: string, text: string): Set<string> {
  const literals = new Set<string>();
  const source = ts.createSourceFile(
    fileName,
    text,
    ts.ScriptTarget.Latest,
    true,
  );
  source.forEachChild(function visit(node) {
    if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node))
      literals.add(node.text);
    else if (ts.isTemplateExpression(node)) {
      literals.add(node.head.text);
      for (const span of node.templateSpans) literals.add(span.literal.text);
    }
    ts.forEachChild(node, visit);
  });
  return literals;
}

/** Walks every string value and property name of parsed JSON text. */
export function jsonStringLiterals(raw: string): Set<string> {
  const literals = new Set<string>();
  const stack: unknown[] = [JSON.parse(raw)];
  while (stack.length > 0) {
    const current = stack.pop();
    if (typeof current === "string") literals.add(current);
    else if (Array.isArray(current)) stack.push(...current);
    else if (current && typeof current === "object")
      for (const [key, value] of Object.entries(current)) {
        literals.add(key);
        stack.push(value);
      }
  }
  return literals;
}
