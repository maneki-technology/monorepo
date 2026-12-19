import { describe, expect, it } from "vitest";
import { findBreakingChanges } from "./migration-compat.js";

const NEW_FILE = "src/api/db/migrations/0001_example.ts";
const diff = (...lines: string[]) => ["--- /dev/null", `+++ b/${NEW_FILE}`, "@@ -0,0 +1,4 @@", ...lines].join("\n");
const editDiff = (...lines: string[]) =>
  [
    "--- a/src/api/db/migrations/0000_baseline.ts",
    "+++ b/src/api/db/migrations/0000_baseline.ts",
    "@@ -1,3 +1,3 @@",
    ...lines,
  ].join("\n");

describe("findBreakingChanges", () => {
  it("allows additive changes", () => {
    expect(
      findBreakingChanges(
        diff(
          '+await db.execute("ALTER TABLE posts ADD COLUMN preview_token TEXT");',
          '+await db.execute("UPDATE posts SET preview_token = lower(hex(randomblob(16))) WHERE preview_token IS NULL");',
          '+await db.execute("CREATE UNIQUE INDEX IF NOT EXISTS idx ON posts(preview_token)");',
        ),
      ),
    ).toEqual([]);
  });

  it("flags drops, renames and deletes on added lines", () => {
    const found = findBreakingChanges(
      diff(
        '+await db.execute("ALTER TABLE posts DROP COLUMN tags");',
        '+await db.execute("drop table photos");',
        '+await db.execute("ALTER TABLE posts RENAME COLUMN tags TO labels");',
        '+await db.execute("ALTER TABLE posts RENAME TO articles");',
        '+await db.execute("DELETE FROM deployments");',
      ),
    );
    expect(found.map((f) => f.reason)).toEqual([
      "drops a column",
      "drops a table",
      "renames a table or column",
      "renames a table or column",
      "deletes rows",
    ]);
  });

  it("ignores unchanged lines", () => {
    expect(findBreakingChanges(diff("  DROP TABLE posts;", '+  "CREATE TABLE a (x)",'))).toEqual([]);
  });

  it("flags an edit to a migration file that already existed", () => {
    const found = findBreakingChanges(editDiff('-  "CREATE TABLE a (x)",', '+  "CREATE TABLE a (x, y)",'));
    expect(found).toEqual([
      {
        line: "src/api/db/migrations/0000_baseline.ts",
        reason: "edits a migration that may already have run; add a new one instead",
      },
    ]);
  });

  it("allows an edit to an existing migration that is marked", () => {
    expect(
      findBreakingChanges(editDiff("- * Old comment.", "+ * New comment. // migration-compat: comment only")),
    ).toEqual([]);
  });

  it("allows a line marked on itself or on the line above", () => {
    expect(
      findBreakingChanges(
        diff(
          "+// migration-compat: no deployed code reads photos.legacy since #600",
          '+await db.execute("ALTER TABLE photos DROP COLUMN legacy");',
          ' await db.execute("DELETE FROM tmp"); // migration-compat: scratch table',
          '+await db.execute("DELETE FROM tmp"); // migration-compat: scratch table',
        ),
      ),
    ).toEqual([]);
  });
});
