import {
  type MessageFormatElement,
  parse,
  TYPE,
} from "@formatjs/icu-messageformat-parser";
import { readFileSync } from "node:fs";
import ts from "typescript";
import type { AbstractIntlMessages } from "use-intl/core";
import { describe, expect, it } from "vitest";
import { defaultLocale, isLocale, localeIds, locales } from "./locales";
import { createTranslations, englishTranslations } from "./translate";

function flatten(
  messages: AbstractIntlMessages,
  prefix = "",
): [string, string][] {
  return Object.entries(messages).flatMap(([key, value]) => {
    const path = prefix ? `${prefix}.${key}` : key;
    return typeof value === "string" ? [[path, value]] : flatten(value, path);
  });
}

function signature(message: string) {
  const argumentsAndTags = new Set<string>();

  function visit(elements: MessageFormatElement[]) {
    for (const element of elements) {
      if (element.type === TYPE.literal || element.type === TYPE.pound)
        continue;
      if (element.type === TYPE.tag) {
        argumentsAndTags.add(`tag:${element.value}`);
        visit(element.children);
      } else {
        argumentsAndTags.add(`arg:${element.value}`);
        if (element.type === TYPE.plural || element.type === TYPE.select) {
          for (const option of Object.values(element.options))
            visit(option.value);
        }
      }
    }
  }

  visit(parse(message));
  return Array.from(argumentsAndTags).sort();
}

// JSON.parse silently overwrites duplicate properties, so inspect the source too.
function validateCatalogJson(raw: string) {
  const parsed: unknown = JSON.parse(raw);
  function validateValues(value: unknown): void {
    if (typeof value === "string") return;
    if (!value || typeof value !== "object" || Array.isArray(value))
      throw new Error("Catalog values must be strings or message objects");
    Object.values(value).forEach(validateValues);
  }
  validateValues(parsed);
  const source = ts.parseJsonText("catalog.json", raw);
  function visit(node: ts.Node) {
    if (ts.isObjectLiteralExpression(node)) {
      const keys = new Set<string>();
      for (const property of node.properties) {
        if (
          !ts.isPropertyAssignment(property) ||
          !ts.isStringLiteral(property.name)
        )
          continue;
        const key = property.name.text;
        if (keys.has(key)) throw new Error(`Duplicate catalog key: ${key}`);
        keys.add(key);
      }
    }
    ts.forEachChild(node, visit);
  }
  visit(source);
}

// Product names and literal labels from third-party consoles stay verbatim.
const untranslatedNames = new Set([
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
  "integrations.idpAzureActiveDirectory",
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
  "mfa.netBirdMFA",
  "notifications.webhookURL",
  "onboarding.newProxy",
  "onboarding.notPrivate",
  "onboarding.privateCluster",
  "peers.netbirdIp",
  "peers.netbirdIpv6",
  "webhooks.httpsApiExampleComWebhook",
]);

function literalText(message: string): string {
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

const sourceMessages = new Map(flatten(locales[defaultLocale].messages));

describe("Dashboard catalogs", () => {
  it("loads valid source JSON without duplicate keys or non-message values", () => {
    for (const locale of localeIds) {
      const raw = readFileSync(`src/i18n/messages/${locale}.json`, "utf8");
      expect(() => validateCatalogJson(raw), locale).not.toThrow();
    }
  });

  it("rejects duplicate keys even when JSON escapes spell the same property", () => {
    expect(() =>
      validateCatalogJson('{"common":{"ok":"OK","ok":"Again"}}'),
    ).toThrow("Duplicate catalog key");
    expect(() =>
      validateCatalogJson(String.raw`{"common":{"ok":"OK","\u006fk":"Again"}}`),
    ).toThrow("Duplicate catalog key");
    expect(() => validateCatalogJson('{"common":{"ok":true}}')).toThrow(
      "Catalog values",
    );
    expect(() => validateCatalogJson('{"common":')).toThrow();
  });

  it("keeps Chinese messages translated except documented product and external field names", () => {
    for (const [key, message] of flatten(locales["zh-Hans"].messages)) {
      const prose = literalText(message);
      if (/[a-zA-Z]{3}/.test(prose) && !/\p{Script=Han}/u.test(prose))
        expect(untranslatedNames.has(key), `${key}: ${message}`).toBe(true);
    }
  });

  it("registers canonical locale IDs with safe lookup", () => {
    expect(Intl.getCanonicalLocales(localeIds)).toEqual(localeIds);
    expect(isLocale("zh-Hans")).toBe(true);
    expect(isLocale("zh-TW")).toBe(false);
    expect(isLocale("constructor")).toBe(false);
  });

  it("keeps Simplified Chinese complete for the migrated strings", () => {
    expect(
      flatten(locales["zh-Hans"].messages)
        .map(([key]) => key)
        .sort(),
    ).toEqual(Array.from(sourceMessages.keys()).sort());
  });

  it("keeps valid ICU messages and matching variables and rich text tags", () => {
    for (const locale of localeIds) {
      for (const [key, message] of flatten(locales[locale].messages)) {
        const original = sourceMessages.get(key);
        expect(
          original,
          `${locale} ${key} is registered in English`,
        ).toBeDefined();
        expect(message.trim(), `${locale} ${key} is not blank`).not.toBe("");
        expect(signature(message), `${locale} ${key} placeholders`).toEqual(
          signature(original!),
        );
      }
    }
  });

  it("detects missing variables and rich tags while allowing Chinese plural simplification", () => {
    expect(signature("{count, plural, one {# peer} other {# peers}}")).toEqual(
      signature("{count} 个节点"),
    );
    expect(signature("<link>Open {name}</link>")).not.toEqual(
      signature("打开 {name}"),
    );
    expect(signature("{name} {count}")).not.toEqual(signature("{name}"));
  });

  it("falls back to English per message for a partial locale", () => {
    const t = createTranslations("fr", { common: { peers: "Pairs" } });
    expect(t("common.peers")).toBe("Pairs");
    expect(t("common.settings")).toBe("Settings");
    expect(t("routes.confirmDeleteTitle", { name: "office" })).toBe(
      "Delete 'office'?",
    );
  });

  it("keeps a network identifier in the translated toast and confirmation", () => {
    const locale = "zh-Hans";
    const t = createTranslations(locale, locales[locale].messages);
    expect(t("routeGroup.deleteTitle", { name: "office-west" })).toBe(
      "删除网络「office-west」",
    );
    expect(t("routeGroup.confirmDeleteTitle", { name: "office-west" })).toBe(
      "删除网络「office-west」？",
    );
    expect(
      englishTranslations("routeGroup.deleteTitle", { name: "office-west" }),
    ).toBe("Delete Network office-west");
  });

  it("localizes multiple selections and preserves text entered by users", () => {
    const t = createTranslations("zh-Hans", locales["zh-Hans"].messages);
    expect(t("tables.roleCount", { count: 2 })).toBe("2 个角色");
    expect(t("tables.removeFilter", { filter: "状态" })).toBe(
      "移除「状态」筛选条件",
    );
    expect(
      t("networks.resourceCreatedMessage", { name: "office {blue}" }),
    ).toBe("资源「office {blue}」已创建。");
    expect(t("users.creatingNamedInvite", { name: "Ava" })).toBe(
      "正在为「Ava」创建邀请链接…",
    );
  });
});
