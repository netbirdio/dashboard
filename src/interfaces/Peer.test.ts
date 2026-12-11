import { describe, expect, it } from "vitest";
import {
  type Peer,
  type PeerLocalFlags,
  peerPostQuantumLabel,
} from "@/interfaces/Peer";

const peer = (fields: Partial<Peer>) => fields as Peer;
const flags = (fields: Partial<PeerLocalFlags>) => fields as PeerLocalFlags;

describe("peerPostQuantumLabel", () => {
  it("hides the status when management does not report support", () => {
    expect(peerPostQuantumLabel(peer({}))).toBeUndefined();
  });

  it("reports clients too old for ML-KEM as not supported", () => {
    // An old client can still carry local flags; support wins.
    expect(
      peerPostQuantumLabel(
        peer({
          pq_mlkem_capable: false,
          local_flags: flags({ pq_mlkem_enabled: true }),
        }),
      ),
    ).toBe("Not supported");
  });

  it.each([
    [{}, "Disabled"],
    [{ pq_mlkem_enabled: true }, "Enabled (Permissive)"],
    [{ pq_mlkem_enabled: true, pq_mlkem_strict: true }, "Enabled (Strict)"],
    // Strict on its own still means strict: the client treats it as enabled.
    [{ pq_mlkem_strict: true }, "Enabled (Strict)"],
  ])("describes local flags %o", (local, label) => {
    expect(
      peerPostQuantumLabel(
        peer({ pq_mlkem_capable: true, local_flags: flags(local) }),
      ),
    ).toBe(label);
  });

  it("treats missing local flags as disabled", () => {
    expect(peerPostQuantumLabel(peer({ pq_mlkem_capable: true }))).toBe(
      "Disabled",
    );
  });
});
