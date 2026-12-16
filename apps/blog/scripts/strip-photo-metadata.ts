/**
 * Remove embedded camera metadata (EXIF, XMP, IPTC) from photo originals that are
 * already in R2. Each cleaned file goes under a new key; old files stay until --delete-old.
 *
 *   tsx scripts/strip-photo-metadata.ts                     dry run: lists what would change
 *   tsx scripts/strip-photo-metadata.ts --apply LOG         uploads cleaned copies, points the DB at them, records old → new in LOG
 *   tsx scripts/strip-photo-metadata.ts --rollback LOG      points the DB back at the old files
 *   tsx scripts/strip-photo-metadata.ts --delete-old LOG    deletes the old files and purges them from Cloudflare's cache
 *
 * Env: TURSO_URL, TURSO_AUTH_TOKEN. R2 writes use wrangler: CLOUDFLARE_API_TOKEN, CLOUDFLARE_ACCOUNT_ID.
 * Cache purge: CLOUDFLARE_ZONE_ID (otherwise the URLs to purge are printed).
 * --local-r2 sends R2 writes to wrangler's local storage, for trying it out.
 * In CI, the "Strip photo metadata" workflow runs it.
 */

import { execFile } from "node:child_process";
import { appendFileSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { createClient } from "@libsql/client";
import { jpegOrientation, stripJpegMetadata } from "../src/lib/jpeg-metadata.js";

const BUCKET = "maneki-blog-images";
const CACHE_CONTROL = "public, max-age=31536000, immutable";

interface LogEntry {
  id: number;
  oldKey: string;
  oldUrl: string;
  newKey: string;
  newUrl: string;
}

interface PhotoRow {
  id: number;
  title: string;
  status: string;
  r2_key: string;
  url: string;
}

const args = process.argv.slice(2);
const flagValue = (flag: string) => {
  const i = args.indexOf(flag);
  if (i === -1) return null;
  const value = args[i + 1];
  if (!value || value.startsWith("--")) throw new Error(`${flag} needs a log file path`);
  return value;
};
const applyLog = flagValue("--apply");
const rollbackLog = flagValue("--rollback");
const deleteLog = flagValue("--delete-old");
const localR2 = args.includes("--local-r2");
if ([applyLog, rollbackLog, deleteLog].filter(Boolean).length > 1) {
  throw new Error("use only one of --apply, --rollback, --delete-old");
}

const url = process.env.TURSO_URL;
if (!url) throw new Error("TURSO_URL must be set");
const db = createClient({ url, authToken: process.env.TURSO_AUTH_TOKEN || undefined });

const summary: string[] = [];
function out(line = "") {
  console.log(line);
  summary.push(line);
}
function flushSummary() {
  const file = process.env.GITHUB_STEP_SUMMARY;
  if (file) appendFileSync(file, summary.join("\n") + "\n");
}

const execFileAsync = promisify(execFile);
async function wrangler(...wranglerArgs: string[]) {
  await execFileAsync("npx", ["--no-install", "wrangler", ...wranglerArgs, localR2 ? "--local" : "--remote"], {
    maxBuffer: 16 * 1024 * 1024,
  });
}

async function download(src: string): Promise<Uint8Array> {
  if (!src.startsWith("https://")) throw new Error("not an https URL");
  const res = await fetch(src);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return new Uint8Array(await res.arrayBuffer());
}

function readLog(path: string): LogEntry[] {
  return JSON.parse(readFileSync(path, "utf8")) as LogEntry[];
}

/** Text columns that might embed a photo's URL directly. */
const TEXT_COLUMNS: [string, string][] = [
  ["posts", "body_md"],
  ["posts", "published_snapshot"],
  ["projects", "body_md"],
  ["projects", "published_snapshot"],
  ["projects", "image"],
  ["pages", "content"],
];

async function findReferences(needle: string): Promise<string[]> {
  const found: string[] = [];
  for (const [table, column] of TEXT_COLUMNS) {
    const { rows } = await db.execute({
      sql: `SELECT slug FROM ${table} WHERE instr(${column}, ?) > 0`,
      args: [needle],
    });
    for (const row of rows) found.push(`${table}/${row.slug as string}`);
  }
  return found;
}

async function plan() {
  const { rows } = await db.execute("SELECT id, title, status, r2_key, url FROM photos ORDER BY id");
  const photos = rows as unknown as PhotoRow[];
  const todo: { photo: PhotoRow; cleaned: Uint8Array; saved: number }[] = [];
  const manual: { photo: PhotoRow; reason: string }[] = [];
  let clean = 0;

  for (const photo of photos) {
    if (!photo.url.endsWith(photo.r2_key)) {
      manual.push({ photo, reason: "URL doesn't end with its R2 key" });
      continue;
    }
    let bytes: Uint8Array;
    try {
      bytes = await download(photo.url);
    } catch (err) {
      manual.push({ photo, reason: `download failed: ${(err as Error).message}` });
      continue;
    }
    if (bytes[0] !== 0xff || bytes[1] !== 0xd8) {
      manual.push({ photo, reason: "not a JPEG; re-upload it from admin" });
      continue;
    }
    if (jpegOrientation(bytes) !== 1) {
      manual.push({ photo, reason: "stored rotated (EXIF orientation); re-upload it from admin" });
      continue;
    }
    const cleaned = stripJpegMetadata(bytes);
    if (!cleaned) {
      manual.push({ photo, reason: "JPEG structure not recognised; re-upload it from admin" });
      continue;
    }
    if (cleaned.length === bytes.length) {
      clean++;
      continue;
    }
    todo.push({ photo, cleaned, saved: bytes.length - cleaned.length });
  }
  return { total: photos.length, clean, todo, manual };
}

async function reportPlan(p: Awaited<ReturnType<typeof plan>>) {
  out(`### Photo originals: ${p.total} checked`);
  out();
  out(`- Already without metadata: ${p.clean}`);
  out(`- To clean: ${p.todo.length}`);
  out(`- Need a manual re-upload: ${p.manual.length}`);
  out();
  if (p.todo.length > 0) {
    out("| id | status | title | removed | linked from |");
    out("| --- | --- | --- | --- | --- |");
    for (const { photo, saved } of p.todo) {
      const refs = [...(await findReferences(photo.url)), ...(await findReferences(photo.r2_key))];
      const linked = [...new Set(refs)].join(", ") || "-";
      out(`| ${photo.id} | ${photo.status} | ${photo.title || "-"} | ${(saved / 1024).toFixed(0)} KB | ${linked} |`);
    }
    out();
  }
  if (p.manual.length > 0) {
    out("| id | status | title | why it's skipped |");
    out("| --- | --- | --- | --- |");
    for (const { photo, reason } of p.manual)
      out(`| ${photo.id} | ${photo.status} | ${photo.title || "-"} | ${reason} |`);
    out();
  }
}

async function apply(logPath: string) {
  if (existsSync(logPath)) throw new Error(`${logPath} already exists; use a new path so earlier runs stay recorded`);
  const p = await plan();
  await reportPlan(p);
  const log: LogEntry[] = [];
  writeFileSync(logPath, "[]\n");
  const dir = mkdtempSync(join(tmpdir(), "strip-photo-"));
  const base = Date.now();
  try {
    for (const [i, { photo, cleaned }] of p.todo.entries()) {
      const name = photo.r2_key.replace(/^photos\/[^-]+-/, "");
      const newKey = `photos/${(base + i).toString(36)}-${name}`;
      const newUrl = photo.url.slice(0, -photo.r2_key.length) + newKey;
      const file = join(dir, String(photo.id));
      writeFileSync(file, cleaned);
      await wrangler(
        "r2",
        "object",
        "put",
        `${BUCKET}/${newKey}`,
        "--file",
        file,
        "--content-type",
        "image/jpeg",
        "--cache-control",
        CACHE_CONTROL,
      );
      if (!localR2) {
        const uploaded = await download(newUrl);
        if (uploaded.length !== cleaned.length)
          throw new Error(`photo ${photo.id}: ${newUrl} doesn't match the upload`);
      }
      const res = await db.execute({
        sql: "UPDATE photos SET url = ?, r2_key = ? WHERE id = ? AND r2_key = ?",
        args: [newUrl, newKey, photo.id, photo.r2_key],
      });
      if (res.rowsAffected !== 1) {
        out(`- Photo ${photo.id} changed during the run; left as is (new file ${newKey} is unused).`);
        continue;
      }
      log.push({ id: photo.id, oldKey: photo.r2_key, oldUrl: photo.url, newKey, newUrl });
      writeFileSync(logPath, JSON.stringify(log, null, 2) + "\n");
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  out(`Cleaned ${log.length} photos. Redeploy the site so pages use the new files.`);
}

async function rollback(logPath: string) {
  let restored = 0;
  for (const entry of readLog(logPath)) {
    const res = await db.execute({
      sql: "UPDATE photos SET url = ?, r2_key = ? WHERE id = ? AND r2_key = ?",
      args: [entry.oldUrl, entry.oldKey, entry.id, entry.newKey],
    });
    if (res.rowsAffected === 1) restored++;
    else out(`- Photo ${entry.id} no longer points at ${entry.newKey}; left as is.`);
  }
  out(`Pointed ${restored} photos back at their old files. Redeploy the site.`);
}

async function purge(urls: string[]) {
  const zone = process.env.CLOUDFLARE_ZONE_ID;
  const token = process.env.CLOUDFLARE_API_TOKEN;
  if (!zone || !token) {
    out("No CLOUDFLARE_ZONE_ID; purge these URLs in the Cloudflare dashboard (Caching → Custom purge):");
    for (const u of urls) out(`- ${u}`);
    return;
  }
  for (let i = 0; i < urls.length; i += 30) {
    const res = await fetch(`https://api.cloudflare.com/client/v4/zones/${zone}/purge_cache`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ files: urls.slice(i, i + 30) }),
    });
    const body = (await res.json().catch(() => ({}))) as { success?: boolean };
    if (!res.ok || !body.success) {
      out(`Cache purge failed (HTTP ${res.status}); purge these URLs in the Cloudflare dashboard:`);
      for (const u of urls.slice(i)) out(`- ${u}`);
      return;
    }
  }
  out(`Purged ${urls.length} old URLs from Cloudflare's cache.`);
}

