import { Modal } from "@components/modal/Modal";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Peer } from "@/interfaces/Peer";
import { EditPeerNameModal } from "./EditPeerNameModal";

const basePeer: Peer = {
  id: "peer-1",
  name: "prod-api",
  ip: "100.64.0.10",
  connected: true,
  last_seen: new Date("2026-01-01T00:00:00Z"),
  os: "Linux",
  version: "0.35.0",
  ssh_enabled: false,
  hostname: "prod-api",
  dns_label: "prod-api.netbird.cloud",
  last_login: new Date("2026-01-01T00:00:00Z"),
  login_expired: false,
  login_expiration_enabled: false,
  inactivity_expiration_enabled: false,
  approval_required: false,
  city_name: "",
  country_code: "",
  connection_ip: "203.0.113.10",
  serial_number: "",
  ephemeral: false,
};

function renderModal(onSuccess = vi.fn(), initialName = basePeer.name) {
  render(
    <Modal open={true}>
      <EditPeerNameModal
        peer={basePeer}
        initialName={initialName}
        onSuccess={onSuccess}
      />
    </Modal>,
  );

  const input = screen.getByPlaceholderText(
    "e.g., AWS Servers",
  ) as HTMLInputElement;
  const form = input.closest("form") as HTMLFormElement;
  const saveButton = screen.getByRole("button", { name: "Save" });
  const cancelButton = screen.getByRole("button", { name: "Cancel" });

  return { onSuccess, input, form, saveButton, cancelButton };
}

afterEach(cleanup);

describe("EditPeerNameModal", () => {
  it("prevents native form submission and calls onSuccess once when clicking Save", () => {
    const { onSuccess, input, saveButton } = renderModal();

    const submitEvents: SubmitEvent[] = [];
    const onDocumentSubmit = (e: SubmitEvent) => {
      submitEvents.push(e);
      // Prevent jsdom's unimplemented navigation error if the component didn't preventDefault.
      if (!e.defaultPrevented) {
        Object.defineProperty(e, "_wasNotPrevented", { value: true });
        e.preventDefault();
      }
    };
    document.addEventListener("submit", onDocumentSubmit);

    try {
      fireEvent.change(input, { target: { value: "staging-api" } });
      fireEvent.click(saveButton);

      expect(onSuccess).toHaveBeenCalledTimes(1);
      expect(onSuccess).toHaveBeenCalledWith("staging-api");
      expect(submitEvents).toHaveLength(1);
      expect(
        (submitEvents[0] as SubmitEvent & { _wasNotPrevented?: boolean })
          ._wasNotPrevented,
      ).toBeUndefined();
    } finally {
      document.removeEventListener("submit", onDocumentSubmit);
    }
  });

  it("prevents native form submission and calls onSuccess once on form submit (Enter)", () => {
    const { onSuccess, input, form } = renderModal();

    fireEvent.change(input, { target: { value: "staging-api" } });
    const notCanceled = fireEvent.submit(form);

    expect(notCanceled).toBe(false);
    expect(onSuccess).toHaveBeenCalledTimes(1);
    expect(onSuccess).toHaveBeenCalledWith("staging-api");
  });

  it.each([
    ["unchanged", "prod-api"],
    ["empty", ""],
    ["whitespace-only", "   "],
  ])(
    "prevents native form submission and skips onSuccess when name is %s",
    (_label, value) => {
      const { onSuccess, input, form, saveButton } = renderModal();

      if (value !== basePeer.name) {
        fireEvent.change(input, { target: { value } });
      }
      expect((saveButton as HTMLButtonElement).disabled).toBe(true);

      const notCanceled = fireEvent.submit(form);

      expect(notCanceled).toBe(false);
      expect(onSuccess).not.toHaveBeenCalled();
    },
  );

  it("compares unchanged state against initialName rather than stale peer.name", () => {
    const { onSuccess, input, form, saveButton } = renderModal(
      vi.fn(),
      "renamed-api",
    );

    expect((saveButton as HTMLButtonElement).disabled).toBe(true);
    fireEvent.submit(form);
    expect(onSuccess).not.toHaveBeenCalled();

    fireEvent.change(input, { target: { value: basePeer.name } });
    expect((saveButton as HTMLButtonElement).disabled).toBe(false);
    fireEvent.submit(form);
    expect(onSuccess).toHaveBeenCalledWith(basePeer.name);
  });

  it("disables Save while an async onSuccess is pending and re-enables after failure", async () => {
    let rejectSave!: (reason?: unknown) => void;
    const onSuccess = vi.fn(
      () =>
        new Promise<void>((_resolve, reject) => {
          rejectSave = reject;
        }),
    );
    const { input, form, saveButton } = renderModal(onSuccess);

    fireEvent.change(input, { target: { value: "staging-api" } });
    fireEvent.submit(form);

    expect(onSuccess).toHaveBeenCalledTimes(1);
    expect((saveButton as HTMLButtonElement).disabled).toBe(true);

    // Duplicate submit while saving is ignored.
    fireEvent.submit(form);
    expect(onSuccess).toHaveBeenCalledTimes(1);

    await act(async () => {
      rejectSave(new Error("conflict"));
      await Promise.resolve();
    });

    expect((saveButton as HTMLButtonElement).disabled).toBe(false);
  });

  it("does not submit or call onSuccess when clicking Cancel", () => {
    const { onSuccess, input, cancelButton } = renderModal();

    fireEvent.change(input, { target: { value: "staging-api" } });
    fireEvent.click(cancelButton);

    expect(onSuccess).not.toHaveBeenCalled();
  });
});
