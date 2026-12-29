import { act, render, waitFor } from "@testing-library/react";
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Terminal } from "./Terminal";

let selectionText = "";
let selectionListeners: Array<() => void> = [];
const disposeSelectionMock = vi.fn();
const disposeTerminalMock = vi.fn();

vi.mock("@/contexts/ThemeProvider", () => ({
  useTheme: () => ({ resolvedTheme: "dark" }),
}));

vi.mock("@xterm/xterm", () => ({
  Terminal: class MockXTerminal {
    _core = { _isDisposed: false };
    options: Record<string, unknown> = {};
    cols = 80;
    rows = 24;

    loadAddon() {}

    open(container: HTMLElement) {
      const el = document.createElement("div");
      el.className = "xterm";
      container.appendChild(el);
    }

    focus() {}
    write() {}
    writeln() {}
    onData() {
      return { dispose: vi.fn() };
    }
    onResize() {
      return { dispose: vi.fn() };
    }

    getSelection() {
      return selectionText;
    }

    onSelectionChange(listener: () => void) {
      selectionListeners.push(listener);
      return {
        dispose: () => {
          disposeSelectionMock();
          selectionListeners = selectionListeners.filter((l) => l !== listener);
        },
      };
    }

    dispose() {
      this._core._isDisposed = true;
      disposeTerminalMock();
    }
  },
}));

vi.mock("@xterm/addon-fit", () => ({
  FitAddon: class MockFitAddon {
    fit() {}
  },
}));

function emitSelectionChange(nextSelection: string) {
  selectionText = nextSelection;
  for (const listener of [...selectionListeners]) {
    listener();
  }
}

describe("SSH Terminal copy on selection (#810)", () => {
  const writeTextMock = vi.fn();

  beforeEach(() => {
    selectionText = "";
    selectionListeners = [];
    disposeSelectionMock.mockClear();
    disposeTerminalMock.mockClear();
    writeTextMock.mockReset().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: writeTextMock },
      configurable: true,
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("copies once on mouseup after a mouse drag selection without mid-drag spam", async () => {
    const session = { write: vi.fn(), resize: vi.fn() };
    const { container } = render(<Terminal session={session} />);

    const xtermEl = await waitFor(() => {
      const el = container.querySelector(".xterm");
      expect(el).not.toBeNull();
      return el as HTMLElement;
    });

    act(() => {
      xtermEl.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
      emitSelectionChange("hel");
      emitSelectionChange("hello");
      emitSelectionChange("hello world");
    });

    expect(writeTextMock).not.toHaveBeenCalled();

    act(() => {
      window.dispatchEvent(new MouseEvent("mouseup", { bubbles: true }));
    });

    expect(writeTextMock).toHaveBeenCalledTimes(1);
    expect(writeTextMock).toHaveBeenCalledWith("hello world");
  });

  it("copies non-drag selections immediately via onSelectionChange", async () => {
    const session = { write: vi.fn(), resize: vi.fn() };
    const { container } = render(<Terminal session={session} />);

    await waitFor(() => {
      expect(container.querySelector(".xterm")).not.toBeNull();
    });

    act(() => {
      emitSelectionChange("netbird-peer-01");
    });

    expect(writeTextMock).toHaveBeenCalledTimes(1);
    expect(writeTextMock).toHaveBeenCalledWith("netbird-peer-01");
  });

  it("does not overwrite clipboard when selection is empty", async () => {
    const session = { write: vi.fn(), resize: vi.fn() };
    const { container } = render(<Terminal session={session} />);

    const xtermEl = await waitFor(() => {
      const el = container.querySelector(".xterm");
      expect(el).not.toBeNull();
      return el as HTMLElement;
    });

    act(() => {
      xtermEl.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
      emitSelectionChange("");
      window.dispatchEvent(new MouseEvent("mouseup", { bubbles: true }));
    });

    expect(writeTextMock).not.toHaveBeenCalled();
  });

  it("does not copy when copyOnSelection is false", async () => {
    const session = { write: vi.fn(), resize: vi.fn() };
    const { container } = render(
      <Terminal session={session} copyOnSelection={false} />,
    );

    const xtermEl = await waitFor(() => {
      const el = container.querySelector(".xterm");
      expect(el).not.toBeNull();
      return el as HTMLElement;
    });

    act(() => {
      xtermEl.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
      emitSelectionChange("secret-text");
      window.dispatchEvent(new MouseEvent("mouseup", { bubbles: true }));
    });

    expect(writeTextMock).not.toHaveBeenCalled();
  });

  it("ignores rejected clipboard writes and cleans up listeners on unmount", async () => {
    writeTextMock.mockRejectedValue(new Error("Clipboard permission denied"));
    const session = { write: vi.fn(), resize: vi.fn() };
    const { container, unmount } = render(<Terminal session={session} />);

    await waitFor(() => {
      expect(container.querySelector(".xterm")).not.toBeNull();
    });

    act(() => {
      emitSelectionChange("selected-output");
    });
    expect(writeTextMock).toHaveBeenCalledWith("selected-output");

    unmount();
    expect(disposeSelectionMock).toHaveBeenCalledTimes(1);
    expect(disposeTerminalMock).toHaveBeenCalledTimes(1);

    writeTextMock.mockClear();
    act(() => {
      emitSelectionChange("after-unmount");
    });
    expect(writeTextMock).not.toHaveBeenCalled();
  });
});
