import { describe, it, expect } from "vitest";
import { readImageSize } from "./image-size.js";

const bytes = (...parts: (number[] | string)[]) =>
  new Uint8Array(parts.flatMap((p) => (typeof p === "string" ? [...p].map((c) => c.charCodeAt(0)) : p)));
const be16 = (n: number) => [n >> 8, n & 0xff];
const le16 = (n: number) => [n & 0xff, n >> 8];

/** APP1 Exif segment with one IFD0 entry: Orientation = `orientation`. */
function exifSegment(orientation: number, order: "II" | "MM" = "MM"): number[] {
  const u16 = order === "MM" ? be16 : le16;
  const u32 = (n: number) => (order === "MM" ? [0, 0, ...be16(n)] : [...le16(n), 0, 0]);
  const tiff = [
    ...bytes(order),
    ...u16(42),
    ...u32(8),
    ...u16(1),
    ...u16(0x0112),
    ...u16(3),
    ...u32(1),
    ...u16(orientation),
    0,
    0,
    ...u32(0),
  ];
  const body = [...bytes("Exif\0\0"), ...tiff];
  return [0xff, 0xe1, ...be16(body.length + 2), ...body];
}

/** SOF0 for a `width` × `height` frame (as stored, before rotation). */
const sof0 = (width: number, height: number) => [0xff, 0xc0, ...be16(17), 8, ...be16(height), ...be16(width), 3];
const app0 = [0xff, 0xe0, ...be16(16), ...bytes("JFIF\0"), 1, 1, 0, 0, 1, 0, 1, 0, 0];
const dht = [0xff, 0xc4, ...be16(4), 0, 0];

describe("readImageSize", () => {
  it("reads a JPEG frame size", () => {
    expect(readImageSize(bytes([0xff, 0xd8], app0, dht, sof0(2400, 1600)))).toEqual({ width: 2400, height: 1600 });
  });

  it("swaps width and height for EXIF orientations 5-8", () => {
    for (const orientation of [5, 6, 7, 8]) {
      const jpeg = bytes([0xff, 0xd8], exifSegment(orientation), sof0(6192, 4128));
      expect(readImageSize(jpeg)).toEqual({ width: 4128, height: 6192 });
    }
    const littleEndian = bytes([0xff, 0xd8], exifSegment(6, "II"), sof0(6192, 4128));
    expect(readImageSize(littleEndian)).toEqual({ width: 4128, height: 6192 });
  });

  it("keeps width and height for EXIF orientations 1-4", () => {
    const jpeg = bytes([0xff, 0xd8], exifSegment(3), sof0(6192, 4128));
    expect(readImageSize(jpeg)).toEqual({ width: 6192, height: 4128 });
  });

  it("asks for more bytes when the frame header is past the end", () => {
    const jpeg = bytes([0xff, 0xd8], app0, exifSegment(6), sof0(6192, 4128));
    for (let cut = 2; cut < jpeg.length - 8; cut += 7) expect(readImageSize(jpeg.subarray(0, cut))).toBe("need-more");
  });

  it("reads PNG, WebP and GIF headers", () => {
    const png = bytes("\x89PNG\r\n\x1a\n", [0, 0, 0, 13], "IHDR", [0, 0, 0x03, 0x20, 0, 0, 0x04, 0xb0]);
    expect(readImageSize(png)).toEqual({ width: 800, height: 1200 });

    const vp8x = bytes(
      "RIFF",
      [0, 0, 0, 0],
      "WEBP",
      "VP8X",
      [10, 0, 0, 0],
      [0, 0, 0, 0],
      [0x1f, 0x03, 0],
      [0xaf, 0x04, 0],
    );
    expect(readImageSize(vp8x)).toEqual({ width: 800, height: 1200 });

    const vp8 = bytes(
      "RIFF",
      [0, 0, 0, 0],
      "WEBP",
      "VP8 ",
      [0, 0, 0, 0],
      [0, 0, 0, 0x9d, 0x01, 0x2a],
      le16(800),
      le16(1200),
    );
    expect(readImageSize(vp8)).toEqual({ width: 800, height: 1200 });

    const bits = 799 | (1199 << 14);
    const vp8l = bytes(
      "RIFF",
      [0, 0, 0, 0],
      "WEBP",
      "VP8L",
      [0, 0, 0, 0],
      [0x2f],
      [bits & 0xff, (bits >> 8) & 0xff, (bits >> 16) & 0xff, bits >>> 24],
      [0, 0, 0, 0, 0],
    );
    expect(readImageSize(vp8l)).toEqual({ width: 800, height: 1200 });

    expect(readImageSize(bytes("GIF89a", le16(320), le16(240), [0, 0]))).toEqual({ width: 320, height: 240 });
  });

  it("returns null for something that isn't an image", () => {
    expect(readImageSize(bytes("<!doctype html><html>"))).toBeNull();
  });
});
