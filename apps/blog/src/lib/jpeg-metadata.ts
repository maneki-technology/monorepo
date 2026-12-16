/**
 * Lossless JPEG metadata removal: rewrites the marker segments without touching
 * the compressed image data.
 */

const SOI = 0xd8;
const EOI = 0xd9;
const SOS = 0xda;
const APP0 = 0xe0;
const APP1 = 0xe1;
const APP2 = 0xe2;
const APP14 = 0xee;
const APP15 = 0xef;
const COM = 0xfe;

function startsWith(bytes: Uint8Array, at: number, ascii: string): boolean {
  if (at + ascii.length > bytes.length) return false;
  for (let i = 0; i < ascii.length; i++) {
    if (bytes[at + i] !== ascii.charCodeAt(i)) return false;
  }
  return true;
}

/** Segments a decoder needs: JFIF, the ICC colour profile, Adobe colour transform. */
function keepAppSegment(marker: number, bytes: Uint8Array, payload: number): boolean {
  if (marker === APP0) return true;
  if (marker === APP2) return startsWith(bytes, payload, "ICC_PROFILE\0");
  if (marker === APP14) return startsWith(bytes, payload, "Adobe");
  return false;
}

/** End of the entropy-coded data that starts at `from`: the next marker that isn't stuffing or a restart. */
function scanEnd(bytes: Uint8Array, from: number): number {
  let i = from;
  while (i < bytes.length - 1) {
    if (bytes[i] !== 0xff) {
      i++;
      continue;
    }
    const next = bytes[i + 1];
    if (next === 0x00 || (next >= 0xd0 && next <= 0xd7)) {
      i += 2;
    } else if (next === 0xff) {
      i++;
    } else {
      return i;
    }
  }
  return bytes.length;
}

/**
 * Copy of a JPEG without EXIF, XMP, IPTC, comments, maker segments and anything
 * after the image's end marker (e.g. an embedded second image). Null if `bytes`
 * isn't a JPEG this can walk safely.
 */
export function stripJpegMetadata(bytes: Uint8Array): Uint8Array<ArrayBuffer> | null {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== SOI) return null;

  const parts: Uint8Array[] = [bytes.subarray(0, 2)];
  let pos = 2;
  while (pos < bytes.length - 1) {
    if (bytes[pos] !== 0xff) return null;
    if (bytes[pos + 1] === 0xff) {
      pos++;
      continue;
    }
    const marker = bytes[pos + 1];
    if (marker === EOI) {
      parts.push(bytes.subarray(pos, pos + 2));
      const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
      let at = 0;
      for (const p of parts) {
        out.set(p, at);
        at += p.length;
      }
      return out;
    }
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      parts.push(bytes.subarray(pos, pos + 2));
      pos += 2;
      continue;
    }
    if (pos + 4 > bytes.length) return null;
    const end = pos + 2 + ((bytes[pos + 2] << 8) | bytes[pos + 3]);
    if (end > bytes.length || end < pos + 4) return null;

    const isApp = marker >= APP0 && marker <= APP15;
    if (!(marker === COM || (isApp && !keepAppSegment(marker, bytes, pos + 4)))) {
      parts.push(bytes.subarray(pos, end));
    }
    pos = end;
    if (marker === SOS) {
      const scan = scanEnd(bytes, pos);
      parts.push(bytes.subarray(pos, scan));
      pos = scan;
    }
  }
  return null;
}

/** EXIF orientation (1–8) from a JPEG's APP1 segment; 1 when absent or unreadable. */
export function jpegOrientation(bytes: Uint8Array): number {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== SOI) return 1;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let pos = 2;
  while (pos + 4 <= bytes.length && bytes[pos] === 0xff) {
    const marker = bytes[pos + 1];
    if (marker === SOS || marker === EOI) return 1;
    const len = view.getUint16(pos + 2);
    if (marker === APP1 && startsWith(bytes, pos + 4, "Exif\0\0")) {
      return readTiffOrientation(view, pos + 10, pos + 2 + len);
    }
    pos += 2 + len;
  }
  return 1;
}

function readTiffOrientation(view: DataView, tiff: number, limit: number): number {
  const end = Math.min(limit, view.byteLength);
  if (tiff + 8 > end) return 1;
  const order = view.getUint16(tiff);
  if (order !== 0x4949 && order !== 0x4d4d) return 1;
  const little = order === 0x4949;
  const ifd = tiff + view.getUint32(tiff + 4, little);
  if (ifd + 2 > end) return 1;
  const count = view.getUint16(ifd, little);
  for (let i = 0; i < count; i++) {
    const entry = ifd + 2 + i * 12;
    if (entry + 12 > end) return 1;
    if (view.getUint16(entry, little) === 0x0112) {
      const value = view.getUint16(entry + 8, little);
      return value >= 1 && value <= 8 ? value : 1;
    }
  }
  return 1;
}
