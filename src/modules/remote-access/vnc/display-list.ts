// NetBird display-list extension to RFB. Must stay in sync with
// pseudoEncNetbirdDisplayList, clientNetbirdSelectDisplay and
// encodeDisplayListBody in client/vnc/server.
//
// A client opts in by listing the pseudo-encoding in SetEncodings. The server
// then sends, and resends whenever it changes, a FramebufferUpdate rectangle
// (0,0,0,0) with that encoding and this body, all big-endian:
//
//   u32 selected id, u16 count, u16 padding,
//   count x { u32 id, i32 x, i32 y, u16 width, u16 height,
//             u8 flags (bit 0: primary), u8 nameLen, name (UTF-8) }
//
// The client switches displays with an 8-byte client message: u8 type,
// 3 bytes padding, u32 id.

import type RFB from "@novnc/novnc";

export const PSEUDO_ENCODING_NETBIRD_DISPLAY_LIST = -0x4e424400;
export const CLIENT_NETBIRD_SELECT_DISPLAY = 252;

// The server never advertises more than this; a larger count means the
// stream is not what this parser expects.
export const MAX_DISPLAYS = 32;

const HEADER_LEN = 8;
const ENTRY_FIXED_LEN = 18;
const FLAG_PRIMARY = 0x01;

export interface VNCDisplay {
  id: number;
  name: string;
  x: number;
  y: number;
  width: number;
  height: number;
  primary: boolean;
}

export interface VNCDisplayList {
  selected: number;
  displays: VNCDisplay[];
}

export type DisplayListParseResult =
  | { kind: "incomplete" }
  | { kind: "ok"; list: VNCDisplayList; consumed: number };

const nameDecoder = new TextDecoder("utf-8");

/**
 * Parses a display-list body from the start of buf. Returns "incomplete" when
 * buf does not yet hold the whole body, so a caller reading from a stream can
 * wait for more bytes without consuming any. On success, consumed is the
 * body's length in bytes; anything after it in buf is left alone. Throws when
 * the body is malformed (more than MAX_DISPLAYS entries), since the stream
 * position after it can no longer be trusted.
 */
export const parseDisplayList = (buf: Uint8Array): DisplayListParseResult => {
  if (buf.length < HEADER_LEN) return { kind: "incomplete" };
  const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  const selected = view.getUint32(0, false);
  const count = view.getUint16(4, false);
  if (count > MAX_DISPLAYS) {
    throw new Error(
      `display list has ${count} entries, more than ${MAX_DISPLAYS}`,
    );
  }

  const displays: VNCDisplay[] = [];
  let off = HEADER_LEN;
  for (let i = 0; i < count; i++) {
    if (buf.length < off + ENTRY_FIXED_LEN) return { kind: "incomplete" };
    const nameLen = view.getUint8(off + 17);
    const end = off + ENTRY_FIXED_LEN + nameLen;
    if (buf.length < end) return { kind: "incomplete" };
    displays.push({
      id: view.getUint32(off, false),
      x: view.getInt32(off + 4, false),
      y: view.getInt32(off + 8, false),
      width: view.getUint16(off + 12, false),
      height: view.getUint16(off + 14, false),
      primary: (view.getUint8(off + 16) & FLAG_PRIMARY) !== 0,
      name: nameDecoder.decode(buf.subarray(off + ENTRY_FIXED_LEN, end)),
    });
    off = end;
  }
  return { kind: "ok", list: { selected, displays }, consumed: off };
};

/** Builds the client message that asks the server to show display id. */
export const encodeSelectDisplay = (id: number): Uint8Array => {
  const buf = new Uint8Array(8);
  buf[0] = CLIENT_NETBIRD_SELECT_DISPLAY;
  new DataView(buf.buffer).setUint32(4, id >>> 0, false);
  return buf;
};

// Subset of noVNC's Websock receive queue a decoder is handed.
interface ReceiveQueue {
  rQlen(): number;
  rQpeekBytes(len: number, copy?: boolean): Uint8Array;
  rQskipBytes(len: number): void;
}

// noVNC internals the hook below relies on. None of them are public API, so a
// noVNC upgrade can rename them; installDisplayListHook checks they exist and
// leaves the session untouched when they do not.
interface RFBInternals {
  _decoders?: Record<number, unknown>;
  _sendEncodings?: () => void;
}

interface RFBStatics {
  messages?: {
    clientEncodings?: (sock: unknown, encodings: number[]) => void;
  };
}

/**
 * Teaches one noVNC RFB instance the display-list pseudo-encoding: it is
 * appended to the encodings the client offers, and rectangles carrying it are
 * parsed and handed to onList. Must be called before the RFB handshake reaches
 * ServerInit, i.e. right after construction. Returns false, changing nothing,
 * when this noVNC build lacks the internals the hook needs.
 */
export const installDisplayListHook = (
  rfb: RFB,
  RFBClass: unknown,
  onList: (list: VNCDisplayList) => void,
): boolean => {
  const internals = rfb as unknown as RFBInternals;
  const messages = (RFBClass as RFBStatics).messages;
  const sendEncodings = internals._sendEncodings;
  if (
    !internals._decoders ||
    typeof sendEncodings !== "function" ||
    typeof messages?.clientEncodings !== "function"
  ) {
    return false;
  }

  internals._decoders[PSEUDO_ENCODING_NETBIRD_DISPLAY_LIST] = {
    decodeRect: (
      _x: number,
      _y: number,
      _w: number,
      _h: number,
      sock: ReceiveQueue,
    ): boolean => {
      const result = parseDisplayList(sock.rQpeekBytes(sock.rQlen(), false));
      if (result.kind === "incomplete") return false;
      sock.rQskipBytes(result.consumed);
      onList(result.list);
      return true;
    },
  };

  // _sendEncodings builds its list locally and hands it straight to
  // RFB.messages.clientEncodings, so the only way to extend it is to wrap
  // that call for the duration of this instance's send. Both run
  // synchronously, so no other instance can observe the swap.
  internals._sendEncodings = () => {
    const original = messages.clientEncodings!;
    messages.clientEncodings = (sock, encodings) =>
      original.call(messages, sock, [
        ...encodings,
        PSEUDO_ENCODING_NETBIRD_DISPLAY_LIST,
      ]);
    try {
      sendEncodings.call(rfb);
    } finally {
      messages.clientEncodings = original;
    }
  };
  return true;
};
