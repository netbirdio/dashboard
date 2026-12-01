import { cleanup, render } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { Tabs, TabsList, TabsTrigger } from "./Tabs";

// Safari at fractional zoom (e.g. 115%) rounds the tab bar's content 1px
// past its viewport, so any axis that is allowed to scroll shows a scrollbar.
// Chrome doesn't reproduce it, so these guard the structure that prevents it.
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

  it("replaces Radix's table wrapper with a block one", () => {
    const { container } = renderTabs();
    expect(getViewport(container).className).toContain("[&>div]:!block");
  });
});
