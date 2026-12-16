/** Gallery thumbnails in R2, including the 400px, 600px and 1600px siblings (see lib/thumb-variants.ts). */

import { thumbVariantNames, smallThumbUrl, mediumThumbUrl, displayUrl } from "../lib/thumb-variants.js";

const PUT_OPTIONS = (type: string): R2PutOptions => ({
  httpMetadata: { contentType: type, cacheControl: "public, max-age=31536000, immutable" },
});

const EXT_BY_TYPE: Record<string, string> = { "image/webp": "webp", "image/jpeg": "jpg" };

/**
 * Store a thumbnail with its 400px sibling, its 600px one when given, and the 1600px
 * display file when given with the 600px one, when all share one type (WebP or JPEG).
 * Otherwise only the large file is stored, under `fallbackName`. Every object is written before the URL is returned, so a URL
 * always has the siblings its name promises.
 */
export async function putThumbnail(
  bucket: R2Bucket,
  baseUrl: string,
  stem: string,
  fallbackName: string,
  large: File,
  small: unknown,
  medium?: unknown,
  display?: unknown,
): Promise<{ key: string; url: string; smallUrl: string }> {
  const ext = EXT_BY_TYPE[large.type];
  if (small instanceof File && ext && small.type === large.type) {
    const withMedium = medium instanceof File && medium.type === large.type;
    const withDisplay = withMedium && display instanceof File && display.type === large.type;
    const names = thumbVariantNames(stem, ext, withMedium, withDisplay);
    const files: Array<[string, File]> = [
      [`thumb/${names.large}`, large],
      [`thumb/${names.small}`, small],
    ];
    if (withMedium && names.medium) files.push([`thumb/${names.medium}`, medium]);
    if (withDisplay && names.display) files.push([`thumb/${names.display}`, display]);
    await Promise.all(files.map(async ([key, f]) => bucket.put(key, await f.arrayBuffer(), PUT_OPTIONS(f.type))));
    const [largeKey, smallKey] = [files[0][0], files[1][0]];
    return { key: largeKey, url: `${baseUrl}/${largeKey}`, smallUrl: `${baseUrl}/${smallKey}` };
  }

  const key = `thumb/${fallbackName}`;
  await bucket.put(key, await large.arrayBuffer(), PUT_OPTIONS(large.type));
  return { key, url: `${baseUrl}/${key}`, smallUrl: "" };
}

/** Delete a thumbnail by its URL, plus the siblings it has. Errors are ignored. */
export async function deleteThumbnail(bucket: R2Bucket, thumbUrl: string): Promise<void> {
  const keys = [thumbUrl, smallThumbUrl(thumbUrl), mediumThumbUrl(thumbUrl), displayUrl(thumbUrl)]
    .filter(Boolean)
    .map((url) => url.split("/").slice(-2).join("/"));
  await Promise.all(keys.map((key) => bucket.delete(key).catch(() => undefined)));
}

/** "Photo 1.HEIC" → "Photo_1": safe for an R2 key, without the extension. */
export function safeStem(name: string): string {
  return (name.replace(/\.[^.]+$/, "") || "photo").replace(/[^\w.-]/g, "_");
}
