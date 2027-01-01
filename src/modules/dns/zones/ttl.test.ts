import { describe, expect, it } from "vitest";
import { locales } from "@/i18n/locales";
import { createTranslations } from "@/i18n/translate";
import { getTTLLabel } from "./ttl";

const chinese = createTranslations("zh-Hans", locales["zh-Hans"].messages);

describe("DNS TTL display", () => {
  it.each([
    [1, "1 Sec.", "1 秒"],
    [59, "59 Sec.", "59 秒"],
    [60, "1 Min.", "1 分钟"],
    [90, "1.5 Min.", "1.5 分钟"],
    [3600, "1 Hour", "1 小时"],
    [7200, "2 Hours", "2 小时"],
    [86400, "1 Day", "1 天"],
    [172800, "2 Days", "2 天"],
  ])(
    "formats %i seconds without changing the stored value",
    (seconds, en, zh) => {
      expect(getTTLLabel(seconds)).toBe(en);
      expect(getTTLLabel(seconds, chinese)).toBe(zh);
    },
  );
});
