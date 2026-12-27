import useCopyToClipboard from "@hooks/useCopyToClipboard";
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@components/Notification", () => ({ notify: vi.fn() }));

const writeText = vi.fn();

beforeEach(() => {
  vi.useFakeTimers();
  writeText.mockReset().mockResolvedValue(undefined);
  vi.stubGlobal("navigator", { clipboard: { writeText } });
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("useCopyToClipboard", () => {
  it("shows feedback for 400 ms after the most recent copy", async () => {
    const { result } = renderHook(() => useCopyToClipboard("example"));

    await act(() => result.current[1]());
    act(() => {
      vi.advanceTimersByTime(300);
    });
    await act(() => result.current[1]());
    act(() => {
      vi.advanceTimersByTime(100);
    });
    expect(result.current[2]).toBe(true);
    act(() => {
      vi.advanceTimersByTime(300);
    });
    expect(result.current[2]).toBe(false);
  });

  it.each(["reset first", "write first"])(
    "restarts feedback when the next write and reset are batched (%s)",
    async (order) => {
      const { result } = renderHook(() => useCopyToClipboard("example"));
      await act(() => result.current[1]());

      const write = Promise.withResolvers<void>();
      writeText.mockReturnValueOnce(write.promise);
      const pending = result.current[1]();
      await act(async () => {
        if (order === "reset first") vi.advanceTimersByTime(400);
        write.resolve();
        await pending;
        if (order === "write first") vi.advanceTimersByTime(400);
      });

      expect(result.current[2]).toBe(true);
      act(() => {
        vi.advanceTimersByTime(400);
      });
      expect(result.current[2]).toBe(false);
    },
  );

  it("cancels the reset when the component unmounts", async () => {
    const { result, unmount } = renderHook(() => useCopyToClipboard("example"));

    await act(() => result.current[1]());
    expect(result.current[2]).toBe(true);
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("does not schedule a reset when the write finishes after unmount", async () => {
    const write = Promise.withResolvers<void>();
    writeText.mockReturnValueOnce(write.promise);
    const { result, unmount } = renderHook(() => useCopyToClipboard("example"));

    const pending = result.current[1]();
    unmount();
    write.resolve();
    await pending;
    expect(vi.getTimerCount()).toBe(0);
  });
});
