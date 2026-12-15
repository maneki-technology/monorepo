/**
 * Thumbnail size variants, paired by file name:
 *   thumb/<stem>-w800.webp  stored in photos.thumbnail_url
 *   thumb/<stem>-w400.webp  derived from the 800px URL, offered via srcset
 * Older thumbnails don't match the pattern and get no srcset.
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
 * `srcset` for a thumbnail, or "" when it has no 400px sibling. `photoWidth` is the
 * original's width; thumbnails never upscale, so descriptors use the real widths.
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

/** `sizes` for the /photography grid. Mirrors PhotoGrid._getColumnCount breakpoints. */
export const GRID_THUMB_SIZES =
  "(min-width: 2200px) 17vw, (min-width: 1400px) 20vw, (min-width: 1024px) 25vw, (min-width: 640px) 34vw, 100vw";

/** Screens wide enough for more than one grid column (PhotoGrid._getColumnCount). */
export const GRID_MULTI_COLUMN_MEDIA = "(min-width: 640px)";

/** `sizes` for the home page polaroids: image width inside the .polaroid frame (index.html). */
export const POLAROID_THUMB_SIZES = "(max-width: 480px) 228px, (max-width: 768px) 264px, 400px";
