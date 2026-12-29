import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LockedFeatureOverlay } from "@/modules/billing/locked-feature/LockedFeatureOverlay";

const useIsFeatureLocked = vi.fn();

vi.mock("@/cloud/cloud-hooks/useIsFeatureLocked", () => ({
  useIsFeatureLocked: () => useIsFeatureLocked(),
}));

const onKeyDown = vi.fn();
const onKeyUp = vi.fn();

const pressEnter = () => {
  render(
    <LockedFeatureOverlay feature={"EVENT_STREAMING"}>
      <div tabIndex={-1} onKeyDown={onKeyDown} onKeyUp={onKeyUp}>
        Child
      </div>
    </LockedFeatureOverlay>,
  );
  const child = screen.getByText("Child");
  fireEvent.keyDown(child, { key: "Enter" });
  fireEvent.keyUp(child, { key: "Enter" });
};

beforeEach(() => {
  onKeyDown.mockReset();
  onKeyUp.mockReset();
});

afterEach(cleanup);

describe("LockedFeatureOverlay", () => {
  it("keeps keyboard events from locked content", () => {
    useIsFeatureLocked.mockReturnValue(true);

    pressEnter();

    expect(onKeyDown).not.toHaveBeenCalled();
    expect(onKeyUp).not.toHaveBeenCalled();
  });

  it("passes keyboard events to unlocked content", () => {
    useIsFeatureLocked.mockReturnValue(false);

    pressEnter();

    expect(onKeyDown).toHaveBeenCalledTimes(1);
    expect(onKeyUp).toHaveBeenCalledTimes(1);
  });
});
