/** bufferToBase64url encodes binary data as base64url without padding. */
export const bufferToBase64url = (buffer: ArrayBuffer): string =>
  btoa(String.fromCharCode(...new Uint8Array(buffer)))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");

/** base64urlToBuffer decodes unpadded base64url into binary data. */
export const base64urlToBuffer = (value: string): ArrayBuffer =>
  Uint8Array.from(atob(value.replace(/-/g, "+").replace(/_/g, "/")), (c) =>
    c.charCodeAt(0),
  ).buffer;
