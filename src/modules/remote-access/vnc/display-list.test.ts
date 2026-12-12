import { describe, expect, it } from "vitest";
import {
  encodeSelectDisplay,
  installDisplayListHook,
  MAX_DISPLAYS,
  parseDisplayList,
  PSEUDO_ENCODING_NETBIRD_DISPLAY_LIST,
} from "./display-list";

interface Entry {
  id: number;
  x: number;
  y: number;
  width: number;
  height: number;
  primary?: boolean;
  name: string;
}

// encodeBody mirrors encodeDisplayListBody in client/vnc/server/display.go,
// without the 12-byte rect header noVNC has already consumed.
const encodeBody = (selected: number, entries: Entry[], count?: number) => {
  const parts: number[] = [];
  const u32 = (v: number) =>
    parts.push(
      (v >>> 24) & 0xff,
      (v >>> 16) & 0xff,
      (v >>> 8) & 0xff,
      v & 0xff,
    );
  const u16 = (v: number) => parts.push((v >>> 8) & 0xff, v & 0xff);
  u32(selected);
  u16(count ?? entries.length);
  u16(0);
  for (const e of entries) {
    const name = new TextEncoder().encode(e.name);
    u32(e.id);
    u32(e.x >>> 0);
    u32(e.y >>> 0);
    u16(e.width);
    u16(e.height);
    parts.push(e.primary ? 1 : 0, name.length, ...name);
  }
  return new Uint8Array(parts);
};

const twoMonitors: Entry[] = [
  { id: 0, name: "All displays", x: 0, y: 0, width: 3840, height: 1080 },
  {
    id: 0x01020304,
    name: "DP-1",
    x: -1920,
    y: 5,
    width: 1920,
    height: 1080,
    primary: true,
  },
  { id: 9, name: "HDMI-1 ü", x: 1920, y: 0, width: 2560, height: 1440 },
];

describe("parseDisplayList", () => {
  it("decodes every field of each entry", () => {
    const body = encodeBody(0x01020304, twoMonitors);
    const result = parseDisplayList(body);

    expect(result.kind).toBe("ok");
    if (result.kind !== "ok") return;
    expect(result.consumed).toBe(body.length);
    expect(result.list.selected).toBe(0x01020304);
    expect(result.list.displays).toEqual([
      {
        id: 0,
        name: "All displays",
        x: 0,
        y: 0,
        width: 3840,
        height: 1080,
        primary: false,
      },
      {
        id: 0x01020304,
        name: "DP-1",
        x: -1920,
        y: 5,
        width: 1920,
        height: 1080,
        primary: true,
      },
      {
        id: 9,
        name: "HDMI-1 ü",
        x: 1920,
        y: 0,
        width: 2560,
        height: 1440,
        primary: false,
      },
    ]);
  });

  it("reports incomplete for every truncation of the body", () => {
    // A stream delivers the rect in arbitrary chunks; no prefix may be
    // mistaken for a whole body or read past its end.
    const body = encodeBody(9, twoMonitors);
    for (let n = 0; n < body.length; n++) {
      expect(parseDisplayList(body.subarray(0, n)).kind, `prefix ${n}`).toBe(
        "incomplete",
      );
    }
  });

  it("consumes only its own body and leaves the next message alone", () => {
    const body = encodeBody(0, twoMonitors);
    const withTrailer = new Uint8Array(body.length + 4);
    withTrailer.set(body);
    withTrailer.set([0, 0, 0, 1], body.length);

    const result = parseDisplayList(withTrailer);

    expect(result.kind === "ok" && result.consumed).toBe(body.length);
  });

  it("reads from a view that does not start at offset zero", () => {
    const body = encodeBody(9, twoMonitors);
    const backing = new Uint8Array(body.length + 5);
    backing.set(body, 5);

    const result = parseDisplayList(backing.subarray(5));

    expect(result.kind === "ok" && result.list.selected).toBe(9);
  });

  it("accepts an empty list and the maximum count", () => {
    expect(parseDisplayList(encodeBody(0, [])).kind).toBe("ok");

    const many: Entry[] = Array.from({ length: MAX_DISPLAYS }, (_, i) => ({
      id: i,
      name: `D${i}`,
      x: 0,
      y: 0,
      width: 1,
      height: 1,
    }));
    const result = parseDisplayList(encodeBody(0, many));
    expect(result.kind === "ok" && result.list.displays.length).toBe(
      MAX_DISPLAYS,
    );
  });

  it("rejects a count above the server's cap", () => {
    const body = encodeBody(0, [], MAX_DISPLAYS + 1);
    expect(() => parseDisplayList(body)).toThrow(/more than 32/);
  });

  it("handles a 255-byte name", () => {
    const name = "x".repeat(255);
    const result = parseDisplayList(
      encodeBody(1, [{ id: 1, name, x: 0, y: 0, width: 1, height: 1 }]),
    );
    expect(result.kind === "ok" && result.list.displays[0].name).toBe(name);
  });
});

