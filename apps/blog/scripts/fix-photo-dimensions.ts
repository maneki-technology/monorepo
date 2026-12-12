/**
 * Compare each photo's stored width/height with the real size of its file in R2,
 * and fix the ones that differ.
 *
 * Dry run (default): prints the mismatches and writes nothing.
 * --apply: also writes the new sizes to Turso.
 *
 * Run: TURSO_URL=... TURSO_AUTH_TOKEN=... tsx scripts/fix-photo-dimensions.ts [--apply]
 * In CI, the "Fix photo dimensions" workflow runs it; the table also goes to the job summary.
 */

import { appendFileSync } from "node:fs";
import { createClient } from "@libsql/client";
import { readImageSize, type ImageSize } from "../src/lib/image-size.js";

const apply = process.argv.includes("--apply");
const url = process.env.TURSO_URL;
if (!url) throw new Error("TURSO_URL must be set");
const db = createClient({ url, authToken: process.env.TURSO_AUTH_TOKEN || undefined });

/** Stop reading a file after this many bytes; the size is always in the first few KB. */
const MAX_HEADER_BYTES = 8 * 1024 * 1024;

interface PhotoRow {
  id: number;
  title: string;
  status: string;
  url: string;
  width: number;
  height: number;
}

/** Reads the file only until its header gives the size, then stops the download. */
async function fetchImageSize(src: string): Promise<ImageSize> {
  if (!src.startsWith("https://")) throw new Error("not an https URL");
  const res = await fetch(src);
  if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}`);
  const reader = res.body.getReader();
  let buffer = new Uint8Array(0);
  try {
    while (buffer.length < MAX_HEADER_BYTES) {
      const { done, value } = await reader.read();
      if (done) break;
      const next = new Uint8Array(buffer.length + value.length);
      next.set(buffer);
      next.set(value, buffer.length);
      buffer = next;
      const size = readImageSize(buffer);
      if (size === null) throw new Error("not a JPEG, PNG, WebP or GIF");
      if (size !== "need-more") return size;
    }
    throw new Error("no size in the file header");
  } finally {
    await reader.cancel().catch(() => {});
  }
}

const orientation = (w: number, h: number) => (w === h ? "square" : w > h ? "landscape" : "portrait");

const { rows } = await db.execute(
  "SELECT id, title, status, url, width, height FROM photos WHERE status != 'deleted' ORDER BY id",
);
const photos = rows as unknown as PhotoRow[];

const mismatches: { photo: PhotoRow; size: ImageSize }[] = [];
const failures: { photo: PhotoRow; reason: string }[] = [];
const queue = [...photos];
await Promise.all(
  Array.from({ length: 4 }, async () => {
    for (let photo = queue.shift(); photo; photo = queue.shift()) {
      try {
        const size = await fetchImageSize(photo.url);
        if (size.width !== photo.width || size.height !== photo.height) mismatches.push({ photo, size });
      } catch (err) {
        failures.push({ photo, reason: err instanceof Error ? err.message : String(err) });
      }
    }
  }),
);
mismatches.sort((a, b) => a.photo.id - b.photo.id);
failures.sort((a, b) => a.photo.id - b.photo.id);

const cell = (s: string) => s.replace(/\|/g, "\\|").replace(/\s+/g, " ").trim() || "(untitled)";
const lines = [
  `## Photo dimensions: ${apply ? "apply" : "dry run"}`,
  "",
  `Checked ${photos.length} photos. Size differs from the file: ${mismatches.length}. File could not be read: ${failures.length}.`,
  "",
];
if (mismatches.length) {
  lines.push("| id | title | status | stored | file | change |", "|---|---|---|---|---|---|");
  for (const { photo: p, size } of mismatches) {
    const before = orientation(p.width, p.height);
    const after = orientation(size.width, size.height);
    const change =
      p.width === 0 || p.height === 0 ? "was empty" : before === after ? "size only" : `${before} → ${after}`;
    lines.push(
      `| ${p.id} | ${cell(p.title)} | ${p.status} | ${p.width} × ${p.height} | ${size.width} × ${size.height} | ${change} |`,
    );
  }
  lines.push("");
}
if (failures.length) {
  lines.push("Not changed, could not read the file:", "");
  for (const { photo: p, reason } of failures) lines.push(`- ${p.id} ${p.title || "(untitled)"}: ${reason}`);
  lines.push("");
}

if (apply && mismatches.length) {
  // Guarded on the old values, so a photo edited since the check is left alone.
  const results = await db.batch(
    mismatches.map(({ photo: p, size }) => ({
      sql: "UPDATE photos SET width = ?, height = ?, updated_at = datetime('now') WHERE id = ? AND width = ? AND height = ?",
      args: [size.width, size.height, p.id, p.width, p.height],
    })),
    "write",
  );
  const updated = results.reduce((n, r) => n + r.rowsAffected, 0);
  lines.push(`Updated ${updated} of ${mismatches.length} photos. Deploy the blog to use the new sizes.`, "");
} else if (mismatches.length) {
  lines.push("Nothing was written. Run again with apply ticked to save the new sizes.", "");
}

const report = lines.join("\n");
console.log(report);
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, report + "\n");
