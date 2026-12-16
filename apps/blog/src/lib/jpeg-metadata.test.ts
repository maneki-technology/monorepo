import { describe, it, expect } from "vitest";
import { jpegOrientation, stripJpegMetadata } from "./jpeg-metadata.js";

function seg(marker: number, payload: number[] | string): number[] {
  const body = typeof payload === "string" ? [...payload].map((c) => c.charCodeAt(0)) : payload;
  const len = body.length + 2;
  return [0xff, marker, len >> 8, len & 0xff, ...body];
}

/** EXIF APP1 with one IFD0 entry: Orientation. */
function exifApp1(orientation: number, little: boolean): number[] {
  const u16 = (v: number) => (little ? [v & 0xff, v >> 8] : [v >> 8, v & 0xff]);
  const u32 = (v: number) =>
    little
      ? [v & 0xff, (v >> 8) & 0xff, (v >> 16) & 0xff, v >>> 24]
      : [v >>> 24, (v >> 16) & 0xff, (v >> 8) & 0xff, v & 0xff];
  const tiff = [
    ...(little ? [0x49, 0x49] : [0x4d, 0x4d]),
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
  return seg(0xe1, [..."Exif\0\0"].map((c) => c.charCodeAt(0)).concat(tiff));
}

const jfif = seg(0xe0, "JFIF\0\x01\x01\0\0\x01\0\x01\0\0");
const icc = seg(0xe2, "ICC_PROFILE\0\x01\x01profile");
const mpf = seg(0xe2, "MPF\0index");
const xmp = seg(0xe1, "http://ns.adobe.com/xap/1.0/\0<x:xmpmeta/>");
const iptc = seg(0xed, "Photoshop 3.0\0iptc");
const comment = seg(0xfe, "Camera serial 123");
const dqt = seg(0xdb, [0, 1, 2, 3]);
const sof = seg(0xc0, [8, 0, 1, 0, 1, 1, 1, 0x11, 0]);
const dht = seg(0xc4, [0, 0xff, 0xd9]);
const sos = seg(0xda, [1, 1, 0, 0, 0x3f, 0]);
// Stuffed 0xFF00, a restart marker and fill bytes, none of which ends the scan.
const scan = [0x12, 0xff, 0x00, 0x34, 0xff, 0xd0, 0x56, 0xff, 0xff, 0xd9];
const trailer = [0xff, 0xd8, 0x99, 0x99, 0xff, 0xd9];

function jpeg(...segments: number[][]): Uint8Array {
  return new Uint8Array([0xff, 0xd8, ...segments.flat()]);
}

describe("stripJpegMetadata", () => {
  it("drops EXIF, XMP, IPTC, MPF and comments, and keeps JFIF, ICC and the image data", () => {
    const input = jpeg(jfif, exifApp1(1, true), xmp, icc, mpf, iptc, comment, dqt, sof, dht, sos, scan, trailer);
    const out = stripJpegMetadata(input);
    expect(out && [...out]).toEqual([0xff, 0xd8, ...jfif, ...icc, ...dqt, ...sof, ...dht, ...sos, ...scan]);
  });

  it("keeps marker segments between progressive scans", () => {
    const input = jpeg(dqt, sof, dht, sos, [0x01, 0x02], dht, sos, [0x03, 0xff, 0xd9]);
    expect(stripJpegMetadata(input) && [...stripJpegMetadata(input)!]).toEqual([...input]);
  });

  it("returns null for data that isn't a complete JPEG", () => {
    expect(stripJpegMetadata(new Uint8Array([0x89, 0x50, 0x4e, 0x47]))).toBeNull();
    expect(stripJpegMetadata(jpeg(dqt, sof, sos, [0x01, 0x02]))).toBeNull();
    expect(stripJpegMetadata(jpeg([0xff, 0xe1, 0x00, 0xff, 0x01]))).toBeNull();
  });
});

describe("jpegOrientation", () => {
  it("reads little- and big-endian EXIF", () => {
    expect(jpegOrientation(jpeg(jfif, exifApp1(6, true), sos, scan))).toBe(6);
    expect(jpegOrientation(jpeg(exifApp1(8, false), sos, scan))).toBe(8);
  });

  it("is 1 without EXIF or for a non-JPEG", () => {
    expect(jpegOrientation(jpeg(jfif, xmp, sos, scan))).toBe(1);
    expect(jpegOrientation(new Uint8Array([1, 2, 3, 4]))).toBe(1);
  });
});
