import { describe, expect, it } from "vitest";
import {
  type Peer,
  type PeerLocalFlags,
  peerPostQuantumLabel,
} from "@/interfaces/Peer";

const peer = (local?: Partial<PeerLocalFlags>) =>
  ({ local_flags: local as PeerLocalFlags | undefined }) as Peer;

describe("peerPostQuantumLabel", () => {
  it("hides the status when management does not return the flags", () => {
    expect(peerPostQuantumLabel(peer())).toBeUndefined();
    // Older management servers return local flags without the ML-KEM ones.
    expect(
      peerPostQuantumLabel(peer({ rosenpass_enabled: true })),
    ).toBeUndefined();
  });

  it.each([
    [{ pq_mlkem_enabled: false, pq_mlkem_strict: false }, "Disabled"],
    [
      { pq_mlkem_enabled: true, pq_mlkem_strict: false },
      "Enabled (Permissive)",
    ],
    [{ pq_mlkem_enabled: true, pq_mlkem_strict: true }, "Enabled (Strict)"],
  ])("describes reported flags %o", (local, label) => {
    expect(peerPostQuantumLabel(peer(local))).toBe(label);
  });
});
