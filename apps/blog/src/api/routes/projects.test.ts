import { createClient, type Client } from "@libsql/client";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { applyMigrations } from "../db/migrate.js";

const holder = vi.hoisted(() => ({ db: null as unknown as Client }));
vi.mock("../db/client.js", () => ({ createDb: () => holder.db }));

const { default: app } = await import("../index.js");

const env = { DEV_AUTH_BYPASS: "1", TURSO_URL: "file:unused", TURSO_AUTH_TOKEN: "unused" };

function call(method: string, path: string, body?: unknown) {
  return app.request(
    `/api/projects${path === "/" ? "" : path}`,
    {
      method,
      headers: body === undefined ? {} : { "content-type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    },
    env,
  );
}

async function addProject(slug: string, title = "Hello") {
  const res = await call("POST", "/", { title, slug });
  expect(res.status).toBe(201);
  return ((await res.json()) as { slug: string }).slug;
}

async function addConversations(slug: string) {
  for (const table of ["review_conversations", "brainstorm_conversations"]) {
    await holder.db.execute({
      sql: `INSERT INTO ${table} (slug, type, messages) VALUES (?, 'project', '["hi"]')`,
      args: [slug],
    });
  }
}

async function conversationSlugs() {
  const review = await holder.db.execute("SELECT slug FROM review_conversations WHERE type = 'project'");
  const brainstorm = await holder.db.execute("SELECT slug FROM brainstorm_conversations WHERE type = 'project'");
  return {
    review: review.rows.map((r) => r.slug as string),
    brainstorm: brainstorm.rows.map((r) => r.slug as string),
  };
}

beforeEach(async () => {
  holder.db = createClient({ url: ":memory:" });
  await applyMigrations(holder.db);
});

describe("PUT /api/projects/:slug/publish", () => {
  it("moves the AI conversations when a project- slug becomes a real one", async () => {
    await addProject("project-abc");
    await addConversations("project-abc");

    const res = await call("PUT", "/project-abc/publish", { title: "Trợ lý Đặt lịch" });
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ slug: "tro-ly-dat-lich" });
    expect(await conversationSlugs()).toEqual({ review: ["tro-ly-dat-lich"], brainstorm: ["tro-ly-dat-lich"] });
  });

  it("picks a free slug instead of failing when the title's slug is taken", async () => {
    await addProject("mau");
    await addProject("project-abc");

    const res = await call("PUT", "/project-abc/publish", { title: "Mau" });
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ slug: "mau-2" });
  });

  it("returns 404 for a project that does not exist", async () => {
    const res = await call("PUT", "/missing/publish", { title: "X" });
    expect(res.status).toBe(404);
  });

  it("stores a snapshot of the published values", async () => {
    await addProject("mau", "Mau");

    await call("PUT", "/mau/publish", { body_md: "body", description: "desc", tech: ["zig", "ios"] });

    const row = await holder.db.execute("SELECT published_snapshot FROM projects WHERE slug = 'mau'");
    expect(JSON.parse(row.rows[0].published_snapshot as string)).toEqual({
      title: "Mau",
      body_md: "body",
      description: "desc",
      tech: '["zig","ios"]',
    });
  });

  it("leaves the project unpublished when its snapshot cannot be saved", async () => {
    await addProject("mau", "Mau");
    await holder.db.execute(
      "CREATE TRIGGER fail BEFORE UPDATE OF published_snapshot ON projects BEGIN SELECT RAISE(ABORT, 'boom'); END",
    );

    const res = await call("PUT", "/mau/publish", { title: "Mau" });

    expect(res.status).toBe(500);
    const row = await holder.db.execute("SELECT status FROM projects WHERE slug = 'mau'");
    expect(row.rows[0].status).toBe("draft");
  });
});

