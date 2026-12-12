/**
 * Image size from the first bytes of a JPEG, PNG, WebP or GIF file, as browsers
 * show it: a JPEG's EXIF orientation 5–8 swaps width and height.
 */

export interface ImageSize {
  width: number;
  height: number;
}

/** `"need-more"`: the bytes end before the size; read further and call again. `null`: not an image we can read. */
export type ImageSizeResult = ImageSize | "need-more" | null;

export function readImageSize(bytes: Uint8Array): ImageSizeResult {
  if (bytes.length < 12) return "need-more";
  if (bytes[0] === 0xff && bytes[1] === 0xd8) return readJpeg(bytes);
  if (ascii(bytes, 0, 8) === "\x89PNG\r\n\x1a\n") return readPng(bytes);
  if (ascii(bytes, 0, 4) === "RIFF" && ascii(bytes, 8, 4) === "WEBP") return readWebp(bytes);
  if (ascii(bytes, 0, 4) === "GIF8") return { width: u16le(bytes, 6), height: u16le(bytes, 8) };
  return null;
}

function ascii(b: Uint8Array, at: number, len: number): string {
  return String.fromCharCode(...b.subarray(at, at + len));
}
const u16be = (b: Uint8Array, at: number) => (b[at] << 8) | b[at + 1];
const u16le = (b: Uint8Array, at: number) => b[at] | (b[at + 1] << 8);
const u24le = (b: Uint8Array, at: number) => b[at] | (b[at + 1] << 8) | (b[at + 2] << 16);
const u32be = (b: Uint8Array, at: number) => ((b[at] << 24) | (b[at + 1] << 16) | (b[at + 2] << 8) | b[at + 3]) >>> 0;

function readPng(b: Uint8Array): ImageSizeResult {
  if (b.length < 24) return "need-more";
  if (ascii(b, 12, 4) !== "IHDR") return null;
  return { width: u32be(b, 16), height: u32be(b, 20) };
}

function readWebp(b: Uint8Array): ImageSizeResult {
  if (b.length < 30) return "need-more";
  const chunk = ascii(b, 12, 4);
  if (chunk === "VP8 ") return { width: u16le(b, 26) & 0x3fff, height: u16le(b, 28) & 0x3fff };
  if (chunk === "VP8L") {
    const bits = (b[21] | (b[22] << 8) | (b[23] << 16) | (b[24] << 24)) >>> 0;
    return { width: (bits & 0x3fff) + 1, height: ((bits >>> 14) & 0x3fff) + 1 };
  }
  if (chunk === "VP8X") return { width: u24le(b, 24) + 1, height: u24le(b, 27) + 1 };
  return null;
}

function readJpeg(b: Uint8Array): ImageSizeResult {
  let orientation = 1;
  let at = 2;
  while (true) {
    if (at + 4 > b.length) return "need-more";
    if (b[at] !== 0xff) return null;
    const marker = b[at + 1];
    if (marker === 0xff) {
      at++; // fill byte
      continue;
    }
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd8)) {
      at += 2; // markers without a length
      continue;
    }
    const length = u16be(b, at + 2);
    const end = at + 2 + length;
    if (isStartOfFrame(marker)) {
      if (at + 9 > b.length) return "need-more";
      const height = u16be(b, at + 5);
      const width = u16be(b, at + 7);
      return orientation >= 5 && orientation <= 8 ? { width: height, height: width } : { width, height };
    }
    if (marker === 0xda || marker === 0xd9) return null; // image data with no frame header before it
    if (marker === 0xe1 && orientation === 1) {
      if (end > b.length) return "need-more";
      orientation = exifOrientation(b.subarray(at + 4, end));
    }
    at = end;
  }
}

/** SOF0–SOF15, except DHT (C4), JPG (C8) and DAC (CC), which share the range. */
function isStartOfFrame(marker: number): boolean {
  return marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc;
}

/** Orientation tag (0x0112) from IFD0 of an APP1 "Exif" segment; 1 when absent. */
function exifOrientation(app1: Uint8Array): number {
  if (app1.length < 14 || ascii(app1, 0, 6) !== "Exif\0\0") return 1;
  const tiff = app1.subarray(6);
  const order = ascii(tiff, 0, 2);
  if (order !== "II" && order !== "MM") return 1;
  const le = order === "II";
  const u16 = (at: number) => (le ? u16le(tiff, at) : u16be(tiff, at));
  const u32 = (at: number) => (le ? (u16le(tiff, at) | (u16le(tiff, at + 2) << 16)) >>> 0 : u32be(tiff, at));
  const ifd = u32(4);
  if (ifd + 2 > tiff.length) return 1;
  const count = u16(ifd);
  for (let i = 0; i < count; i++) {
    const entry = ifd + 2 + i * 12;
    if (entry + 12 > tiff.length) return 1;
    if (u16(entry) === 0x0112) return u16(entry + 8);
  }
  return 1;
}
