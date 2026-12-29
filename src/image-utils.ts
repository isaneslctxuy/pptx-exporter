export interface ImageInfo {
  width: number;
  height: number;
  mime: "image/png" | "image/jpeg";
}

export interface FittedBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

const BASE64_CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

/**
 * Pure JS Uint8Array -> base64 encoder (works in browser, mobile WebView, and Node without Buffer).
 */
export function uint8ArrayToBase64(bytes: Uint8Array): string {
  const len = bytes.length;
  let out = "";
  let i = 0;
  for (; i + 2 < len; i += 3) {
    const n = (bytes[i] << 16) | (bytes[i + 1] << 8) | bytes[i + 2];
    out +=
      BASE64_CHARS[(n >> 18) & 63] +
      BASE64_CHARS[(n >> 12) & 63] +
      BASE64_CHARS[(n >> 6) & 63] +
      BASE64_CHARS[n & 63];
  }
  const rem = len - i;
  if (rem === 1) {
    const n = bytes[i];
    out += BASE64_CHARS[(n >> 2) & 63] + BASE64_CHARS[(n << 4) & 63] + "==";
  } else if (rem === 2) {
    const n = (bytes[i] << 8) | bytes[i + 1];
    out +=
      BASE64_CHARS[(n >> 10) & 63] +
      BASE64_CHARS[(n >> 4) & 63] +
      BASE64_CHARS[(n << 2) & 63] +
      "=";
  }
  return out;
}

function readUint16BE(bytes: Uint8Array, offset: number): number {
  return (bytes[offset] << 8) | bytes[offset + 1];
}

function readUint32BE(bytes: Uint8Array, offset: number): number {
  return (
    ((bytes[offset] << 24) >>> 0) +
    ((bytes[offset + 1] << 16) | (bytes[offset + 2] << 8) | bytes[offset + 3])
  );
}

/**
 * Pure JS PNG & JPEG header parser returning pixel dimensions and MIME type.
 */
export function getImageDimensions(bytes: Uint8Array): ImageInfo | null {
  if (!bytes || bytes.length < 16) return null;

  // PNG signature: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes.length >= 24 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    const width = readUint32BE(bytes, 16);
    const height = readUint32BE(bytes, 20);
    if (width > 0 && height > 0) {
      return { width, height, mime: "image/png" };
    }
    return null;
  }

  // JPEG signature: FF D8
  if (bytes[0] === 0xff && bytes[1] === 0xd8) {
    let offset = 2;
    while (offset + 4 < bytes.length) {
      if (bytes[offset] !== 0xff) {
        offset++;
        continue;
      }
      // Skip fill 0xFF bytes
      while (offset < bytes.length && bytes[offset] === 0xff) {
        offset++;
      }
      if (offset >= bytes.length) break;
      const marker = bytes[offset];
      offset++;

      // Standalone markers without payload length
      if (
        marker === 0xd8 ||
        marker === 0xd9 ||
        marker === 0x01 ||
        (marker >= 0xd0 && marker <= 0xd7)
      ) {
        continue;
      }

      if (offset + 2 > bytes.length) break;
      const segmentLen = readUint16BE(bytes, offset);
      if (segmentLen < 2 || offset + segmentLen > bytes.length) break;

      // SOF0..SOF3, SOF5..SOF7, SOF9..SOF11, SOF13..SOF15
      const isSof =
        (marker >= 0xc0 && marker <= 0xc3) ||
        (marker >= 0xc5 && marker <= 0xc7) ||
        (marker >= 0xc9 && marker <= 0xcb) ||
        (marker >= 0xcd && marker <= 0xcf);

      if (isSof && offset + 7 < bytes.length) {
        const height = readUint16BE(bytes, offset + 3);
        const width = readUint16BE(bytes, offset + 5);
        if (width > 0 && height > 0) {
          return { width, height, mime: "image/jpeg" };
        }
        return null;
      }

      offset += segmentLen;
    }
  }

  return null;
}

/**
 * Fits an image (imgW x imgH) inside (boxX, boxY, boxW, boxH) preserving aspect ratio, centered.
 */
export function fitContain(
  imgW: number,
  imgH: number,
  boxX: number,
  boxY: number,
  boxW: number,
  boxH: number
): FittedBox {
  if (imgW <= 0 || imgH <= 0 || boxW <= 0 || boxH <= 0) {
    return { x: boxX, y: boxY, w: boxW, h: boxH };
  }
  const imgRatio = imgW / imgH;
  const boxRatio = boxW / boxH;
  let w = boxW;
  let h = boxH;
  if (imgRatio > boxRatio) {
    h = boxW / imgRatio;
  } else {
    w = boxH * imgRatio;
  }
  return {
    x: boxX + (boxW - w) / 2,
    y: boxY + (boxH - h) / 2,
    w,
    h,
  };
}
