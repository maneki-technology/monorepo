import { smallThumbUrl, mediumThumbUrl } from "./thumb-variants.js";

/**
 * R2 keys written for one wizard upload: the photo itself and its thumbnail with
 * the siblings its name promises. Used to remove them when the photo can't be saved.
 */
export function uploadedKeys(photoKey: string, thumbUrl: string): string[] {
  const thumbKeys = thumbUrl
    ? [thumbUrl, smallThumbUrl(thumbUrl), mediumThumbUrl(thumbUrl)]
        .filter(Boolean)
        .map((url) => url.split("/").slice(-2).join("/"))
    : [];
  return [photoKey, ...thumbKeys].filter(Boolean);
}

/** `/api/images/<prefix>/<name>` for a prefixed key, or `/api/images/<name>` for a legacy one. */
export function imageDeletePath(key: string): string {
  return `/api/images/${key.split("/").map(encodeURIComponent).join("/")}`;
}