describe("PUT /api/projects/reorder", () => {
  async function order() {
    const result = await holder.db.execute("SELECT slug FROM projects ORDER BY sort_order, slug");
    return result.rows.map((r) => r.slug as string);
  }

  beforeEach(async () => {
    for (const slug of ["a", "b", "c"]) await addProject(slug);
  });

  it("saves the new order", async () => {
    const res = await call("PUT", "/reorder", { slugs: ["c", "a", "b"] });

    expect(res.status).toBe(200);
    expect(await order()).toEqual(["c", "a", "b"]);
  });

  it("keeps the old order when one project cannot be moved", async () => {
    await call("PUT", "/reorder", { slugs: ["a", "b", "c"] });
    await holder.db.execute(
      "CREATE TRIGGER fail BEFORE UPDATE OF sort_order ON projects WHEN NEW.slug = 'b' BEGIN SELECT RAISE(ABORT, 'boom'); END",
    );

    const res = await call("PUT", "/reorder", { slugs: ["c", "b", "a"] });

    expect(res.status).toBe(500);
    expect(await order()).toEqual(["a", "b", "c"]);
  });
});

describe("POST /api/projects", () => {
  it("suffixes a slug that is already taken", async () => {
    await addProject("mau");
    expect(await addProject("mau")).toBe("mau-2");
  });
});

describe("PUT /api/projects/:slug", () => {
  it("renames, moves the conversations and returns the project", async () => {
    await addProject("old", "Old");
    await addConversations("old");

    const res = await call("PUT", "/old", { title: "New", new_slug: "new" });
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ slug: "new", project: { slug: "new", title: "New" } });
    expect(await conversationSlugs()).toEqual({ review: ["new"], brainstorm: ["new"] });
  });

  it("returns 404 for a project that does not exist", async () => {
    const res = await call("PUT", "/missing", { title: "X" });
    expect(res.status).toBe(404);
  });
});

describe("DELETE /api/projects", () => {
  it("frees the slug and keeps the history with the deleted project", async () => {
    await addProject("mau");
    await addConversations("mau");

    expect((await call("DELETE", "/mau")).status).toBe(200);
    expect(await addProject("mau")).toBe("mau");
    const { review } = await conversationSlugs();
    expect(review).toHaveLength(1);
    expect(review[0]).toMatch(/^mau__deleted_\d+$/);
  });

  it("frees every slug in a batch delete", async () => {
    await addProject("a");
    await addProject("b");

    const res = await call("POST", "/batch/delete", { slugs: ["a", "b"] });
    expect(res.status).toBe(200);
    expect(await addProject("a")).toBe("a");
    expect(await addProject("b")).toBe("b");
  });
});

describe("batch publish and unpublish", () => {
  it("snapshots what was published, so later edits show as unpublished", async () => {
    await addProject("a", "Alpha");
    await addProject("b", "Beta");

    expect((await call("POST", "/batch/publish", { slugs: ["a", "b"] })).status).toBe(200);
    const rows = await holder.db.execute("SELECT slug, status, published_snapshot FROM projects ORDER BY slug");
    expect(rows.rows.map((r) => r.status)).toEqual(["published", "published"]);
    expect(JSON.parse(rows.rows[0].published_snapshot as string)).toMatchObject({ title: "Alpha" });

    expect((await call("POST", "/batch/unpublish", { slugs: ["a"] })).status).toBe(200);
    const a = await holder.db.execute("SELECT status, published_snapshot FROM projects WHERE slug = 'a'");
    expect(a.rows[0]).toMatchObject({ status: "draft", published_snapshot: null });
  });
});

describe("PUT /api/projects/reorder", () => {
  it("is not taken for a project slug by the shared routes", async () => {
    await addProject("a");
    await addProject("b");

    expect((await call("PUT", "/reorder", { slugs: ["b", "a"] })).status).toBe(200);
    const rows = await holder.db.execute("SELECT slug FROM projects ORDER BY sort_order");
    expect(rows.rows.map((r) => r.slug)).toEqual(["b", "a"]);
  });
});
