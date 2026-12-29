export interface SelectableTerminal {
  getSelection(): string;
  onSelectionChange(listener: () => void): { dispose(): void };
}

export interface ClipboardWriter {
  writeText(text: string): Promise<void> | void;
}

export interface CopyOnSelectionOptions {
  terminal: SelectableTerminal;
  element: HTMLElement | null;
  clipboard?: ClipboardWriter | null;
  targetWindow?: Pick<Window, "addEventListener" | "removeEventListener">;
}

export function copyTerminalSelection(
  terminal: Pick<SelectableTerminal, "getSelection">,
  clipboard?: ClipboardWriter | null,
): boolean {
  const selection = terminal.getSelection();
  if (!selection) return false;

  const writer =
    clipboard !== undefined
      ? clipboard
      : typeof navigator !== "undefined"
        ? navigator.clipboard
        : undefined;
  if (!writer?.writeText) return false;

  try {
    const result = writer.writeText(selection);
    if (result && typeof result.catch === "function") {
      result.catch(() => {});
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * Automatically copies non-empty terminal selections to the clipboard.
 * Defers copying while the user is mid-drag (mousedown -> mouseup) so each
 * drag produces a single clipboard write inside the mouseup user gesture,
 * while non-drag selections (keyboard or programmatic) copy immediately.
 */
export function attachCopyOnSelection({
  terminal,
  element,
  clipboard,
  targetWindow = typeof window !== "undefined" ? window : undefined,
}: CopyOnSelectionOptions): () => void {
  let isPointerSelecting = false;

  const handleMouseDown = () => {
    isPointerSelecting = true;
  };

  const handleMouseUp = () => {
    if (!isPointerSelecting) return;
    isPointerSelecting = false;
    copyTerminalSelection(terminal, clipboard);
  };

  element?.addEventListener("mousedown", handleMouseDown);
  targetWindow?.addEventListener("mouseup", handleMouseUp);

  const selectionDisposable = terminal.onSelectionChange(() => {
    if (isPointerSelecting) return;
    copyTerminalSelection(terminal, clipboard);
  });

  return () => {
    isPointerSelecting = false;
    selectionDisposable.dispose();
    element?.removeEventListener("mousedown", handleMouseDown);
    targetWindow?.removeEventListener("mouseup", handleMouseUp);
  };
}
