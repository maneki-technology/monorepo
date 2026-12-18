/**
 * Slug bookkeeping for posts: picking a free slug and moving the AI
 * conversations that are keyed by it.
 */

import type { Client, InStatement } from "@libsql/client";

/** `base` if no other post holds it, else the first free `base-2`, `base-3`, … */
export async function freePostSlug(db: Client, base: string, ownSlug?: string): Promise<string> {
  const result = await db.execute({
    sql: "SELECT slug FROM posts WHERE slug = ? OR slug GLOB ?",
    args: [base, `${base}-[0-9]*`],
  });
  const taken = new Set(result.rows.map((r) => r.slug as string));
  if (ownSlug) taken.delete(ownSlug);
  if (!taken.has(base)) return base;
  let n = 2;
  while (taken.has(`${base}-${n}`)) n++;
  return `${base}-${n}`;
}

/** Statements that move a post's review and brainstorm history from one slug to another. */
export function moveConversations(from: string, to: string): InStatement[] {
  return ["review_conversations", "brainstorm_conversations"].map((table) => ({
    sql: `UPDATE OR REPLACE ${table} SET slug = ? WHERE slug = ? AND type = 'post'`,
    args: [to, from],
  }));
}

/** Slug a soft-deleted post is parked under, so its old slug can be used again. */
export function deletedPostSlug(slug: string, now = Date.now()): string {
  return `${slug}__deleted_${now}`;
}
