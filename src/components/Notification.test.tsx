import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import Notification from "./Notification";

const renderFailure = (error: { code: number; message?: string }) =>
  render(
    <Notification
      toastId={"toast"}
      title={"Verification"}
      description={"The tenant is active now."}
      promise={Promise.reject(error)}
      errorMessages={[{ code: 501, message: "DNS record not found." }]}
    />,
  );

describe("Notification", () => {
  afterEach(cleanup);

  it("shows the message given for the error code", async () => {
    renderFailure({ code: 501 });
    expect(await screen.findByText("DNS record not found.")).toBeTruthy();
  });

  // It used to end as a success when no message matched the code.
  it("shows an error without a message for the code as an error", async () => {
    renderFailure({ code: 500, message: "internal error" });
    expect(await screen.findByText("Code 500: Internal error")).toBeTruthy();
    expect(screen.getByTestId("notification-icon").dataset.variant).toBe(
      "error",
    );
    expect(screen.queryByText("The tenant is active now.")).toBeNull();
  });
});
