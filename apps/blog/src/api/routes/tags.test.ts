import { createClient, type Client, type InStatement } from "@libsql/client";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { applyMigrations } from "../db/migrate.js";

const holder = vi.hoisted(() => ({ db: null as unknown as Client }));
vi.mock("../db/client.js", () => ({ createDb: () => holder.db }));

const { default: app } = await import("../index.js");

const env = { DEV_AUTH_BYPASS: "1", TURSO_URL: "file:unused", TURSO_AUTH_TOKEN: "unused" };

/** Like Turso over HTTP: every execute() gets a fresh connection. */
async function connectionPerQuery(): Promise<Client> {
  const url = `file:${join(mkdtempSync(join(tmpdir(), "blog-db-")), "db.sqlite")}`;
  const setup = createClient({ url });
  await applyMigrations(setup);
  setup.close();
  return {
    execute: async (stmt: InStatement) => {
      const conn = createClient({ url });
      try {
        return await conn.execute(stmt);
      } finally {
        conn.close();
      }
    },
  } as unknown as Client;
}

beforeEach(async () => {
  holder.db = await connectionPerQuery();
});

describe("POST /api/tags", () => {
  it("answers with the new tag's id when each query has its own connection", async () => {
    await holder.db.execute({ sql: "INSERT INTO tags (name, slug) VALUES ('old', 'old')", args: [] });

    const res = await app.request(
      "/api/tags",
      { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name: "Đà Lạt" }) },
      env,
    );

    expect(res.status).toBe(201);
    const saved = await holder.db.execute("SELECT id FROM tags WHERE name = 'Đà Lạt'");
    expect(await res.json()).toEqual({ ok: true, id: saved.rows[0].id });
  });
});
