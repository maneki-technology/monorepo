import { createClient, type Client } from "@libsql/client";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { applyMigrations } from "../db/migrate.js";

const holder = vi.hoisted(() => ({ db: null as unknown as Client }));
vi.mock("../db/client.js", () => ({ createDb: () => holder.db }));

const { default: app } = await import("../index.js");

const env = { DEV_AUTH_BYPASS: "1", TURSO_URL: "file:unused", TURSO_AUTH_TOKEN: "unused" };

async function photoAlbums() {
  const result = await holder.db.execute("SELECT album_id FROM photos ORDER BY id");
  return result.rows.map((r) => r.album_id);
}

beforeEach(async () => {
  holder.db = createClient({ url: ":memory:" });
  await applyMigrations(holder.db);
  await holder.db.executeMultiple(`
    INSERT INTO albums (slug, title) VALUES ('trip', 'Trip');
    INSERT INTO photos (r2_key, url, album_id) VALUES ('photos/a.jpg', '/a', 1), ('photos/b.jpg', '/b', 1);
  `);
});

describe("DELETE /api/albums/:slug", () => {
  it("unlinks the album's photos and soft-deletes it", async () => {
    const res = await app.request("/api/albums/trip", { method: "DELETE" }, env);

    expect(res.status).toBe(200);
    expect(await photoAlbums()).toEqual([null, null]);
    const album = await holder.db.execute("SELECT slug, status FROM albums WHERE id = 1");
    expect(album.rows[0].status).toBe("deleted");
    expect(album.rows[0].slug).toMatch(/^trip__deleted_\d+$/);
  });

  it("keeps the photos in the album when the album cannot be deleted", async () => {
    await holder.db.execute(
      "CREATE TRIGGER fail BEFORE UPDATE OF status ON albums BEGIN SELECT RAISE(ABORT, 'boom'); END",
    );

    const res = await app.request("/api/albums/trip", { method: "DELETE" }, env);

    expect(res.status).toBe(500);
    expect(await photoAlbums()).toEqual([1, 1]);
  });
});
