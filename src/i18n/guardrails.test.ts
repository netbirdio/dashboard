import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";
import {
  catalogHasKey,
  flatten,
  jsonStringLiterals,
  literalText,
  sourceStringLiterals,
  untranslatedNames,
} from "./catalog-scan";
import { locales } from "./locales";

// Message ids must be statically matchable: `MessageId` is derived from the
// English catalog, so a dynamic key does not type-check in the first place.
// These guards keep upstream merges honest: no silently stranded catalog
// keys, no call sites pointing outside the catalog, no raw English UI copy
// sneaking into newly localized modules.

// Keys that cannot be matched statically. Keep empty: add an entry only for a
// key referenced through a genuinely dynamic construction, with a comment.
const dynamicallyReferencedKeys: string[] = [];

const TRANSLATION_CALLEES = new Set(["t", "translate", "englishTranslations"]);
const MESSAGE_ID_PROPS = new Set([
  "labelId",
  "ariaLabelId",
  "textId",
  "tagId",
  "linkTextId",
]);

// Modules localized for v2.104.0; UI copy here must come from the catalog.
const LOCALIZED_MODULES = [
  "src/modules/exit-nodes",
  "src/app/(dashboard)/exit-nodes",
  "src/modules/remote-access/vnc",
  "src/modules/assistant",
  "src/modules/mcp",
  "src/modules/integrations/event-streaming",
  "src/modules/integrations/edr",
  "src/modules/control-center/agent",
  "src/components/table",
];
const COPY_ATTRIBUTES = new Set(["aria-label", "placeholder", "title"]);

function sourceFiles(root: string): string[] {
  return readdirSync(root, { recursive: true })
    .map(String)
    .map((file) => `${root}/${file}`)
    .filter(
      (file) =>
        /\.(ts|tsx)$/.test(file) &&
        !file.startsWith("src/i18n/messages/") &&
        !/\.(test|spec)\./.test(file),
    );
}

const inLocalizedModule = (file: string) =>
  LOCALIZED_MODULES.some((dir) => file.startsWith(`${dir}/`));

const catalog = locales.en.messages;
const catalogKeys = flatten(catalog).map(([key]) => key);

const referencedLiterals = new Set<string>();
const unknownCallSiteIds = new Map<string, string>();
const hardcodedCopy: string[] = [];

for (const file of sourceFiles("src")) {
  const text = readFileSync(file, "utf8");
  for (const literal of sourceStringLiterals(file, text))
    referencedLiterals.add(literal);

  const source = ts.createSourceFile(
    file,
    text,
    ts.ScriptTarget.Latest,
    true,
  );
  source.forEachChild(function visit(node) {
    if (ts.isCallExpression(node)) {
      let callee = node.expression;
      if (ts.isPropertyAccessExpression(callee) && callee.name.text === "rich")
        callee = callee.expression;
      const name = ts.isIdentifier(callee)
        ? callee.text
        : ts.isPropertyAccessExpression(callee)
          ? callee.name.text
          : undefined;
      if (
        name !== undefined &&
        TRANSLATION_CALLEES.has(name) &&
        node.arguments[0] &&
        (ts.isStringLiteral(node.arguments[0]) ||
          ts.isNoSubstitutionTemplateLiteral(node.arguments[0])) &&
        !catalogHasKey(catalog, node.arguments[0].text)
      )
        unknownCallSiteIds.set(node.arguments[0].text, file);
    }
    if (
      ((ts.isPropertyAssignment(node) && ts.isIdentifier(node.name)) ||
        (ts.isJsxAttribute(node) && ts.isIdentifier(node.name))) &&
      MESSAGE_ID_PROPS.has(node.name.text) &&
      node.initializer &&
      ts.isStringLiteral(node.initializer) &&
      !catalogHasKey(catalog, node.initializer.text)
    )
      unknownCallSiteIds.set(node.initializer.text, file);
    if (
      ts.isJsxAttribute(node) &&
      ts.isIdentifier(node.name) &&
      COPY_ATTRIBUTES.has(node.name.text) &&
      node.initializer &&
      ts.isStringLiteral(node.initializer) &&
      inLocalizedModule(file)
    ) {
      const value = node.initializer.text;
      if (/[a-zA-Z]{3}/.test(value) && value.trim().includes(" "))
        hardcodedCopy.push(`${file}: ${node.name.text}="${value}"`);
    }
    ts.forEachChild(node, visit);
  });
}

for (const id of jsonStringLiterals(
  readFileSync("announcements.json", "utf8"),
))
  referencedLiterals.add(id);

describe("Catalog guardrails", () => {
  it("leaves no catalog key unreferenced by product source", () => {
    const stranded = catalogKeys.filter(
      (key) =>
        !referencedLiterals.has(key) &&
        !dynamicallyReferencedKeys.includes(key),
    );
    expect(
      stranded,
      "Delete these keys from en.json and zh-Hans.json, wire their call sites up, or add them to dynamicallyReferencedKeys with a comment",
    ).toEqual([]);
  });

  it("resolves every translation call site to a catalog entry", () => {
    expect(
      [...unknownCallSiteIds.entries()].map(
        ([key, file]) => `${key} (${file})`,
      ),
      "Add the key to en.json and zh-Hans.json, or fix the call site",
    ).toEqual([]);
  });

  it("keeps untranslatedNames limited to catalog entries with Latin-only labels", () => {
    for (const key of untranslatedNames) {
      expect(
        catalogHasKey(catalog, key),
        `${key} is listed in untranslatedNames but not in the catalog`,
      ).toBe(true);
      const zh = flatten(locales["zh-Hans"].messages).find(
        ([k]) => k === key,
      )?.[1];
      const prose = zh === undefined ? "" : literalText(zh);
      expect(
        /[a-zA-Z]{3}/.test(prose) && !/\p{Script=Han}/u.test(prose),
        `${key} is translated, so it can leave untranslatedNames`,
      ).toBe(true);
    }
  });

  it("keeps UI copy of the localized modules in the catalog", () => {
    expect(
      hardcodedCopy,
      "Move this copy to en.json and zh-Hans.json and render it with the translator",
    ).toEqual([]);
  });
});
