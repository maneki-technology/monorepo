import { describe, it, expect } from "vitest";
import { encodeCanvas } from "./image-encode.js";

/** A stand-in canvas whose toBlob returns a blob of a chosen type per requested type. */
function fakeCanvas(produce: (requested: string) => string | null): HTMLCanvasElement {
  return {
    toBlob(cb: BlobCallback, type?: string) {
      const actual = produce(type ?? "image/png");
      cb(actual ? new Blob(["x"], { type: actual }) : null);
    },
  } as unknown as HTMLCanvasElement;
}

describe("encodeCanvas", () => {
  it("uses WebP when the browser can encode it", async () => {
    const out = await encodeCanvas(
      fakeCanvas((t) => t),
      0.8,
    );
    expect(out?.type).toBe("image/webp");
    expect(out?.ext).toBe("webp");
  });

  it("falls back to JPEG when WebP comes back as PNG (Safari)", async () => {
    const out = await encodeCanvas(
      fakeCanvas((t) => (t === "image/webp" ? "image/png" : t)),
      0.8,
    );
    expect(out?.type).toBe("image/jpeg");
    expect(out?.ext).toBe("jpg");
    expect(out?.blob.type).toBe("image/jpeg");
  });

  it("returns null when nothing can be encoded", async () => {
    const out = await encodeCanvas(
      fakeCanvas(() => null),
      0.8,
    );
    expect(out).toBeNull();
  });
});
