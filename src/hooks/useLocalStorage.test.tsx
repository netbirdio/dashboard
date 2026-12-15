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

  // Table settings share one entry: two tables saving before a re-render
  // must keep both changes.
  it("builds each update on the one before it, not on the last render", () => {
    const first = renderHook(() =>
      useLocalStorage<Record<string, number>>("shared-store", {}),
    );
    const second = renderHook(() =>
      useLocalStorage<Record<string, number>>("shared-store", {}),
    );
    act(() => {
      first.result.current[1]((store) => ({ ...store, peers: 50 }));
      second.result.current[1]((store) => ({ ...store, groups: 100 }));
    });
    expect(second.result.current[0]).toEqual({ peers: 50, groups: 100 });
    expect(JSON.parse(localStorage.getItem("shared-store")!)).toEqual({
      peers: 50,
      groups: 100,
    });
  });

  it("shares a change with other hooks when storage can't be written", () => {
    const writer = renderHook(() => useLocalStorage("full-shared", 1));
    const reader = renderHook(() => useLocalStorage("full-shared", 1));
    const setItem = vi
      .spyOn(Storage.prototype, "setItem")
      .mockImplementation(() => {
        throw new Error("QuotaExceededError");
      });
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    act(() => writer.result.current[1](2));
    expect(reader.result.current[0]).toBe(2);
    setItem.mockRestore();
    warn.mockRestore();
  });

  it("keeps a change that couldn't be saved when another hook saves", () => {
    const first = renderHook(() =>
      useLocalStorage<Record<string, number>>("partly-saved", {}),
    );
    const second = renderHook(() =>
      useLocalStorage<Record<string, number>>("partly-saved", {}),
    );
    const setItem = vi
      .spyOn(Storage.prototype, "setItem")
      .mockImplementationOnce(() => {
        throw new Error("QuotaExceededError");
      });
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    act(() => first.result.current[1]((store) => ({ ...store, peers: 50 })));
    act(() => second.result.current[1]((store) => ({ ...store, groups: 100 })));
    expect(first.result.current[0]).toEqual({ peers: 50, groups: 100 });
    expect(JSON.parse(localStorage.getItem("partly-saved")!)).toEqual({
      peers: 50,
      groups: 100,
    });
    setItem.mockRestore();
    warn.mockRestore();
  });
});
