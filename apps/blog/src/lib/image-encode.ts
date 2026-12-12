/**
 * Canvas → compressed image blob.
 *
 * Safari's `canvas.toBlob(cb, "image/webp")` silently returns PNG, so we check the
 * type we got back. Order: native WebP, then WASM WebP (@jsquash/webp, loaded on
 * demand), then JPEG.
 */

export interface EncodedImage {
  blob: Blob;
  type: "image/webp" | "image/jpeg";
  ext: "webp" | "jpg";
}

/** Encodes raw RGBA pixels to WebP. `quality` uses the canvas scale, 0..1. */
export type WebpPixelEncoder = (pixels: ImageData, quality: number) => Promise<ArrayBuffer>;

/** WASM WebP encoder. Lazy import keeps it out of public bundles. */
export const encodeWebpWasm: WebpPixelEncoder = async (pixels, quality) => {
  const { default: encode } = await import("@jsquash/webp/encode.js");
  return encode(pixels, { quality: Math.round(quality * 100) });
};

function toBlob(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, quality));
}

export async function encodeCanvas(
  canvas: HTMLCanvasElement,
  quality: number,
  webpFallback: WebpPixelEncoder | null = encodeWebpWasm,
): Promise<EncodedImage | null> {
  const webp = await toBlob(canvas, "image/webp", quality);
  if (webp && webp.type === "image/webp") return { blob: webp, type: "image/webp", ext: "webp" };

  // Any WASM failure falls through to JPEG rather than failing the upload.
  if (webpFallback) {
    try {
      const ctx = canvas.getContext("2d");
      if (ctx) {
        const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const buffer = await webpFallback(pixels, quality);
        if (buffer.byteLength > 0) {
          return { blob: new Blob([buffer], { type: "image/webp" }), type: "image/webp", ext: "webp" };
        }
      }
    } catch (err) {
      console.warn("WASM WebP encoding failed, falling back to JPEG", err);
    }
  }

  const jpeg = await toBlob(canvas, "image/jpeg", quality);
  if (jpeg && jpeg.type === "image/jpeg") return { blob: jpeg, type: "image/jpeg", ext: "jpg" };

  return null;
}

/** Load a File into an HTMLImageElement. Resolves null if the browser can't decode it. */
export function loadImage(file: File): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(null);
    };
    img.src = url;
  });
}

/**
 * Resize `file` to at most `maxWidth` pixels wide and re-encode it as WebP
 * (JPEG where WebP encoding isn't available).
 *
 * Returns the original file when it is an SVG or GIF, can't be decoded, or when
 * re-encoding would not make it smaller.
 */
export async function resizeAndEncode(file: File, maxWidth: number, quality: number): Promise<File> {
  if (file.type === "image/svg+xml" || file.type === "image/gif") return file;

  const img = await loadImage(file);
  if (!img) return file;

  let { naturalWidth: width, naturalHeight: height } = img;
  if (width > maxWidth) {
    height = Math.round(height * (maxWidth / width));
    width = maxWidth;
  }

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return file;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, 0, 0, width, height);

  const encoded = await encodeCanvas(canvas, quality);
  if (!encoded || encoded.blob.size >= file.size) return file;

  const name = file.name.replace(/\.[^.]+$/, "") + `.${encoded.ext}`;
  return new File([encoded.blob], name, { type: encoded.type });
}
