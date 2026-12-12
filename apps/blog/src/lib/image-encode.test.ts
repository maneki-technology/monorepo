import { describe, it, expect, vi } from "vitest";
import { encodeCanvas } from "./image-encode.js";

/** A stand-in canvas whose toBlob returns a blob of a chosen type per requested type. */
function fakeCanvas(produce: (requested: string) => string | null): HTMLCanvasElement {
  return {
    width: 2,
    height: 1,
    toBlob(cb: BlobCallback, type?: string) {
      const actual = produce(type ?? "image/png");
      cb(actual ? new Blob(["x"], { type: actual }) : null);
    },
    getContext() {
      return {
        getImageData: (_x: number, _y: number, width: number, height: number) =>
          ({ data: new Uint8ClampedArray(width * height * 4), width, height }) as ImageData,
      };
    },
  } as unknown as HTMLCanvasElement;
}

/** Safari: asking canvas for WebP returns PNG. */
const safari = (t: string) => (t === "image/webp" ? "image/png" : t);

describe("encodeCanvas", () => {
  it("uses native WebP when the browser can encode it, without loading WASM", async () => {
    const wasm = vi.fn();
    const out = await encodeCanvas(
      fakeCanvas((t) => t),
      0.8,
      wasm,
    );
    expect(out?.type).toBe("image/webp");
    expect(out?.ext).toBe("webp");
    expect(wasm).not.toHaveBeenCalled();
  });

  it("uses the WASM encoder when native WebP comes back as PNG (Safari)", async () => {
    const wasm = vi.fn(async () => new Uint8Array([1, 2, 3]).buffer);
    const out = await encodeCanvas(fakeCanvas(safari), 0.8, wasm);
    expect(wasm).toHaveBeenCalledWith(expect.objectContaining({ width: 2, height: 1 }), 0.8);
    expect(out?.type).toBe("image/webp");
    expect(out?.ext).toBe("webp");
    expect(out?.blob.type).toBe("image/webp");
    expect(out?.blob.size).toBe(3);
  });

  it("falls back to JPEG when the WASM encoder fails", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const out = await encodeCanvas(fakeCanvas(safari), 0.8, async () => {
      throw new Error("wasm blocked");
    });
    expect(out?.type).toBe("image/jpeg");
    expect(out?.ext).toBe("jpg");
    expect(out?.blob.type).toBe("image/jpeg");
    warn.mockRestore();
  });

  it("falls back to JPEG when no WASM encoder is given", async () => {
    const out = await encodeCanvas(fakeCanvas(safari), 0.8, null);
    expect(out?.type).toBe("image/jpeg");
  });

  it("returns null when nothing can be encoded", async () => {
    const out = await encodeCanvas(
      fakeCanvas(() => null),
      0.8,
      async () => new ArrayBuffer(0),
    );
    expect(out).toBeNull();
  });
});
