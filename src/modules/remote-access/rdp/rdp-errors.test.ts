import { describe, expect, it, vi } from "vitest";
import { locales } from "@/i18n/locales";
import { createTranslations, englishTranslations } from "@/i18n/translate";
import { IronRDPWASMBridge } from "./ironrdp-wasm-bridge";
import { formatRDCleanPathError, getRDPErrorMessage } from "./rdp-errors";

const chinese = createTranslations("zh-Hans", locales["zh-Hans"].messages);
const ironError = (kind: number, backtrace = "") => ({
  __wbg_ptr: 1,
  kind: () => kind,
  backtrace: () => backtrace,
});

describe("RDP error messages", () => {
  it.each([
    [1, "Incorrect username or password.", "用户名或密码不正确。"],
    [
      2,
      "Login failed. Check your username and password.",
      "登录失败。请检查用户名和密码。",
    ],
    [3, "The remote host denied access.", "远程主机拒绝了访问。"],
    [
      4,
      "Could not establish the RDP connection to the host.",
      "无法与主机建立 RDP 连接。",
    ],
    [5, "Could not reach the remote host.", "无法连接到远程主机。"],
    [
      6,
      "RDP negotiation failed. The host may not support the required security protocol.",
      "RDP 协商失败。主机可能不支持所需的安全协议。",
    ],
  ])("localizes structured error kind %i", (kind, en, zh) => {
    expect(getRDPErrorMessage(ironError(kind as number))).toBe(en);
    expect(getRDPErrorMessage(ironError(kind as number), chinese)).toBe(zh);
  });

  it("localizes socket errors while preserving the numeric diagnostic code", () => {
    const error = ironError(0, "[proxy] WSA last error = 10061");
    expect(getRDPErrorMessage(error)).toBe(
      "Connection failed: connection refused (WSA 10061)",
    );
    expect(getRDPErrorMessage(error, chinese)).toBe(
      "连接失败：连接被拒绝（WSA 10061）",
    );
    expect(formatRDCleanPathError("WSA last error = 99999", chinese)).toBe(
      "连接失败：未知错误（WSA 99999）",
    );
    expect(formatRDCleanPathError("HTTP status code = 502", chinese)).toBe(
      "连接失败：HTTP 502",
    );
  });

  it("retains unrecognized remote reasons and handles broken foreign errors", () => {
    expect(
      getRDPErrorMessage(
        ironError(0, '[IO channel] reason: unhandled PDU: "Update PDU"'),
        chinese,
      ),
    ).toBe('RDP 会话错误：unhandled PDU: "Update PDU"');
    expect(
      getRDPErrorMessage(new Error("remote-specific diagnostic"), chinese),
    ).toBe("remote-specific diagnostic");
    expect(
      getRDPErrorMessage(
        {
          __wbg_ptr: 1,
          kind: () => {
            throw new Error("disposed");
          },
        },
        chinese,
      ),
    ).toBe("RDP 连接失败");
    expect(getRDPErrorMessage(null, chinese)).toBe("RDP 连接失败");
  });

  it("uses the current translator without replacing a bridge instance", async () => {
    let t = englishTranslations;
    const bridge = new IronRDPWASMBridge((...args) => t(...args));
    vi.spyOn(bridge, "initialize").mockResolvedValue();
    await expect(
      bridge.connect("peer-a", 3389, "user", "password"),
    ).rejects.toThrow("IronRDP module not loaded");
    t = chinese;
    await expect(
      bridge.connect("peer-a", 3389, "user", "password"),
    ).rejects.toThrow("IronRDP 模块尚未加载");
  });
});
