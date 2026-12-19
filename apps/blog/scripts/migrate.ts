/**
 * Applies pending schema migrations (src/api/db/migrate.ts) to the database at TURSO_URL.
 * Deploy Blog runs it before every production build, and on each PR's database copy.
 * Usage: TURSO_URL=... TURSO_AUTH_TOKEN=... npx tsx scripts/migrate.ts
 */

import { getDb } from "../plugins/db.js";
import { applyMigrations } from "../src/api/db/migrate.js";

await applyMigrations(getDb(), { log: console.log });
