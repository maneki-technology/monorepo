/**
 * Data upkeep that changes rows, not schema. Run by hand; deploys never run it.
 * - deletes review and brainstorm conversations idle for more than 30 days
 * - copies each post's JSON tags into tags / post_tags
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

// TTL cleanup: delete stale conversations older than 30 days
await db.executeMultiple(`
  DELETE FROM review_conversations WHERE updated_at < datetime('now', '-30 days');
  DELETE FROM brainstorm_conversations WHERE updated_at < datetime('now', '-30 days');
`);
console.log("Cleaned up conversations older than 30 days.");

// ─── Migrate posts JSON tags → post_tags junction table ───────────────────
console.log("Migrating post tags to junction table...");
const postsWithTags = await db.execute("SELECT id, tags FROM posts WHERE tags IS NOT NULL AND tags != '[]'");
let migratedCount = 0;
for (const row of postsWithTags.rows) {
  const postId = row.id as number;
  let tagNames: string[];
  try {
    tagNames = JSON.parse((row.tags as string) || "[]");
  } catch {
    continue;
  }
  for (const name of tagNames) {
    if (!name.trim()) continue;
    const slug = name
      .toLowerCase()
      .replace(/[^\w]+/g, "-")
      .replace(/(^-|-$)/g, "");
    await db.execute({
      sql: "INSERT OR IGNORE INTO tags (name, slug) VALUES (?, ?)",
      args: [name, slug],
    });
    const tagRow = await db.execute({ sql: "SELECT id FROM tags WHERE slug = ?", args: [slug] });
    if (!tagRow.rows.length) continue;
    const tagId = tagRow.rows[0].id as number;
    await db.execute({
      sql: "INSERT OR IGNORE INTO post_tags (post_id, tag_id) VALUES (?, ?)",
      args: [postId, tagId],
    });
    migratedCount++;
  }
}
console.log(`Migrated ${migratedCount} post↔tag associations.`);
console.log("Done.");
