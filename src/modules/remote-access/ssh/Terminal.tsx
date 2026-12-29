"use client";

import "@xterm/xterm/css/xterm.css";
import { cn } from "@utils/helpers";
import { useCallback, useEffect, useMemo, useRef } from "react";
import { useTheme } from "@/contexts/ThemeProvider";
import { attachCopyOnSelection } from "./copyOnSelection";

const DARK_TERMINAL_THEME = {
  background: "#181a1d",
  foreground: "#e4e7e9",
  cursor: "#e4e7e9",
  selectionBackground: "#3a3f44",
};

const LIGHT_TERMINAL_THEME = {
  background: "#ffffff",
  foreground: "#1a1a1a",
  cursor: "#1a1a1a",
  selectionBackground: "#d4d4d4",
};

const TERMINAL_OPTIONS = {
  fontFamily: 'Monaco, Menlo, "Ubuntu Mono", monospace',
  fontSize: 13,
  cursorBlink: true,
  convertEol: true,
  scrollback: 1000,
  allowTransparency: true,
};

interface TerminalWithCore {
  _core?: { _isDisposed: boolean };
  options: { theme?: Record<string, string> };
  dispose(): void;
  write(data: string | Uint8Array): void;
  writeln(data: string): void;
  onData(callback: (data: string) => void): void;
  onResize(callback: (event: { cols: number; rows: number }) => void): void;
  getSelection(): string;
  onSelectionChange(callback: () => void): { dispose(): void };
  focus(): void;
  cols: number;
  rows: number;
}

interface SSHTerminalWrapperProps {
  session: any;
  onResize?: (cols: number, rows: number) => void;
  onClose?: () => void;
  copyOnSelection?: boolean;
  className?: string;
}

