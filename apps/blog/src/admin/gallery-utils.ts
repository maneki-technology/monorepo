/**
 * Shared utility functions for gallery components.
 */

import { resizeAndEncode } from "../lib/image-encode.js";
import { THUMB_LARGE_WIDTH, THUMB_SMALL_WIDTH } from "../lib/thumb-variants.js";

export const MAX_WIDTH = 2400;
export const THUMB_WIDTH = THUMB_LARGE_WIDTH;
export const QUALITY = 0.92;
export const THUMB_QUALITY = 0.8;

export async function optimizeImage(file: File): Promise<File> {
  if (file.type === "image/svg+xml") return file;
  if (file.size < 100 * 1024) return file;

  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      let { width, height } = img;
      if (width <= MAX_WIDTH) {
        resolve(file);
        return;
      }
      height = Math.round(height * (MAX_WIDTH / width));
      width = MAX_WIDTH;
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d")!;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(img, 0, 0, width, height);
      canvas.toBlob(
        (blob) => {
          if (blob) {
            resolve(new File([blob], file.name, { type: file.type }));
          } else {
            resolve(file);
          }
        },
        file.type,
        QUALITY,
      );
    };
    img.onerror = () => resolve(file);
    img.src = URL.createObjectURL(file);
  });
}

/**
 * Make a gallery thumbnail: at most THUMB_WIDTH wide, WebP in every browser (Safari
 * goes through the WASM encoder in lib/image-encode.ts; JPEG only if that fails).
 * Small originals are re-encoded too, because a thumbnail is only useful if it's light.
 */
export async function generateThumbnail(file: File): Promise<File> {
  return resizeAndEncode(file, THUMB_WIDTH, THUMB_QUALITY);
}

/**
 * The 800px thumbnail plus a 400px one for srcset (see lib/thumb-variants.ts).
 *
 * Both are resized from the original, not the 400px from the 800px thumbnail, so the
 * small file isn't a re-encode of an already lossy WebP. `small` is null when there
 * is no point storing it: the 800px step returned the original (SVG, GIF, or a file
 * that re-encoding wouldn't shrink), or the two came out in different formats, which
 * the server can't pair by name.
 *
 * Alternative rejected: decoding the original once and drawing both sizes from one
 * bitmap. It saves one decode per photo, but needs a second code path next to
 * resizeAndEncode for little gain in an admin-only action.
 */
export async function generateThumbnailPair(file: File): Promise<{ thumb: File; small: File | null }> {
  const thumb = await generateThumbnail(file);
  if (thumb === file) return { thumb, small: null };
  const small = await resizeAndEncode(file, THUMB_SMALL_WIDTH, THUMB_QUALITY);
  if (small === file || small.type !== thumb.type) return { thumb, small: null };
  return { thumb, small };
}

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}
