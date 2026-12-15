/**
 * Resized WebP copies of project cover images, made at build time.
 *
 * Covers are editor uploads stored in R2 at full screenshot size, but cards
 * show them at about 360px. The copies are cached on disk so the prerender
 * step, which runs in a separate Vite server after the build, gets the same
 * URLs without fetching again.
 */

import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";

export const COVER_WIDTHS = [480, 960, 1440];
export const COVER_URL_PREFIX = "/assets/projects/";
export const COVER_CACHE_DIR = path.resolve(process.cwd(), "node_modules/.cache/blog-project-covers");

export interface CoverVariant {
  width: number;
  fileName: string;
}

interface CacheRecord {
  source: string;
  variants: CoverVariant[] | null;
}

function cacheKey(url: string): string {
  return createHash("sha256").update(url).digest("hex").slice(0, 12);
}

/**
 * Variants for a cover image, read from the cache when present. Returns null
 * when the image can't be fetched or decoded; callers then keep the original URL.
 * `fetchMissing: false` only reads the cache (dev server and prerender).
 */
export async function coverVariants(url: string, fetchMissing: boolean): Promise<CoverVariant[] | null> {
  if (!/^https?:\/\//.test(url)) return null;

  const key = cacheKey(url);
  const recordPath = path.join(COVER_CACHE_DIR, `${key}.json`);
  if (fs.existsSync(recordPath)) {
    const record = JSON.parse(fs.readFileSync(recordPath, "utf-8")) as CacheRecord;
    const complete = record.variants?.every((v) => fs.existsSync(path.join(COVER_CACHE_DIR, v.fileName)));
    if (complete) return record.variants;
    if (record.variants === null && !fetchMissing) return null;
  }
  if (!fetchMissing) return null;

  let variants: CoverVariant[] | null;
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(30_000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const input = Buffer.from(await res.arrayBuffer());
    const { width: sourceWidth = 0 } = await sharp(input).metadata();
    if (!sourceWidth) throw new Error("unknown width");

    const widths = [...new Set(COVER_WIDTHS.map((w) => Math.min(w, sourceWidth)))];
    fs.mkdirSync(COVER_CACHE_DIR, { recursive: true });
    const made: CoverVariant[] = [];
    for (const width of widths) {
      const fileName = `${key}-w${width}.webp`;
      await sharp(input)
        .resize({ width, withoutEnlargement: true })
        .webp({ quality: 82 })
        .toFile(path.join(COVER_CACHE_DIR, fileName));
      made.push({ width, fileName });
    }
    variants = made;
  } catch (err) {
    console.warn(`[project-covers] Keeping original for ${url}: ${(err as Error).message}`);
    variants = null;
  }

  fs.mkdirSync(COVER_CACHE_DIR, { recursive: true });
  const record: CacheRecord = { source: url, variants };
  fs.writeFileSync(recordPath, JSON.stringify(record));
  return variants;
}

/** `src` and `srcset` for a cover, using the middle width as the fallback `src`. */
export function coverAttributes(variants: CoverVariant[]): { src: string; srcset: string } {
  const fallback = variants[Math.min(1, variants.length - 1)];
  return {
    src: `${COVER_URL_PREFIX}${fallback.fileName}`,
    srcset: variants.map((v) => `${COVER_URL_PREFIX}${v.fileName} ${v.width}w`).join(", "),
  };
}
