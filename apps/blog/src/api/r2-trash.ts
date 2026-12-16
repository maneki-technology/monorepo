/**
 * R2 objects that a photo re-upload replaced. The live site keeps their URLs until
 * the next production deploy, so they wait in `r2_trash`:
 *   queued    by the re-upload route
 *   released  by scripts/record-deploy.ts after a deploy whose build started later
 *   deleted   here, a day after release (pages still open or cached keep working)
 */

import type { Client, InStatement } from "@libsql/client";
import type { Context } from "hono";
import type { Env } from "./index.js";
import { previewDb } from "./db/preview-db.js";
import { thumbnailKeys } from "./thumbnails.js";

/** Deletes per run; a request stays short even after many re-uploads. */
const PURGE_LIMIT = 100;

export function trashStatements(keys: string[]): InStatement[] {
  return [...new Set(keys.filter(Boolean))].map((key) => ({
    sql: "INSERT OR IGNORE INTO r2_trash (key) VALUES (?)",
    args: [key],
  }));
}

/** Keys any photo row still points at, whatever its status. */
async function keysInUse(db: Client): Promise<Set<string>> {
  const rows = (await db.execute("SELECT r2_key, thumbnail_url FROM photos")).rows;
  return new Set(rows.flatMap((r) => [r.r2_key as string, ...thumbnailKeys(r.thumbnail_url as string)]));
}

/** Delete released objects past their grace day. Returns how many were deleted from R2. */
export async function purgeReleased(db: Client, bucket: R2Bucket): Promise<number> {
  const due = await db.execute({
    sql: "SELECT key FROM r2_trash WHERE released_at IS NOT NULL AND released_at < datetime('now', '-1 day') LIMIT ?",
    args: [PURGE_LIMIT],
  });
  const keys = due.rows.map((r) => r.key as string);
  if (!keys.length) return 0;

  const inUse = await keysInUse(db);
  const doomed = keys.filter((k) => !inUse.has(k));
  if (doomed.length) await bucket.delete(doomed);
  await db.execute({
    sql: `DELETE FROM r2_trash WHERE key IN (${keys.map(() => "?").join(",")})`,
    args: keys,
  });
  return doomed.length;
}

/**
 * Run purgeReleased after the response. Never on a PR preview: its database is a
 * copy, but the bucket is production's.
 */
export function schedulePurge(c: Context<Env>): void {
  const bucket = c.env.IMAGES_BUCKET;
  if (previewDb || !bucket) return;
  const task = purgeReleased(c.get("db"), bucket).catch((err) => console.error("r2_trash purge failed", err));
  try {
    c.executionCtx.waitUntil(task);
  } catch {
    // No execution context outside Cloudflare (tests, local node); the task still runs.
  }
}
