import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { NetworkResource } from "@/interfaces/Network";
import { DeviceCard } from "./DeviceCard";

afterEach(cleanup);

describe("device card metadata", () => {
  it("can receive metadata after an empty render and honors a hidden description", () => {
    const resource = {
      name: "office",
      address: "10.0.0.0/24",
    } as NetworkResource;
    const view = render(<DeviceCard />);
    expect(view.container.textContent).toBe("");
    view.rerender(<DeviceCard resource={resource} />);
    expect(view.container.textContent).toContain("office");
    expect(view.container.textContent).toContain("10.0.0.0/24");
    view.rerender(<DeviceCard resource={resource} description="" />);
    expect(view.container.textContent).not.toContain("10.0.0.0/24");
  });
});
