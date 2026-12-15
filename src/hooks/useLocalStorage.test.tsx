import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useLocalStorage } from "./useLocalStorage";

afterEach(() => localStorage.clear());

describe("useLocalStorage", () => {
  it("updates hooks reading the same key", () => {
    const writer = renderHook(() => useLocalStorage("shared", 1));
    const reader = renderHook(() => useLocalStorage("shared", 1));
    act(() => writer.result.current[1](2));
    expect(reader.result.current[0]).toBe(2);
  });

  // Every table keeps several hooks, so a write that woke all of them
  // re-rendered every table on the page.
  it("leaves hooks reading other keys alone", () => {
    const writer = renderHook(() => useLocalStorage("written", 1));
    // An object, as tables store: each re-read makes a new one.
    localStorage.setItem("other", JSON.stringify({ hidden: ["os"] }));
    let renders = 0;
    renderHook(() => {
      renders++;
      return useLocalStorage("other", {});
    });
    const before = renders;
    act(() => writer.result.current[1](2));
    expect(renders).toBe(before);
  });

  it("still re-reads on an event that names no key", () => {
    const reader = renderHook(() => useLocalStorage("plain", 1));
    localStorage.setItem("plain", "3");
    act(() => {
      window.dispatchEvent(new Event("local-storage"));
    });
    expect(reader.result.current[0]).toBe(3);
  });

  it("keeps a change in memory when storage can't be written", () => {
    const hook = renderHook(() => useLocalStorage("full", 1));
    const setItem = vi
      .spyOn(Storage.prototype, "setItem")
      .mockImplementation(() => {
        throw new Error("QuotaExceededError");
      });
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    act(() => hook.result.current[1](2));
    expect(hook.result.current[0]).toBe(2);
    setItem.mockRestore();
    warn.mockRestore();
  });
});
