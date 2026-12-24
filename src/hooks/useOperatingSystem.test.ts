import { renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import useOperatingSystem from "@/hooks/useOperatingSystem";
import { OperatingSystem } from "@/interfaces/OperatingSystem";

const IPHONE =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.6 Mobile/15E148 Safari/604.1";
const MACINTOSH =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.6 Safari/605.1.15";
const ANDROID =
  "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36";
const WINDOWS =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36";
const LINUX =
  "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36";

describe("useOperatingSystem", () => {
  afterEach(() => vi.unstubAllGlobals());

  it.each([
    ["iPhone", IPHONE, 5, OperatingSystem.IOS],
    ["iPad requesting desktop sites", MACINTOSH, 5, OperatingSystem.IOS],
    ["Mac", MACINTOSH, 0, OperatingSystem.APPLE],
    ["Android phone", ANDROID, 5, OperatingSystem.ANDROID],
    ["Windows touchscreen", WINDOWS, 10, OperatingSystem.WINDOWS],
    ["Linux touchscreen", LINUX, 10, OperatingSystem.LINUX],
  ])("detects %s", (_, userAgent, maxTouchPoints, expected) => {
    vi.stubGlobal("navigator", { userAgent, maxTouchPoints });

    const { result } = renderHook(() => useOperatingSystem());

    expect(result.current).toBe(expected);
  });
});
