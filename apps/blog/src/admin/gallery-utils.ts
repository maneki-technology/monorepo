/**
 * Shared utility functions for gallery components.
 */

import { resizeAndEncode } from "../lib/image-encode.js";
import { THUMB_LARGE_WIDTH, THUMB_MEDIUM_WIDTH, THUMB_SMALL_WIDTH } from "../lib/thumb-variants.js";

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
 * Make a gallery thumbnail: at most THUMB_WIDTH wide, WebP (see lib/image-encode.ts).
 * Small originals are re-encoded too, because a thumbnail is only useful if it's light.
 */
export async function generateThumbnail(file: File): Promise<File> {
  return resizeAndEncode(file, THUMB_WIDTH, THUMB_QUALITY);
}

/**
 * The 800px thumbnail plus 400px and 600px ones, all resized from the original.
 * `small` and `medium` are null when the 800px step kept the original or the formats
 * differ (can't be grouped).
 */
export async function generateThumbnailPair(
  file: File,
): Promise<{ thumb: File; small: File | null; medium: File | null }> {
  const thumb = await generateThumbnail(file);
  if (thumb === file) return { thumb, small: null, medium: null };
  const small = await resizeAndEncode(file, THUMB_SMALL_WIDTH, THUMB_QUALITY);
  if (small === file || small.type !== thumb.type) return { thumb, small: null, medium: null };
  const medium = await resizeAndEncode(file, THUMB_MEDIUM_WIDTH, THUMB_QUALITY);
  return { thumb, small, medium: medium !== file && medium.type === thumb.type ? medium : null };
}

/** Pixel size of `file` as the browser shows it, EXIF rotation applied. 0×0 if it can't be decoded. */
export function measureImage(file: Blob): Promise<{ width: number; height: number }> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve({ width: img.naturalWidth, height: img.naturalHeight });
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve({ width: 0, height: 0 });
    };
    img.src = url;
  });
}

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}
