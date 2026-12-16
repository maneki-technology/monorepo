import { describe, expect, it } from "vitest";
import { findBreakingChanges } from "./migration-compat.js";

const diff = (...lines: string[]) =>
  ["--- a/scripts/migrate.ts", "+++ b/scripts/migrate.ts", "@@ -1,3 +1,4 @@", ...lines].join("\n");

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

  it("ignores removed and unchanged lines", () => {
    expect(findBreakingChanges(diff('-await db.execute("DROP TABLE posts");', "  DROP TABLE posts;"))).toEqual([]);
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
