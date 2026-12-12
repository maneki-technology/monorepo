/**
 * Storing and deleting gallery thumbnails in R2, including the 400px sibling.
 * Naming scheme and reasoning: src/lib/thumb-variants.ts.
 */

import { thumbVariantNames, smallThumbUrl } from "../lib/thumb-variants.js";

const PUT_OPTIONS = (type: string): R2PutOptions => ({
  httpMetadata: { contentType: type, cacheControl: "public, max-age=31536000, immutable" },
});

const EXT_BY_TYPE: Record<string, string> = { "image/webp": "webp", "image/jpeg": "jpg" };

/**
 * Store a thumbnail, and its 400px sibling when one is given.
 *
 * The pair is written only when both files exist and share a type we can name
 * (WebP or JPEG), because the 400px URL is derived from the 800px one by file name.
 * Otherwise the 800px file is stored under `fallbackName`, exactly as before this
 * change, and pages simply show it without a srcset.
 *
 * Both files are written before the URL is returned, so a URL ending in `-w800.*`
 * always has its `-w400.*` sibling in the bucket.
 */
export async function putThumbnail(
  bucket: R2Bucket,
  baseUrl: string,
  stem: string,
  fallbackName: string,
  large: File,
  small: unknown,
): Promise<{ key: string; url: string; smallUrl: string }> {
  const ext = EXT_BY_TYPE[large.type];
  if (small instanceof File && ext && small.type === large.type) {
    const names = thumbVariantNames(stem, ext);
    const largeKey = `thumb/${names.large}`;
    const smallKey = `thumb/${names.small}`;
    await Promise.all([
      bucket.put(largeKey, await large.arrayBuffer(), PUT_OPTIONS(large.type)),
      bucket.put(smallKey, await small.arrayBuffer(), PUT_OPTIONS(small.type)),
    ]);
    return { key: largeKey, url: `${baseUrl}/${largeKey}`, smallUrl: `${baseUrl}/${smallKey}` };
  }

  const key = `thumb/${fallbackName}`;
  await bucket.put(key, await large.arrayBuffer(), PUT_OPTIONS(large.type));
  return { key, url: `${baseUrl}/${key}`, smallUrl: "" };
}

/** Delete a thumbnail by its URL, plus its 400px sibling if it has one. Errors are ignored. */
export async function deleteThumbnail(bucket: R2Bucket, thumbUrl: string): Promise<void> {
  const keys = [thumbUrl, smallThumbUrl(thumbUrl)].filter(Boolean).map((url) => url.split("/").slice(-2).join("/"));
  await Promise.all(keys.map((key) => bucket.delete(key).catch(() => undefined)));
}

/** "Photo 1.HEIC" → "Photo_1": safe for an R2 key, without the extension. */
export function safeStem(name: string): string {
  return (name.replace(/\.[^.]+$/, "") || "photo").replace(/[^\w.-]/g, "_");
}