async function deleteOld(logPath: string) {
  const deleted: string[] = [];
  for (const entry of readLog(logPath)) {
    const { rows } = await db.execute({ sql: "SELECT r2_key FROM photos WHERE id = ?", args: [entry.id] });
    if (rows.length > 0 && rows[0].r2_key !== entry.newKey) {
      out(`- Photo ${entry.id} doesn't point at ${entry.newKey} (rolled back?); old file kept.`);
      continue;
    }
    const users = await db.execute({ sql: "SELECT id FROM photos WHERE r2_key = ?", args: [entry.oldKey] });
    const refs = [...(await findReferences(entry.oldUrl)), ...(await findReferences(entry.oldKey))];
    if (users.rows.length > 0 || refs.length > 0) {
      out(`- ${entry.oldKey} is still used (${[...new Set(refs)].join(", ") || "photos"}); kept.`);
      continue;
    }
    await wrangler("r2", "object", "delete", `${BUCKET}/${entry.oldKey}`);
    deleted.push(entry.oldUrl);
  }
  out(`Deleted ${deleted.length} old files.`);
  if (deleted.length > 0 && !localR2) await purge(deleted);
}

try {
  if (applyLog) await apply(applyLog);
  else if (rollbackLog) await rollback(rollbackLog);
  else if (deleteLog) await deleteOld(deleteLog);
  else {
    await reportPlan(await plan());
    out("Dry run: nothing was written.");
  }
} finally {
  flushSummary();
}
