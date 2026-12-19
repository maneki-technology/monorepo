import { createClient, type Client } from "@libsql/client";
import { beforeEach, describe, expect, it } from "vitest";
import { applyMigrations, MIGRATIONS, type Migration } from "./migrate.js";
import { statements as baseline } from "./migrations/0000_baseline.js";

let db: Client;

beforeEach(() => {
  db = createClient({ url: ":memory:" });
});

const recorded = async () => (await db.execute("SELECT id FROM schema_migrations ORDER BY id")).rows.map((r) => r.id);
const tables = async () =>
  (await db.execute("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name")).rows.map((r) => r.name);

describe("applyMigrations", () => {
  it("builds a new database and records each migration", async () => {
    expect(await applyMigrations(db)).toEqual(MIGRATIONS.map((m) => m.id));
    expect(await recorded()).toEqual(MIGRATIONS.map((m) => m.id));
    expect(await tables()).toEqual(expect.arrayContaining(["posts", "photos", "pages", "deployments", "r2_trash"]));
  });

  it("does nothing the second time", async () => {
    await applyMigrations(db);
    expect(await applyMigrations(db)).toEqual([]);
  });

  it("only records the baseline on a database that already has the schema", async () => {
    for (const sql of baseline) await db.execute(sql);
    await db.execute("INSERT INTO pages (slug, title) VALUES ('about', 'About')");

    expect(await applyMigrations(db)).toEqual(["0000_baseline"]);
    expect((await db.execute("SELECT slug FROM pages")).rows.map((r) => r.slug)).toEqual(["about"]);
  });

  it("applies pending migrations in order, after the ones already recorded", async () => {
    const migrations: Migration[] = [
      { id: "0001_a", statements: ["CREATE TABLE a (x)"] },
      { id: "0002_b", statements: ["CREATE TABLE b (y)", "INSERT INTO b SELECT x FROM a"] },
    ];
    await applyMigrations(db, { migrations: migrations.slice(0, 1) });
    await db.execute("INSERT INTO a VALUES (1)");

    expect(await applyMigrations(db, { migrations })).toEqual(["0002_b"]);
    expect((await db.execute("SELECT y FROM b")).rows.map((r) => r.y)).toEqual([1]);
  });

  it("leaves nothing of a failed migration and stops there", async () => {
    const migrations: Migration[] = [
      { id: "0001_ok", statements: ["CREATE TABLE a (x)"] },
      { id: "0002_bad", statements: ["CREATE TABLE b (y)", "INSERT INTO missing VALUES (1)"] },
      { id: "0003_after", statements: ["CREATE TABLE c (z)"] },
    ];

    await expect(applyMigrations(db, { migrations })).rejects.toThrow();
    expect(await recorded()).toEqual(["0001_ok"]);
    expect(await tables()).toEqual(["a", "schema_migrations"]);
  });
});
