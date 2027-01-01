import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { useState } from "react";
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { type DraftColumn } from "./DataTableColumnSettingsList";
import { DataTableColumnSettingsPopover } from "./DataTableColumnSettingsPopover";

const defaults: DraftColumn[] = [
  { id: "name", label: "Name", visible: true },
  { id: "address", label: "Address", visible: true },
  { id: "os", label: "OS", visible: true },
];

const ROW = 36;

beforeAll(() => {
  // jsdom has no pointer events, pointer capture or layout.
  class PointerEvent extends MouseEvent {
    pointerId: number;
    pointerType: string;
    constructor(type: string, init: PointerEventInit = {}) {
      super(type, init);
      this.pointerId = init.pointerId ?? 1;
      this.pointerType = init.pointerType ?? "mouse";
    }
  }
  vi.stubGlobal("PointerEvent", PointerEvent);
  Element.prototype.setPointerCapture = vi.fn();
  Element.prototype.releasePointerCapture = vi.fn();
  Element.prototype.hasPointerCapture = () => false;
  vi.spyOn(HTMLElement.prototype, "offsetTop", "get").mockImplementation(
    function (this: HTMLElement) {
      const siblings = this.parentElement?.children;
      return siblings ? [...siblings].indexOf(this) * ROW : 0;
    },
  );
  vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(ROW);
});

afterAll(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

function Settings({ onOpenChange = () => {} }) {
  const [columns, setColumns] = useState(defaults);
  return (
    <>
      <output data-testid={"order"}>
        {columns.map((c) => c.id + (c.visible ? "" : " (hidden)")).join()}
      </output>
      <DataTableColumnSettingsPopover
        // Stays open, as the list does while the popover fades out after Reset.
        open
        onOpenChange={onOpenChange}
        columns={columns}
        defaultColumns={defaults}
        onChange={setColumns}
        onReset={() => setColumns(defaults)}
      />
    </>
  );
}

const pointer = { pointerId: 1, pointerType: "mouse", button: 0 };

function dragOsToTop() {
  const label = screen.getByText("OS");
  fireEvent.pointerDown(label, { ...pointer, clientY: 100 });
  fireEvent.pointerMove(label, { ...pointer, clientY: 100 - 2 * ROW });
}

function dropOsAtTop() {
  dragOsToTop();
  fireEvent.pointerUp(screen.getByText("OS"), {
    ...pointer,
    clientY: 100 - 2 * ROW,
  });
}

describe("DataTableColumnSettingsPopover", () => {
  it("moves a dropped row once it settles", () => {
    vi.useFakeTimers();
    render(<Settings />);
    dropOsAtTop();
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(screen.getByTestId("order").textContent).toBe("os,name,address");
  });

  // A drop lands after a short settle; Reset in that window must win.
  it("keeps Reset when it's clicked while a dropped row settles", () => {
    vi.useFakeTimers();
    render(<Settings />);
    // Something to reset, so Reset is enabled.
    fireEvent.click(screen.getByRole("switch", { name: /show address/i }));
    dropOsAtTop();
    fireEvent.click(screen.getByRole("button", { name: /reset/i }));
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(screen.getByTestId("order").textContent).toBe("name,address,os");
  });

  it("drops the dragged row even if an arrow key is pressed mid-drag", () => {
    vi.useFakeTimers();
    render(<Settings />);
    dragOsToTop();
    fireEvent.keyDown(screen.getByRole("button", { name: "Move OS" }), {
      key: "ArrowUp",
    });
    fireEvent.pointerUp(screen.getByText("OS"), {
      ...pointer,
      clientY: 100 - 2 * ROW,
    });
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(screen.getByTestId("order").textContent).toBe("os,name,address");
  });

  // A second finger on the list must not move or drop the first finger's row.
  it("ignores other pointers during a drag", () => {
    vi.useFakeTimers();
    render(<Settings />);
    const label = screen.getByText("OS");
    const other = { ...pointer, pointerId: 2 };
    fireEvent.pointerDown(label, { ...pointer, clientY: 100 });
    fireEvent.pointerMove(label, { ...other, clientY: 100 - ROW });
    fireEvent.pointerUp(label, { ...other, clientY: 100 - ROW });
    fireEvent.pointerCancel(label, other);
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(screen.getByTestId("order").textContent).toBe("name,address,os");
    fireEvent.pointerMove(label, { ...pointer, clientY: 100 - 2 * ROW });
    fireEvent.pointerUp(label, { ...pointer, clientY: 100 - 2 * ROW });
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(screen.getByTestId("order").textContent).toBe("os,name,address");
  });

  it("can close again after Reset is clicked mid-drag", () => {
    const onOpenChange = vi.fn();
    render(<Settings onOpenChange={onOpenChange} />);
    fireEvent.click(screen.getByRole("switch", { name: /show address/i }));
    dragOsToTop();
    fireEvent.click(screen.getByRole("button", { name: /reset/i }));
    onOpenChange.mockClear();
    fireEvent.keyDown(document.activeElement ?? document.body, {
      key: "Escape",
    });
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });
});
