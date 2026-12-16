import { describe, it, expect } from "vitest";
import { uploadedKeys, imageDeletePath } from "./upload-cleanup.js";

const BASE = "https://blog-images.maneki.tech";

describe("uploadedKeys", () => {
  it("lists the photo and the thumbnail trio", () => {
    expect(uploadedKeys("photos/m1-a.webp", `${BASE}/thumb/m1-a-t3-w800.webp`)).toEqual([
      "photos/m1-a.webp",
      "thumb/m1-a-t3-w800.webp",
      "thumb/m1-a-t3-w400.webp",
      "thumb/m1-a-t3-w600.webp",
    ]);
  });

  it("lists a thumbnail pair, or a lone fallback thumbnail", () => {
    expect(uploadedKeys("photos/p.webp", "/api/images/thumb/p-w800.webp")).toEqual([
      "photos/p.webp",
      "thumb/p-w800.webp",
      "thumb/p-w400.webp",
    ]);
    expect(uploadedKeys("photos/p.webp", "/api/images/thumb/p-old.webp")).toEqual([
      "photos/p.webp",
      "thumb/p-old.webp",
    ]);
  });

  it("lists only the photo when the thumbnail upload failed", () => {
    expect(uploadedKeys("photos/p.webp", "")).toEqual(["photos/p.webp"]);
  });
});

describe("imageDeletePath", () => {
  it("keeps the prefix as its own path segment", () => {
    expect(imageDeletePath("photos/m1 a.webp")).toBe("/api/images/photos/m1%20a.webp");
    expect(imageDeletePath("legacy.jpg")).toBe("/api/images/legacy.jpg");
  });
});
