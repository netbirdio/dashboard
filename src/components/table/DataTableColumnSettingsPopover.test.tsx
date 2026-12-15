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

function Settings() {
  const [columns, setColumns] = useState(defaults);
  return (
    <>
      <output data-testid={"order"}>
        {columns.map((c) => c.id + (c.visible ? "" : " (hidden)")).join()}
      </output>
      <DataTableColumnSettingsPopover
        // Stays open, as the list does while the popover fades out after Reset.
        open
        onOpenChange={() => {}}
        columns={columns}
        defaultColumns={defaults}
        onChange={setColumns}
        onReset={() => setColumns(defaults)}
      />
    </>
  );
}

function dropOsAtTop() {
  const label = screen.getByText("OS");
  const pointer = { pointerId: 1, pointerType: "mouse", button: 0 };
  fireEvent.pointerDown(label, { ...pointer, clientY: 100 });
  fireEvent.pointerMove(label, { ...pointer, clientY: 100 - 2 * ROW });
  fireEvent.pointerUp(label, { ...pointer, clientY: 100 - 2 * ROW });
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
});
