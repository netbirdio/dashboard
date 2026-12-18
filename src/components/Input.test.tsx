import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { Input } from "@/components/Input";

afterEach(cleanup);

const described = (input: HTMLElement) =>
  (input.getAttribute("aria-describedby") ?? "")
    .split(" ")
    .map((id) => document.getElementById(id)?.textContent)
    .join(" ")
    .trim();

it("ties an inline error to the input without a live region", () => {
  render(<Input aria-label={"Name"} error={"Too short"} />);
  const input = screen.getByRole("textbox", { name: "Name" });
  expect(input.getAttribute("aria-invalid")).toBe("true");
  expect(described(input)).toBe("Too short");
  expect(screen.queryByRole("alert")).toBeNull();
});

it("keeps a caller's description next to the error", () => {
  render(
    <>
      <span id={"hint"}>A hint</span>
      <Input aria-label={"Name"} aria-describedby={"hint"} error={"Bad"} />
    </>,
  );
  expect(described(screen.getByRole("textbox"))).toBe("A hint Bad");
});

it("adds no error attributes without an error", () => {
  render(<Input aria-label={"Name"} />);
  const input = screen.getByRole("textbox");
  expect(input.getAttribute("aria-invalid")).toBeNull();
  expect(input.getAttribute("aria-describedby")).toBeNull();
  expect(screen.queryByRole("alert")).toBeNull();
});

it("leaves a tooltip error as it was, with no invalid or description link", () => {
  render(<Input aria-label={"Name"} error={"Bad"} errorTooltip />);
  const input = screen.getByRole("textbox");
  expect(input.getAttribute("aria-invalid")).toBeNull();
  expect(input.getAttribute("aria-describedby")).toBeNull();
});

it("keeps an aria-invalid the caller passes", () => {
  render(<Input aria-label={"Name"} aria-invalid={true} />);
  expect(screen.getByRole("textbox").getAttribute("aria-invalid")).toBe("true");
});
