import { createClient, type Client, type InStatement, type TransactionMode } from "@libsql/client";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SCHEMA } from "../db/schema.js";

const holder = vi.hoisted(() => ({ db: null as unknown as Client }));
vi.mock("../db/client.js", () => ({ createDb: () => holder.db }));

const { default: app } = await import("../index.js");

const env = { DEV_AUTH_BYPASS: "1", TURSO_URL: "file:unused", TURSO_AUTH_TOKEN: "unused" };

function call(method: string, path: string, body?: unknown) {
  return app.request(
    `/api/photos${path === "/" ? "" : path}`,
    {
      method,
      headers: body === undefined ? {} : { "content-type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    },
    env,
  );
}

/** Like Turso over HTTP: every execute() and batch() gets a fresh connection. */
async function connectionPerQuery(): Promise<Client> {
  const url = `file:${join(mkdtempSync(join(tmpdir(), "blog-db-")), "db.sqlite")}`;
  const setup = createClient({ url });
  await setup.executeMultiple(SCHEMA);
  setup.close();
  async function run<T>(fn: (conn: Client) => Promise<T>): Promise<T> {
    const conn = createClient({ url });
    try {
      return await fn(conn);
    } finally {
      conn.close();
    }
  }
  return {
    execute: (stmt: InStatement) => run((conn) => conn.execute(stmt)),
    batch: (stmts: InStatement[], mode?: TransactionMode) => run((conn) => conn.batch(stmts, mode)),
  } as unknown as Client;
}

async function addTags(...names: string[]) {
  for (const name of names) {
    await holder.db.execute({ sql: "INSERT INTO tags (name, slug) VALUES (?, ?)", args: [name, name] });
  }
}

async function photoTags(photoId: number) {
  const result = await holder.db.execute({
    sql: "SELECT tag_id FROM photo_tags WHERE photo_id = ? ORDER BY tag_id",
    args: [photoId],
  });
  return result.rows.map((r) => r.tag_id as number);
}

async function photoCount() {
  const result = await holder.db.execute("SELECT COUNT(*) AS n FROM photos");
  return result.rows[0].n as number;
}

const newPhoto = { r2_key: "photos/a.jpg", url: "/api/images/photos/a.jpg", title: "A" };

beforeEach(async () => {
  holder.db = createClient({ url: ":memory:" });
  await holder.db.executeMultiple(SCHEMA);
});

describe("POST /api/photos", () => {
  it("attaches the chosen tags to the new photo when each query has its own connection", async () => {
    holder.db = await connectionPerQuery();
    await holder.db.execute({ sql: "INSERT INTO photos (r2_key, url) VALUES ('photos/old.jpg', '/old')", args: [] });
    await addTags("x", "y", "z");

    const res = await call("POST", "/", { ...newPhoto, tag_ids: [1, 2, 3] });

    expect(res.status).toBe(201);
    expect(await photoTags(2)).toEqual([1, 2, 3]);
  });

  it("saves no photo when its tags cannot be saved", async () => {
    await addTags("x", "y");
    await holder.db.execute(
      "CREATE TRIGGER fail BEFORE INSERT ON photo_tags WHEN NEW.tag_id = 2 BEGIN SELECT RAISE(ABORT, 'boom'); END",
    );

    const res = await call("POST", "/", { ...newPhoto, tag_ids: [1, 2] });

    expect(res.status).toBe(500);
    expect(await photoCount()).toBe(0);
  });
});

describe("PUT /api/photos/:id", () => {
  beforeEach(async () => {
    await addTags("x", "y", "z");
    const res = await call("POST", "/", { ...newPhoto, tag_ids: [1] });
    expect(res.status).toBe(201);
  });

  it("replaces the photo's tags", async () => {
    const res = await call("PUT", "/1", { title: "B", tag_ids: [2, 3] });

    expect(res.status).toBe(200);
    expect(await photoTags(1)).toEqual([2, 3]);
  });

  it("keeps the old tags and fields when the new tags cannot all be saved", async () => {
    await holder.db.execute(
      "CREATE TRIGGER fail BEFORE INSERT ON photo_tags WHEN NEW.tag_id = 3 BEGIN SELECT RAISE(ABORT, 'boom'); END",
    );

    const res = await call("PUT", "/1", { title: "B", tag_ids: [2, 3] });

    expect(res.status).toBe(500);
    expect(await photoTags(1)).toEqual([1]);
    const title = await holder.db.execute("SELECT title FROM photos WHERE id = 1");
    expect(title.rows[0].title).toBe("A");
  });
});
