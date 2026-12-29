import { describe, expect, it, vi } from "vitest";
import {
  attachCopyOnSelection,
  copyTerminalSelection,
  type SelectableTerminal,
} from "./copyOnSelection";

function createFakeTerminal(initialSelection = "") {
  let selection = initialSelection;
  const listeners = new Set<() => void>();
  const disposeSpy = vi.fn();

  const terminal: SelectableTerminal = {
    getSelection: () => selection,
    onSelectionChange: (listener) => {
      listeners.add(listener);
      return {
        dispose: () => {
          disposeSpy();
          listeners.delete(listener);
        },
      };
    },
  };

  return {
    terminal,
    disposeSpy,
    setSelection(next: string) {
      selection = next;
      for (const listener of [...listeners]) {
        listener();
      }
    },
  };
}

describe("copyTerminalSelection", () => {
  it("returns false and skips clipboard when selection is empty", () => {
    const writeText = vi.fn();
    expect(copyTerminalSelection({ getSelection: () => "" }, { writeText })).toBe(
      false,
    );
    expect(writeText).not.toHaveBeenCalled();
  });

  it("returns false safely when clipboard writer is missing", () => {
    expect(copyTerminalSelection({ getSelection: () => "abc" }, null)).toBe(
      false,
    );
  });

  it("swallows synchronous throws from clipboard.writeText", () => {
    const writeText = vi.fn(() => {
      throw new Error("denied");
    });
    expect(
      copyTerminalSelection({ getSelection: () => "abc" }, { writeText }),
    ).toBe(false);
    expect(writeText).toHaveBeenCalledWith("abc");
  });

  it("attaches a catch handler to rejected clipboard promises", async () => {
    const writeText = vi.fn(() => Promise.reject(new Error("permission denied")));
    expect(
      copyTerminalSelection({ getSelection: () => "abc" }, { writeText }),
    ).toBe(true);
    await Promise.resolve();
    expect(writeText).toHaveBeenCalledWith("abc");
  });
});

describe("attachCopyOnSelection", () => {
  it("ignores mouseup events that did not originate from mousedown on the terminal", () => {
    const { terminal } = createFakeTerminal("stale-selection");
    const element = document.createElement("div");
    const writeText = vi.fn();

    const detach = attachCopyOnSelection({
      terminal,
      element,
      clipboard: { writeText },
    });

    window.dispatchEvent(new MouseEvent("mouseup"));
    expect(writeText).not.toHaveBeenCalled();

    detach();
  });

  it("defers mid-drag selection changes and writes once on mouseup", () => {
    const { terminal, setSelection, disposeSpy } = createFakeTerminal();
    const element = document.createElement("div");
    const writeText = vi.fn();

    const detach = attachCopyOnSelection({
      terminal,
      element,
      clipboard: { writeText },
    });

    element.dispatchEvent(new MouseEvent("mousedown"));
    setSelection("f");
    setSelection("fo");
    setSelection("foo bar");
    expect(writeText).not.toHaveBeenCalled();

    window.dispatchEvent(new MouseEvent("mouseup"));
    expect(writeText).toHaveBeenCalledTimes(1);
    expect(writeText).toHaveBeenCalledWith("foo bar");

    detach();
    expect(disposeSpy).toHaveBeenCalledTimes(1);

    writeText.mockClear();
    element.dispatchEvent(new MouseEvent("mousedown"));
    setSelection("after detach");
    window.dispatchEvent(new MouseEvent("mouseup"));
    expect(writeText).not.toHaveBeenCalled();
  });
});