export const Terminal = ({
  session,
  onResize,
  onClose,
  copyOnSelection = true,
  className = "",
}: SSHTerminalWrapperProps) => {
  const { resolvedTheme } = useTheme();
  const terminalRef = useRef<HTMLDivElement>(null);
  const terminalInstanceRef = useRef<{
    terminal: TerminalWithCore;
    fitAddon: any;
  } | null>(null);
  const handlersSetRef = useRef(false);
  // Guards the async setup so a re-run (e.g. from a prop change) can't start
  // a second terminal while the first is still awaiting its imports.
  const initializingRef = useRef(false);
  const copyOnSelectionRef = useRef(copyOnSelection);
  const detachCopyOnSelectionRef = useRef<(() => void) | null>(null);

  const terminalTheme = useMemo(
    () =>
      resolvedTheme === "light" ? LIGHT_TERMINAL_THEME : DARK_TERMINAL_THEME,
    [resolvedTheme],
  );
  // Read by initializeTerminal so a theme change doesn't recreate the
  // callback chain (and with it the terminal); the effect below keeps a
  // running terminal in sync instead.
  const terminalThemeRef = useRef(terminalTheme);

  const fitTerminal = useCallback(() => {
    if (terminalInstanceRef.current?.fitAddon) {
      terminalInstanceRef.current.fitAddon.fit();
    }
  }, []);

  const initializeTerminal = useCallback(async () => {
    if (terminalInstanceRef.current || !terminalRef.current) return;

    const { Terminal: XTerminal } = await import("@xterm/xterm");
    const { FitAddon } = await import("@xterm/addon-fit");

    const terminal = new XTerminal({
      ...TERMINAL_OPTIONS,
      theme: terminalThemeRef.current,
    });

    const fitAddon = new FitAddon();
    terminal.loadAddon(fitAddon);

    if (!terminalRef.current) return;
    terminalRef.current.innerHTML = "";
    terminal.open(terminalRef.current);

    // Set terminal focus behavior
    const terminalElement = terminalRef.current.querySelector(
      ".xterm",
    ) as HTMLElement;
    if (terminalElement) {
      terminalElement.setAttribute("tabindex", "0");
      terminalElement.addEventListener("click", () => terminal.focus());
      terminalElement.addEventListener("keydown", (e) => e.stopPropagation());
    }

    terminalInstanceRef.current = {
      terminal: terminal as TerminalWithCore,
      fitAddon,
    };

    if (copyOnSelectionRef.current) {
      detachCopyOnSelectionRef.current?.();
      detachCopyOnSelectionRef.current = attachCopyOnSelection({
        terminal: terminal as TerminalWithCore,
        element: terminalElement,
      });
    }

    // Initial fit with delay to ensure proper sizing
    setTimeout(fitTerminal, 100);

    return terminal as TerminalWithCore;
  }, [fitTerminal]);

  const setupSSHHandlers = useCallback(async () => {
    if (!session || handlersSetRef.current || initializingRef.current) return;

    initializingRef.current = true;
    let terminal: TerminalWithCore | undefined;
    try {
      terminal = await initializeTerminal();
    } finally {
      initializingRef.current = false;
    }
    if (!terminal) return;

    handlersSetRef.current = true;

    // Setup terminal event handlers
    terminal.onData((data: string) => session?.write?.(data));
    terminal.onResize(({ cols, rows }: { cols: number; rows: number }) => {
      session?.resize?.(cols, rows);
      onResize?.(cols, rows);
    });

    // Setup SSH event handlers
    session.ondata = (data: Uint8Array) => {
      if (!terminal._core?._isDisposed) {
        terminal.write(new Uint8Array(data));
      }
    };

    const originalOnClose = session.onclose;
    session.onclose = () => {
      if (!terminal._core?._isDisposed) {
        terminal.writeln("\r\n*** Connection closed ***");
      }
      handlersSetRef.current = false;
      originalOnClose?.();
      onClose?.();
    };

    // Final setup with proper sizing
    setTimeout(() => {
      if (
        terminalInstanceRef.current?.fitAddon &&
        !terminal._core?._isDisposed
      ) {
        fitTerminal();
        session?.resize?.(terminal.cols, terminal.rows);
        terminal.focus();
      }
    }, 200);
  }, [session, initializeTerminal, onResize, onClose, fitTerminal]);

  // Handle window resize
  useEffect(() => {
    const handleResize = () => fitTerminal();
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, [fitTerminal]);

  // Setup SSH handlers when session changes
  useEffect(() => {
    setupSSHHandlers().then();
  }, [setupSSHHandlers]);

  // Apply theme changes to an already-running terminal, and remember the
  // latest theme for one that is still initializing.
  useEffect(() => {
    terminalThemeRef.current = terminalTheme;
    const terminal = terminalInstanceRef.current?.terminal;
    if (terminal && !terminal._core?._isDisposed) {
      terminal.options.theme = terminalTheme;
    }
  }, [terminalTheme]);

  useEffect(() => {
    copyOnSelectionRef.current = copyOnSelection;
    detachCopyOnSelectionRef.current?.();
    detachCopyOnSelectionRef.current = null;

    const terminal = terminalInstanceRef.current?.terminal;
    if (copyOnSelection && terminal && !terminal._core?._isDisposed) {
      const terminalElement =
        (terminalRef.current?.querySelector(".xterm") as HTMLElement | null) ??
        null;
      detachCopyOnSelectionRef.current = attachCopyOnSelection({
        terminal,
        element: terminalElement,
      });
    }
  }, [copyOnSelection]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      detachCopyOnSelectionRef.current?.();
      detachCopyOnSelectionRef.current = null;
      if (terminalInstanceRef.current?.terminal) {
        const terminal = terminalInstanceRef.current.terminal;
        if (!terminal._core?._isDisposed) {
          terminal.dispose();
        }
        terminalInstanceRef.current = null;
      }
      handlersSetRef.current = false;
    };
  }, []);

  return (
    <div
      ref={terminalRef}
      className={cn("w-full h-full flex flex-col m-0 p-0", className)}
    />
  );
};
