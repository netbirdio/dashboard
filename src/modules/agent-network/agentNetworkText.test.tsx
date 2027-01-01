import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { LocaleProvider, useDashboardLocale } from "@/i18n/LocaleProvider";
import { useAgentNetworkText } from "./agentNetworkText";

afterEach(() => {
  cleanup();
  localStorage.clear();
});

describe("agent network translations", () => {
  it("keeps adapters stable until a locale change updates memoized content", () => {
    const { result, rerender } = renderHook(
      () => ({
        ...useAgentNetworkText(),
        ...useDashboardLocale(),
      }),
      { wrapper: LocaleProvider },
    );
    const initial = result.current.tr;
    rerender();
    expect(result.current.tr).toBe(initial);
    expect(initial("agentNetwork.reason")).toBe("Reason");
    act(() => result.current.setLocale("zh-Hans"));
    expect(result.current.tr).not.toBe(initial);
    expect(result.current.tr("agentNetwork.reason")).toBe("原因");
  });
});
