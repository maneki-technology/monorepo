/**
 * Canvas → compressed image blob, with a safe fallback.
 *
 * `canvas.toBlob(cb, "image/webp")` is not supported everywhere: Safari silently
 * returns a PNG instead. Saving that PNG under a `.webp` name produced
 * multi-megabyte "thumbnails" on the live site. We check the type the browser
 * actually produced and fall back to JPEG, which every browser can encode.
 */

export interface EncodedImage {
  blob: Blob;
  type: "image/webp" | "image/jpeg";
  ext: "webp" | "jpg";
}

function toBlob(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, quality));
}

export async function encodeCanvas(canvas: HTMLCanvasElement, quality: number): Promise<EncodedImage | null> {
  const webp = await toBlob(canvas, "image/webp", quality);
  if (webp && webp.type === "image/webp") return { blob: webp, type: "image/webp", ext: "webp" };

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
