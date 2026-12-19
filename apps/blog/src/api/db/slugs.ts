/**
 * Slug bookkeeping for posts and projects: picking a free slug and moving
 * the AI conversations that are keyed by it.
 */

import type { Client, InStatement } from "@libsql/client";

export type SlugKind = "post" | "project";

export const TABLES = { post: "posts", project: "projects" } as const satisfies Record<SlugKind, string>;

/** `base` if no other row of this kind holds it, else the first free `base-2`, `base-3`, … */
export async function freeSlug(db: Client, kind: SlugKind, base: string, ownSlug?: string): Promise<string> {
  const result = await db.execute({
    sql: `SELECT slug FROM ${TABLES[kind]} WHERE slug = ? OR slug GLOB ?`,
    args: [base, `${base}-[0-9]*`],
  });
  const taken = new Set(result.rows.map((r) => r.slug as string));
  if (ownSlug) taken.delete(ownSlug);
  if (!taken.has(base)) return base;
  let n = 2;
  while (taken.has(`${base}-${n}`)) n++;
  return `${base}-${n}`;
}

/** Statements that move the review and brainstorm history from one slug to another. */
export function moveConversations(kind: SlugKind, from: string, to: string): InStatement[] {
  return ["review_conversations", "brainstorm_conversations"].map((table) => ({
    sql: `UPDATE OR REPLACE ${table} SET slug = ? WHERE slug = ? AND type = ?`,
    args: [to, from, kind],
  }));
}

/** Slug a soft-deleted row is parked under, so its old slug can be used again. */
export function deletedSlug(slug: string, now = Date.now()): string {
  return `${slug}__deleted_${now}`;
}
