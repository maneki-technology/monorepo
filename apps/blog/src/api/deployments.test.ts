import { createClient, type Client } from "@libsql/client";
import { beforeEach, describe, expect, it } from "vitest";
import { applyMigrations } from "./db/migrate.js";
import { finishDeployStatements } from "./deployments.js";

let db: Client;

beforeEach(async () => {
  db = createClient({ url: ":memory:" });
  await applyMigrations(db);
});

const request = (id: string, createdAt: string, status = "building") =>
  db.execute({
    sql: "INSERT INTO deployments (id, triggered_by, status, created_at) VALUES (?, 'me', ?, ?)",
    args: [id, status, createdAt],
  });
const finish = (...args: Parameters<typeof finishDeployStatements>) =>
  db.batch(finishDeployStatements(...args), "write");
const statuses = async () =>
  Object.fromEntries(
    (await db.execute("SELECT id, status FROM deployments ORDER BY id")).rows.map((r) => [r.id, r.status]),
  );

describe("finishDeployStatements", () => {
  it("finishes the deploy the admin started", async () => {
    await request("gh-a", "2026-12-19 01:00:00");
    await finish("gh-a", "success", "2026-12-19 01:02:00");
    expect(await statuses()).toEqual({ "gh-a": "success" });
  });

  it("adds a row for a run that started from a push to main", async () => {
    await finish("gh-run-1", "failure", "");
    expect(await statuses()).toEqual({ "gh-run-1": "failure" });
  });

  it("gives its result to a waiting deploy whose queued run was replaced", async () => {
    await request("gh-replaced", "2026-12-19 01:00:00");
    await finish("gh-run-2", "success", "2026-12-19 01:05:00");
    expect(await statuses()).toEqual({ "gh-replaced": "success", "gh-run-2": "success" });
  });

  it("leaves a deploy requested after the build started waiting for its own run", async () => {
    await request("gh-later", "2026-12-19 01:06:00");
    await finish("gh-run-2", "success", "2026-12-19 01:05:00");
    expect(await statuses()).toEqual({ "gh-later": "building", "gh-run-2": "success" });
  });

  it("keeps the result of a deploy that already finished", async () => {
    await request("gh-old", "2026-12-19 00:00:00", "failure");
    await finish("gh-run-3", "success", "2026-12-19 01:05:00");
    expect(await statuses()).toEqual({ "gh-old": "failure", "gh-run-3": "success" });
  });

  it("changes only its own row when the build never started", async () => {
    await request("gh-waiting", "2026-12-19 01:00:00");
    await finish("gh-run-4", "failure", "");
    expect(await statuses()).toEqual({ "gh-run-4": "failure", "gh-waiting": "building" });
  });
});
