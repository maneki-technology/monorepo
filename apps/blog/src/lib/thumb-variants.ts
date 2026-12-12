/**
 * Thumbnail size variants: an 800px thumbnail plus a 400px one, paired by file name.
 *
 * What: new thumbnails are stored as two R2 objects that share one stem,
 *   thumb/<stem>-w800.webp   (stored in photos.thumbnail_url, as before)
 *   thumb/<stem>-w400.webp   (never stored; derived from the 800px URL)
 * and pages offer both through `srcset`, so the browser downloads the 400px file
 * wherever a tile is drawn at 400 device pixels or less.
 *
 * Why: grid tiles on desktop are about 250-340 CSS px wide and the home page
 * polaroids are 400 CSS px (228 px on phones), yet every visitor downloaded the
 * 800px file. Re-encoding the 18 live thumbnails as WebP q80 measured 1.5 MiB at
 * 800px and 0.5 MiB at 400px.
 *
 * Old thumbnails don't match the `-w800.` pattern, so they get no srcset and keep
 * loading exactly as before until "Regenerate thumbnails" replaces them.
 *
 * Alternatives considered and rejected:
 * - A new `thumbnail_small_url` column: cleaner on paper, but migrations here run by
 *   hand, and the build (including PR previews) selects from the production DB, so
 *   merging before running the migration would break every build.
 * - Storing both URLs as JSON in `thumbnail_url`: every reader of the column (admin
 *   list, map, lightbox) would have to parse it.
 * - Resizing on request with Cloudflare Image Resizing: a paid add-on, and image URLs
 *   would move off the R2 public bucket.
 * - More sizes (e.g. 600px): phones in the one-column grid still need about 800px,
 *   and each extra size is one more upload per photo. 400 + 800 covers the cases
 *   that are actually measured (desktop grid, home polaroids).
 */

export const THUMB_LARGE_WIDTH = 800;
export const THUMB_SMALL_WIDTH = 400;

const LARGE_SUFFIX = /-w800\.(webp|jpg)$/;

/** R2 key names for a thumbnail pair. `ext` is "webp" or "jpg". */
export function thumbVariantNames(stem: string, ext: string): { large: string; small: string } {
  return { large: `${stem}-w${THUMB_LARGE_WIDTH}.${ext}`, small: `${stem}-w${THUMB_SMALL_WIDTH}.${ext}` };
}

/** URL of the 400px sibling of a paired 800px thumbnail, or "" when it has none. */
export function smallThumbUrl(thumbUrl: string): string {
  return LARGE_SUFFIX.test(thumbUrl) ? thumbUrl.replace(LARGE_SUFFIX, `-w${THUMB_SMALL_WIDTH}.$1`) : "";
}

/**
 * `srcset` for a thumbnail, or "" when it has no 400px sibling.
 *
 * `photoWidth` is the original's width. Thumbnails never upscale, so a 600px-wide
 * original has a 600px "large" thumbnail; the descriptors use the real widths so the
 * browser's choice is right. Returns "" when both files would be the same width.
 */
export function thumbSrcset(thumbUrl: string, photoWidth: number): string {
  const small = smallThumbUrl(thumbUrl);
  if (!small) return "";
  const w = photoWidth > 0 ? photoWidth : THUMB_LARGE_WIDTH;
  const largeW = Math.min(w, THUMB_LARGE_WIDTH);
  const smallW = Math.min(w, THUMB_SMALL_WIDTH);
  if (smallW >= largeW) return "";
  return `${small} ${smallW}w, ${thumbUrl} ${largeW}w`;
}

/**
 * `sizes` for the /photography grid. Mirrors PhotoGrid._getColumnCount (1, 3, 4, 5, 6
 * columns at 640/1024/1400/2200px). It uses the viewport, which is a little wider
 * than the grid, so it slightly overestimates the tile width; that only ever picks
 * the larger file, never a blurry one.
 *
 * Alternative rejected: setting sizes to the exact tile width in px at layout time.
 * The prerendered preload for the first two photos can't know that width, and if the
 * preload and the <img> disagree near the 400px boundary the browser downloads both.
 */
export const GRID_THUMB_SIZES =
  "(min-width: 2200px) 17vw, (min-width: 1400px) 20vw, (min-width: 1024px) 25vw, (min-width: 640px) 34vw, 100vw";

/** `sizes` for the home page polaroids: image width inside the .polaroid frame (index.html). */
export const POLAROID_THUMB_SIZES = "(max-width: 480px) 228px, (max-width: 768px) 264px, 400px";
