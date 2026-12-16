/**
 * Thumbnail size variants, grouped by file name:
 *   thumb/<stem>-w800.webp     stored in photos.thumbnail_url
 *   thumb/<stem>-w400.webp     derived from the 800px URL, offered via srcset
 *   thumb/<stem>-t3-w600.webp  only when the 800px file is named <stem>-t3-w800.webp
 *   thumb/<stem>-t4-w600.webp  and
 *   thumb/<stem>-t4-w1600.webp only when the 800px file is named <stem>-t4-w800.webp
 * Older thumbnails don't match the pattern and get no srcset.
 */

export const THUMB_LARGE_WIDTH = 800;
export const THUMB_MEDIUM_WIDTH = 600;
export const THUMB_SMALL_WIDTH = 400;
/** Lightbox display width: sharp on a phone screen, a fraction of the original's bytes. */
export const DISPLAY_WIDTH = 1600;

const LARGE_SUFFIX = /-w800\.(webp|jpg)$/;
const WITH_MEDIUM_SUFFIX = /-t[34]-w800\.(webp|jpg)$/;
const WITH_DISPLAY_SUFFIX = /-t4-w800\.(webp|jpg)$/;

/**
 * R2 key names for a thumbnail pair, a trio when `withMedium` is set, or a trio plus
 * the 1600px display file when `withDisplay` is set too. `ext` is "webp" or "jpg".
 */
export function thumbVariantNames(
  stem: string,
  ext: string,
  withMedium = false,
  withDisplay = false,
): { large: string; medium?: string; small: string; display?: string } {
  if (!withMedium) {
    return { large: `${stem}-w${THUMB_LARGE_WIDTH}.${ext}`, small: `${stem}-w${THUMB_SMALL_WIDTH}.${ext}` };
  }
  const base = withDisplay ? `${stem}-t4` : `${stem}-t3`;
  return {
    large: `${base}-w${THUMB_LARGE_WIDTH}.${ext}`,
    medium: `${base}-w${THUMB_MEDIUM_WIDTH}.${ext}`,
    small: `${base}-w${THUMB_SMALL_WIDTH}.${ext}`,
    ...(withDisplay ? { display: `${base}-w${DISPLAY_WIDTH}.${ext}` } : {}),
  };
}

/** URL of the 400px sibling of a paired 800px thumbnail, or "" when it has none. */
export function smallThumbUrl(thumbUrl: string): string {
  return LARGE_SUFFIX.test(thumbUrl) ? thumbUrl.replace(LARGE_SUFFIX, `-w${THUMB_SMALL_WIDTH}.$1`) : "";
}

/** URL of the 600px sibling, or "" when the thumbnail was stored without one. */
export function mediumThumbUrl(thumbUrl: string): string {
  return WITH_MEDIUM_SUFFIX.test(thumbUrl) ? thumbUrl.replace(LARGE_SUFFIX, `-w${THUMB_MEDIUM_WIDTH}.$1`) : "";
}

/** URL of the 1600px display file, or "" when the thumbnail was stored without one. */
export function displayUrl(thumbUrl: string): string {
  return WITH_DISPLAY_SUFFIX.test(thumbUrl) ? thumbUrl.replace(LARGE_SUFFIX, `-w${DISPLAY_WIDTH}.$1`) : "";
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
  const medium = mediumThumbUrl(thumbUrl);
  const mediumW = Math.min(w, THUMB_MEDIUM_WIDTH);
  const mid = medium && mediumW > smallW && mediumW < largeW ? `${medium} ${mediumW}w, ` : "";
  return `${small} ${smallW}w, ${mid}${thumbUrl} ${largeW}w`;
}

/**
 * `srcset` for the lightbox photo, or "" when there is no display file. The display
 * file is at most 1600px wide; the original is offered beside it only when wider.
 * `photoWidth` is the original's width.
 */
export function displaySrcset(thumbUrl: string, originalUrl: string, photoWidth: number): string {
  const display = displayUrl(thumbUrl);
  if (!display || photoWidth <= 0) return "";
  if (photoWidth <= DISPLAY_WIDTH) return `${display} ${photoWidth}w`;
  return `${display} ${DISPLAY_WIDTH}w, ${originalUrl} ${photoWidth}w`;
}

/** `sizes` for the lightbox photo: the CSS width it gets when fitted to the viewport. */
export function lightboxSizes(photoWidth: number, photoHeight: number): string {
  const ar = photoWidth > 0 && photoHeight > 0 ? photoWidth / photoHeight : 1.5;
  return `${Math.ceil(Math.min(window.innerWidth, window.innerHeight * ar))}px`;
}

/** `sizes` for the /photography grid. Mirrors PhotoGrid._getColumnCount breakpoints. */
export const GRID_THUMB_SIZES =
  "(min-width: 2200px) 17vw, (min-width: 1400px) 20vw, (min-width: 1024px) 25vw, (min-width: 640px) 34vw, calc(100vw - 32px)";

/** Screens wide enough for more than one grid column (PhotoGrid._getColumnCount). */
export const GRID_MULTI_COLUMN_MEDIA = "(min-width: 640px)";

/** `sizes` for the home page polaroids: image width inside the .polaroid frame (index.html). */
export const POLAROID_THUMB_SIZES = "(max-width: 480px) 228px, (max-width: 768px) 264px, 400px";
