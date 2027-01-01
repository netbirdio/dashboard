import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { LocaleProvider, useDashboardLocale } from "@/i18n/LocaleProvider";
import { RDPCertificateModal } from "./RDPCertificateModal";
import { FINGERPRINT_CALCULATION_FAILED } from "./useRDPCertificateHandler";

function Fixture() {
  const { setLocale } = useDashboardLocale();
  return (
    <>
      <button onClick={() => setLocale("zh-Hans")}>Chinese</button>
      <RDPCertificateModal
        open
        certificateInfo={{
          hostname: "peer-a",
          isChange: false,
          certificate: {
            hostname: "peer-a",
            fingerprint: FINGERPRINT_CALCULATION_FAILED,
            parseFailed: true,
          },
        }}
        onAccept={() => {}}
        onReject={() => {}}
      />
    </>
  );
}

afterEach(() => {
  cleanup();
  localStorage.clear();
});

describe("RDP certificate localization", () => {
  it("updates parsing and fingerprint feedback while keeping the host identity", () => {
    render(
      <LocaleProvider>
        <Fixture />
      </LocaleProvider>,
    );
    expect(
      screen.getAllByText("Unable to parse").length,
    ).toBeGreaterThanOrEqual(2);
    fireEvent.click(screen.getByText("Chinese"));
    expect(screen.getAllByText("无法解析").length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText("无法计算指纹")).toBeTruthy();
    expect(screen.getAllByText("peer-a").length).toBeGreaterThanOrEqual(1);
    expect(screen.queryByText(FINGERPRINT_CALCULATION_FAILED)).toBeNull();
  });
});
