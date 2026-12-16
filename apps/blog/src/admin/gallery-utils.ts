/**
 * Shared utility functions for gallery components.
 */

import { encodeCanvas, loadImage, resizeAndEncode } from "../lib/image-encode.js";
import { jpegOrientation, stripJpegMetadata } from "../lib/jpeg-metadata.js";
import { DISPLAY_WIDTH, THUMB_LARGE_WIDTH, THUMB_MEDIUM_WIDTH, THUMB_SMALL_WIDTH } from "../lib/thumb-variants.js";

export const MAX_WIDTH = 2400;
export const THUMB_WIDTH = THUMB_LARGE_WIDTH;
export const QUALITY = 0.92;
export const THUMB_QUALITY = 0.8;
/** The lightbox shows the display file full screen, so it gets more quality than grid thumbnails. */
export const DISPLAY_QUALITY = 0.85;

/**
 * The file to publish as a photo's original: at most MAX_WIDTH wide and without
 * embedded metadata (camera serials, GPS). A JPEG that needs no resize or rotation
 * keeps its compressed data; anything else is redrawn with EXIF rotation applied.
 * SVG, GIF and files the browser can't decode are returned unchanged.
 */
export async function optimizeImage(file: File): Promise<File> {
  if (file.type === "image/svg+xml" || file.type === "image/gif") return file;

  const img = await loadImage(file);
  if (!img) return file;

  if (file.type === "image/jpeg" && img.naturalWidth <= MAX_WIDTH) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (jpegOrientation(bytes) === 1) {
      const stripped = stripJpegMetadata(bytes);
      if (stripped) return new File([stripped], file.name, { type: file.type });
    }
  }

  let { naturalWidth: width, naturalHeight: height } = img;
  if (width > MAX_WIDTH) {
    height = Math.round(height * (MAX_WIDTH / width));
    width = MAX_WIDTH;
  }
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return file;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, 0, 0, width, height);

  const stem = file.name.replace(/\.[^.]+$/, "");
  if (file.type === "image/png" || file.type === "image/jpeg") {
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, file.type, QUALITY));
    if (blob && blob.type === file.type) return new File([blob], file.name, { type: file.type });
  }
  const encoded = await encodeCanvas(canvas, QUALITY);
  if (!encoded) return file;
  return new File([encoded.blob], `${stem}.${encoded.ext}`, { type: encoded.type });
}

/**
 * Make a gallery thumbnail: at most THUMB_WIDTH wide, WebP (see lib/image-encode.ts).
 * Small originals are re-encoded too, because a thumbnail is only useful if it's light.
 */
export async function generateThumbnail(file: File): Promise<File> {
  return resizeAndEncode(file, THUMB_WIDTH, THUMB_QUALITY);
}

/**
 * The 800px thumbnail plus 400px and 600px ones, and the lightbox's display file (at
 * most 1600px wide), all resized from the original. `small`, `medium` and `display`
 * are null when the 800px step kept the original or the formats differ (can't be
 * grouped); `display` also when re-encoding doesn't make the original smaller.
 */
export async function generateThumbnailPair(
  file: File,
): Promise<{ thumb: File; small: File | null; medium: File | null; display: File | null }> {
  const none = { small: null, medium: null, display: null };
  const thumb = await generateThumbnail(file);
  if (thumb === file) return { thumb, ...none };
  const small = await resizeAndEncode(file, THUMB_SMALL_WIDTH, THUMB_QUALITY);
  if (small === file || small.type !== thumb.type) return { thumb, ...none };
  const resizedMedium = await resizeAndEncode(file, THUMB_MEDIUM_WIDTH, THUMB_QUALITY);
  const medium = resizedMedium !== file && resizedMedium.type === thumb.type ? resizedMedium : null;
  if (!medium) return { thumb, small, medium, display: null };
  const resizedDisplay = await resizeAndEncode(file, DISPLAY_WIDTH, DISPLAY_QUALITY);
  const display = resizedDisplay !== file && resizedDisplay.type === thumb.type ? resizedDisplay : null;
  return { thumb, small, medium, display };
}

/**
 * Adds a generateThumbnailPair result to an upload form. `field` is the 800px file's
 * field name; the siblings use it plus "_small", "_medium" and "_display".
 */
export function appendThumbnails(
  form: FormData,
  field: "file" | "thumbnail",
  { thumb, small, medium, display }: Awaited<ReturnType<typeof generateThumbnailPair>>,
): void {
  form.append(field, thumb);
  if (small) form.append(`${field}_small`, small);
  if (medium) form.append(`${field}_medium`, medium);
  if (display) form.append(`${field}_display`, display);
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
