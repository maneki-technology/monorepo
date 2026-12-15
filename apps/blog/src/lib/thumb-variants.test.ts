import { describe, it, expect } from "vitest";
import { mediumThumbUrl, smallThumbUrl, thumbSrcset, thumbVariantNames } from "./thumb-variants.js";

const BASE = "https://blog-images.maneki.tech/thumb";

describe("thumb variants", () => {
  it("names a pair from one stem", () => {
    expect(thumbVariantNames("mabc-photo", "webp")).toEqual({
      large: "mabc-photo-w800.webp",
      small: "mabc-photo-w400.webp",
    });
  });

  it("names a trio with the t3 marker", () => {
    expect(thumbVariantNames("mabc-photo", "webp", true)).toEqual({
      large: "mabc-photo-t3-w800.webp",
      medium: "mabc-photo-t3-w600.webp",
      small: "mabc-photo-t3-w400.webp",
    });
  });

  it("derives the 600px URL only for trios", () => {
    expect(mediumThumbUrl(`${BASE}/mabc-photo-t3-w800.webp`)).toBe(`${BASE}/mabc-photo-t3-w600.webp`);
    expect(smallThumbUrl(`${BASE}/mabc-photo-t3-w800.webp`)).toBe(`${BASE}/mabc-photo-t3-w400.webp`);
    expect(mediumThumbUrl(`${BASE}/mabc-photo-w800.webp`)).toBe("");
    expect(mediumThumbUrl(`${BASE}/mxkf8xrb-photo-30.jpg`)).toBe("");
  });

  it("adds the 600px candidate to srcset when it differs from the others", () => {
    expect(thumbSrcset(`${BASE}/a-t3-w800.webp`, 2400)).toBe(
      `${BASE}/a-t3-w400.webp 400w, ${BASE}/a-t3-w600.webp 600w, ${BASE}/a-t3-w800.webp 800w`,
    );
    expect(thumbSrcset(`${BASE}/a-t3-w800.webp`, 700)).toBe(
      `${BASE}/a-t3-w400.webp 400w, ${BASE}/a-t3-w600.webp 600w, ${BASE}/a-t3-w800.webp 700w`,
    );
    // A 600px original: the 600px file would repeat the large one.
    expect(thumbSrcset(`${BASE}/a-t3-w800.webp`, 600)).toBe(`${BASE}/a-t3-w400.webp 400w, ${BASE}/a-t3-w800.webp 600w`);
  });

  it("derives the 400px URL only for paired thumbnails", () => {
    expect(smallThumbUrl(`${BASE}/mabc-photo-w800.webp`)).toBe(`${BASE}/mabc-photo-w400.webp`);
    expect(smallThumbUrl(`${BASE}/mabc-photo-w800.jpg`)).toBe(`${BASE}/mabc-photo-w400.jpg`);
    // Thumbnails made before the pair existed.
    expect(smallThumbUrl(`${BASE}/mxkf8xrb-photo-30.jpg`)).toBe("");
    expect(smallThumbUrl(`${BASE}/mabc-thumb-IMG_1.webp`)).toBe("");
  });

  it("builds srcset with the real widths", () => {
    expect(thumbSrcset(`${BASE}/a-w800.webp`, 2400)).toBe(`${BASE}/a-w400.webp 400w, ${BASE}/a-w800.webp 800w`);
    // A 600px original has a 600px "large" thumbnail.
    expect(thumbSrcset(`${BASE}/a-w800.webp`, 600)).toBe(`${BASE}/a-w400.webp 400w, ${BASE}/a-w800.webp 600w`);
    // Unknown width: assume a full-size thumbnail.
    expect(thumbSrcset(`${BASE}/a-w800.webp`, 0)).toBe(`${BASE}/a-w400.webp 400w, ${BASE}/a-w800.webp 800w`);
  });

  it("returns no srcset when there is nothing to choose between", () => {
    expect(thumbSrcset(`${BASE}/old-photo.jpg`, 2400)).toBe("");
    expect(thumbSrcset(`${BASE}/a-w800.webp`, 350)).toBe("");
  });
});
