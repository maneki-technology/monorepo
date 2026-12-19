/**
 * Numbered schema migrations. Each runs once, in order, and `schema_migrations` records
 * it. A migration's statements and its record are one transaction, so a failed migration
 * leaves no half-applied change and runs again next time.
 * The list below is the order; a migration file never changes after it is merged.
 */

import type { Client } from "@libsql/client";
import * as baseline from "./migrations/0000_baseline.js";

export interface Migration {
  id: string;
  statements: string[];
}

export const MIGRATIONS: Migration[] = [{ id: "0000_baseline", ...baseline }];

/** Applies the migrations not yet recorded and returns their ids. Errors propagate. */
export async function applyMigrations(
  db: Client,
  { migrations = MIGRATIONS, log = () => {} }: { migrations?: Migration[]; log?: (line: string) => void } = {},
): Promise<string[]> {
  await db.execute(
    "CREATE TABLE IF NOT EXISTS schema_migrations (id TEXT PRIMARY KEY, applied_at TEXT NOT NULL DEFAULT (datetime('now')))",
  );
  const done = new Set((await db.execute("SELECT id FROM schema_migrations")).rows.map((r) => r.id as string));
  const applied: string[] = [];
  for (const { id, statements } of migrations) {
    if (done.has(id)) continue;
    log(`Applying ${id}...`);
    await db.batch([...statements, { sql: "INSERT INTO schema_migrations (id) VALUES (?)", args: [id] }], "write");
    applied.push(id);
  }
  log(applied.length ? `Applied ${applied.length} migration(s).` : "Schema up to date.");
  return applied;
}
