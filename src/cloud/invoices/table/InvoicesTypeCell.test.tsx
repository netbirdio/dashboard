import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Invoice } from "@/cloud/msp/interfaces/Invoice";
import { LocaleProvider, useDashboardLocale } from "@/i18n/LocaleProvider";
import InvoicesTypeCell from "./InvoicesTypeCell";

vi.mock("@/cloud/distributor/contexts/DistributorProvider", () => ({
  useDistributor: () => ({ isActive: false }),
}));

function Fixture() {
  const { setLocale } = useDashboardLocale();
  return (
    <>
      <button onClick={() => setLocale("zh-Hans")}>Chinese</button>
      <InvoicesTypeCell invoice={{ type: "account" } as Invoice} />
    </>
  );
}

afterEach(() => {
  cleanup();
  localStorage.clear();
});

describe("invoice types", () => {
  it("keeps an account invoice classified as an account when language changes", () => {
    render(
      <LocaleProvider>
        <Fixture />
      </LocaleProvider>,
    );
    expect(screen.getByText("Account")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Chinese" }));
    expect(screen.getByText("账号")).toBeTruthy();
    expect(screen.queryByText("租户")).toBeNull();
  });
});
