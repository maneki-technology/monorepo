import { createClient, type Client } from "@libsql/client";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { applyMigrations } from "./db/migrate.js";
import { purgeReleased, trashStatements } from "./r2-trash.js";

let db: Client;
const bucket = { delete: vi.fn(async (_keys: string[]) => undefined) };

beforeEach(async () => {
  db = createClient({ url: ":memory:" });
  await applyMigrations(db);
  bucket.delete.mockClear();
});

const trash = (keys: string[]) => db.batch(trashStatements(keys), "write");
const release = (when: string) =>
  db.execute({ sql: "UPDATE r2_trash SET released_at = datetime('now', ?)", args: [when] });
const remaining = async () =>
  (await db.execute("SELECT key FROM r2_trash ORDER BY key")).rows.map((r) => r.key as string);

describe("purgeReleased", () => {
  it("keeps files no deploy has released", async () => {
    await trash(["photos/a.jpg"]);
    expect(await purgeReleased(db, bucket as unknown as R2Bucket)).toBe(0);
    expect(bucket.delete).not.toHaveBeenCalled();
    expect(await remaining()).toEqual(["photos/a.jpg"]);
  });

  it("waits a day after release", async () => {
    await trash(["photos/a.jpg"]);
    await release("-2 hours");
    expect(await purgeReleased(db, bucket as unknown as R2Bucket)).toBe(0);
    expect(await remaining()).toEqual(["photos/a.jpg"]);
  });

  it("deletes released files after the grace day", async () => {
    await trash(["photos/a.jpg", "thumb/a-w800.webp", "thumb/a-w400.webp"]);
    await release("-25 hours");
    expect(await purgeReleased(db, bucket as unknown as R2Bucket)).toBe(3);
    expect(bucket.delete.mock.calls[0][0].sort()).toEqual(["photos/a.jpg", "thumb/a-w400.webp", "thumb/a-w800.webp"]);
    expect(await remaining()).toEqual([]);
  });

  it("never deletes a file a photo still points at", async () => {
    await db.execute({
      sql: "INSERT INTO photos (r2_key, url, thumbnail_url) VALUES (?, ?, ?)",
      args: ["photos/a.jpg", "/api/images/photos/a.jpg", "/api/images/thumb/a-w800.webp"],
    });
    await trash(["photos/a.jpg", "thumb/a-w400.webp", "photos/b.jpg"]);
    await release("-25 hours");
    expect(await purgeReleased(db, bucket as unknown as R2Bucket)).toBe(1);
    expect(bucket.delete.mock.calls[0][0]).toEqual(["photos/b.jpg"]);
    expect(await remaining()).toEqual([]);
  });
});