describe("encodeSelectDisplay", () => {
  it("builds the 8-byte select message", () => {
    expect(Array.from(encodeSelectDisplay(0x01020304))).toEqual([
      252, 0, 0, 0, 1, 2, 3, 4,
    ]);
  });
});

// fakeQueue implements the slice of noVNC's Websock receive queue the decoder
// uses, over a buffer that can be filled in steps.
const fakeQueue = () => {
  let data = new Uint8Array(0);
  let pos = 0;
  return {
    push(bytes: Uint8Array) {
      const next = new Uint8Array(data.length + bytes.length);
      next.set(data);
      next.set(bytes, data.length);
      data = next;
    },
    rQlen: () => data.length - pos,
    rQpeekBytes: (len: number) => data.subarray(pos, pos + len),
    rQskipBytes: (len: number) => {
      pos += len;
    },
    get pos() {
      return pos;
    },
  };
};

describe("installDisplayListHook", () => {
  const setup = () => {
    const sent: number[][] = [];
    const RFBClass = {
      messages: {
        clientEncodings: (_sock: unknown, encs: number[]) => sent.push(encs),
      },
    };
    const rfb = {
      _decoders: {} as Record<number, unknown>,
      _sendEncodings() {
        RFBClass.messages.clientEncodings(null, [7, -223]);
      },
    };
    return { rfb, RFBClass, sent };
  };

  it("appends the pseudo-encoding to the offered encodings", () => {
    const { rfb, RFBClass, sent } = setup();
    const original = RFBClass.messages.clientEncodings;

    expect(installDisplayListHook(rfb as never, RFBClass, () => {})).toBe(true);
    rfb._sendEncodings();

    expect(sent).toEqual([[7, -223, PSEUDO_ENCODING_NETBIRD_DISPLAY_LIST]]);
    // The shared static is restored, so other instances are unaffected.
    expect(RFBClass.messages.clientEncodings).toBe(original);
  });

  it("decodes a rect delivered in pieces and consumes exactly its body", () => {
    const { rfb, RFBClass } = setup();
    const lists: number[] = [];
    installDisplayListHook(rfb as never, RFBClass, (l) =>
      lists.push(l.selected),
    );
    const decoder = rfb._decoders[PSEUDO_ENCODING_NETBIRD_DISPLAY_LIST] as {
      decodeRect: (...args: unknown[]) => boolean;
    };
    const body = encodeBody(9, twoMonitors);
    const q = fakeQueue();

    q.push(body.subarray(0, 20));
    expect(decoder.decodeRect(0, 0, 0, 0, q)).toBe(false);
    expect(q.pos, "nothing consumed while incomplete").toBe(0);

    q.push(body.subarray(20));
    q.push(new Uint8Array([0xff]));
    expect(decoder.decodeRect(0, 0, 0, 0, q)).toBe(true);
    expect(q.pos).toBe(body.length);
    expect(lists).toEqual([9]);
  });

  it("changes nothing when noVNC lacks the internals", () => {
    const rfb = {};
    expect(installDisplayListHook(rfb as never, {}, () => {})).toBe(false);
    expect(rfb).toEqual({});
  });
});

describe("installDisplayListHook against the bundled noVNC", () => {
  // The hook relies on noVNC internals. This fails when an upgrade renames
  // them, instead of the picker silently disappearing.
  it("finds the internals it patches", async () => {
    const { default: RFB } = await import("@novnc/novnc");
    const proto = RFB.prototype as unknown as Record<string, unknown>;
    const statics = RFB as unknown as {
      messages?: { clientEncodings?: unknown };
    };

    expect(typeof proto._sendEncodings).toBe("function");
    expect(typeof proto._handleDataRect).toBe("function");
    expect(typeof statics.messages?.clientEncodings).toBe("function");
  });
});
