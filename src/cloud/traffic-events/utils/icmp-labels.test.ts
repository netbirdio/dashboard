import { describe, expect, it } from "vitest";
import { ICMPTypes } from "@/cloud/traffic-events/interfaces/TrafficEventICMP";
import { ICMPv6Types } from "@/cloud/traffic-events/interfaces/TrafficEventICMPv6";
import { locales } from "@/i18n/locales";
import { createTranslations } from "@/i18n/translate";
import { localizeICMPLabel } from "./icmp-labels";

const t = createTranslations("zh-Hans", locales["zh-Hans"].messages);

describe("ICMP labels", () => {
  it("translates all shipped type and code descriptions except protocol names", () => {
    for (const entry of [
      ...Object.values(ICMPTypes),
      ...Object.values(ICMPv6Types),
    ]) {
      for (const label of [entry.name, ...Object.values(entry.codes)]) {
        if (label === "Photuris" || label === "SKIP") continue;
        expect(localizeICMPLabel(label, t), label).toMatch(/\p{Script=Han}/u);
      }
    }
  });
  it("keeps unknown numeric values visible and preserves English defaults", () => {
    expect(localizeICMPLabel("Type 250", t)).toBe("类型 250");
    expect(localizeICMPLabel("Code 5", t)).toBe("代码 5");
    expect(localizeICMPLabel("Echo Reply")).toBe("Echo Reply");
  });
});
