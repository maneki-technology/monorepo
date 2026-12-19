/**
 * Fails when a diff of the migrations folder breaks the code already deployed or edits a
 * migration that may already have run.
 * Usage: git diff origin/main...HEAD -- apps/blog/src/api/db/migrations | tsx scripts/check-migration-compat.ts
 */

import { readFileSync } from "node:fs";
import { ALLOW_MARKER, findBreakingChanges } from "../src/lib/migration-compat.js";

const found = findBreakingChanges(readFileSync(0, "utf8"));
for (const { line, reason } of found) {
  console.log(`::error file=apps/blog/src/api/db/migrations::Migration ${reason}: ${line}`);
}
if (found.length) {
  console.log(
    `Migrations must keep working with the code already deployed (see AGENTS.md, Database migrations). ` +
      `If this line is safe, mark it with "// ${ALLOW_MARKER} <why>".`,
  );
  process.exit(1);
}
console.log("Migrations stay backward compatible.");
