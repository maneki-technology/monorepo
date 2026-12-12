/**
 * Canvas → compressed image blob, with a safe fallback chain.
 *
 * `canvas.toBlob(cb, "image/webp")` is not supported everywhere: Safari (macOS and
 * iOS) silently returns a PNG instead. Saving that PNG under a `.webp` name once
 * produced multi-megabyte "thumbnails" on the live site, so we check the type the
 * browser actually produced.
 *
 * Order we try:
 *   1. Native WebP via canvas.toBlob (Chrome, Edge, Firefox). Fast, no download.
 *   2. WebP via a WASM build of libwebp (@jsquash/webp), loaded on demand. This is
 *      the path Safari takes.
 *   3. JPEG via canvas.toBlob, which every browser can encode. Last resort only.
 */

export interface EncodedImage {
  blob: Blob;
  type: "image/webp" | "image/jpeg";
  ext: "webp" | "jpg";
}

/** Encodes raw RGBA pixels to WebP. `quality` uses the canvas scale, 0..1. */
export type WebpPixelEncoder = (pixels: ImageData, quality: number) => Promise<ArrayBuffer>;

/**
 * WASM WebP encoder for browsers whose canvas can't produce WebP (Safari).
 *
 * What: lazily imports @jsquash/webp (libwebp compiled to WASM, repackaged from the
 * Squoosh app) and encodes the canvas pixels with it.
 *
 * Why: thumbnails regenerated from iPhone Safari came out as JPEG. At the same
 * quality the 18 live grid thumbnails measured 3.6 MiB as JPEG and 1.5 MiB as WebP
 * (-57%), so the browser the admin happened to use decided how heavy /photography
 * was. With this fallback every browser produces the same format.
 *
 * Cost: the import is dynamic, so the bundler puts the encoder (~20 KB JS plus a
 * ~280-345 KB .wasm; the SIMD build where supported) in its own chunk. It is fetched
 * only the first time a Safari user encodes an image in the admin or the editor.
 * Public pages never import it, and Chrome/Firefox never reach this branch.
 *
 * Quality: canvas quality 0.8 maps to libwebp quality 80, the same scale Chrome
 * uses for its native encoder, so output from both paths is comparable.
 *
 * Alternatives considered and rejected:
 * - Only regenerate thumbnails from Chrome: works today, but it is an easy rule to
 *   forget, and uploads from the phone still fall back to JPEG.
 * - Encode on the server (Pages Function): Workers have no canvas, so it needs the
 *   same WASM encoder plus a WASM decoder for 2400px originals on every upload,
 *   which runs close to the Workers memory (128 MB) and CPU-time limits.
 * - Cloudflare Images / Image Resizing: resizes at the edge on request, but it is a
 *   paid add-on and moves image URLs off the R2 public bucket.
 * - Lower JPEG quality on Safari: shrinks files only by visibly softening photos;
 *   WebP at the same visual quality is roughly half the size.
 * - AVIF via WASM: smaller still, but a 2400px encode takes several seconds on a
 *   phone, and Safari before 16 can't display AVIF.
 */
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

  // Safari path. Any failure here (WASM blocked, chunk failed to load, out of memory
  // on a huge canvas) falls through to JPEG instead of failing the upload.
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
 * (JPEG only when neither the native nor the WASM WebP encoder works).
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
