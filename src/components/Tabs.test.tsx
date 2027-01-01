import { cleanup, render } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { scrollFadeMask, Tabs, TabsList, TabsTrigger } from "./Tabs";

// Safari at fractional zoom (e.g. 115%) rounds the tab bar's content 1px
// past its viewport, so any axis that is allowed to scroll shows a scrollbar.
// The rendered layout is checked by the play functions of the Tabs stories.
afterEach(cleanup);

beforeAll(() => {
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
});

const renderTabs = () =>
  render(
    <Tabs defaultValue={"overview"}>
      <TabsList justify={"start"}>
        <TabsTrigger value={"overview"}>Overview</TabsTrigger>
        <TabsTrigger value={"routes"}>Network Routes</TabsTrigger>
      </TabsList>
    </Tabs>,
  );

const getViewport = (container: HTMLElement) =>
  container.querySelector<HTMLElement>("[data-radix-scroll-area-viewport]")!;

describe("TabsList scroll area", () => {
  it("never scrolls vertically", () => {
    const { container } = renderTabs();
    expect(getViewport(container).style.overflowY).toBe("hidden");
  });
});

describe("scrollFadeMask", () => {
  it("fades only the edges that still have tabs behind them", () => {
    expect(scrollFadeMask({ start: false, end: false })).toBeUndefined();
    expect(scrollFadeMask({ start: false, end: true })?.maskImage).toBe(
      "linear-gradient(to right, #000, #000 calc(100% - 4rem), transparent)",
    );
    expect(scrollFadeMask({ start: true, end: false })?.maskImage).toBe(
      "linear-gradient(to right, transparent, #000 4rem, #000)",
    );
  });
});
