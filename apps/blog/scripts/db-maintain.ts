/**
 * Data upkeep that changes rows, not schema. Never runs on its own: start it
 * by hand, locally or from the "Blog DB maintenance" workflow.
 * - deletes review and brainstorm conversations idle for more than 30 days
 * - removes the leftover post_tags table and the tags only it used
 * Usage: TURSO_URL=... TURSO_AUTH_TOKEN=... npm run db:maintain
 */

import { createClient } from "@libsql/client";

const url = process.env.TURSO_URL;
const authToken = process.env.TURSO_AUTH_TOKEN;

if (!url) {
  console.error("Missing TURSO_URL env var");
  process.exit(1);
}

const db = createClient({ url, authToken: authToken || undefined });

await db.executeMultiple(`
  DELETE FROM review_conversations WHERE updated_at < datetime('now', '-30 days');
  DELETE FROM brainstorm_conversations WHERE updated_at < datetime('now', '-30 days');
`);
console.log("Cleaned up conversations older than 30 days.");

const leftover = await db.execute("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'post_tags'");
if (leftover.rows.length) {
  const [removed] = await db.batch(
    [
      `DELETE FROM tags
         WHERE id IN (SELECT tag_id FROM post_tags)
           AND id NOT IN (SELECT tag_id FROM photo_tags)`,
      "DROP TABLE post_tags",
    ],
    "write",
  );
  console.log(`Removed ${removed.rowsAffected} post-only tags and the post_tags table.`);
}

console.log("Done.");
