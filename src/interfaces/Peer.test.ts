import { describe, expect, it } from "vitest";
import { type Peer, peerPostQuantumLabel } from "@/interfaces/Peer";

const peer = (fields: Partial<Peer>) => fields as Peer;

describe("peerPostQuantumLabel", () => {
  it("hides the status when management does not report it", () => {
    expect(peerPostQuantumLabel(peer({}))).toBeUndefined();
  });

  it("reports clients too old for ML-KEM as not supported", () => {
    // A peer without the capability reports mode "off"; say why instead.
    expect(
      peerPostQuantumLabel(
        peer({ pq_mlkem_capable: false, pq_mlkem_mode: "off" }),
      ),
    ).toBe("Not supported");
  });

  it.each([
    ["off", "Disabled"],
    ["permissive", "Enabled (Permissive)"],
    ["strict", "Enabled (Strict)"],
  ] as const)("describes the %s mode", (mode, label) => {
    expect(
      peerPostQuantumLabel(
        peer({ pq_mlkem_capable: true, pq_mlkem_mode: mode }),
      ),
    ).toBe(label);
  });
});
