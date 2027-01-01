import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { LocaleProvider, useDashboardLocale } from "@/i18n/LocaleProvider";
import { FeatureCardStatus } from "./FeatureCard";

function Fixture() {
  const { setLocale } = useDashboardLocale();
  return (
    <>
      <button onClick={() => setLocale("zh-Hans")}>Chinese</button>
      <FeatureCardStatus enabled />
      <FeatureCardStatus enabled={false} />
    </>
  );
}

afterEach(() => {
  cleanup();
  localStorage.clear();
});

describe("feature status language", () => {
  it("updates both status labels on mounted cards", () => {
    render(
      <LocaleProvider>
        <Fixture />
      </LocaleProvider>,
    );
    expect(screen.getByText("Enabled")).toBeTruthy();
    expect(screen.getByText("Disabled")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Chinese" }));
    expect(screen.getByText("已启用")).toBeTruthy();
    expect(screen.getByText("已禁用")).toBeTruthy();
  });
});
