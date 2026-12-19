import { createClient, type Client } from "@libsql/client";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { applyMigrations } from "../db/migrate.js";

const holder = vi.hoisted(() => ({ db: null as unknown as Client }));
vi.mock("../db/client.js", () => ({ createDb: () => holder.db }));

const { default: app } = await import("../index.js");

const env = { DEV_AUTH_BYPASS: "1", TURSO_URL: "file:unused", TURSO_AUTH_TOKEN: "unused" };

function call(method: string, path: string, body?: unknown) {
  return app.request(
    `/api/posts${path === "/" ? "" : path}`,
    {
      method,
      headers: body === undefined ? {} : { "content-type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    },
    env,
  );
}

async function addPost(slug: string, title = "Hello", status = "draft") {
  const res = await call("POST", "/", { title, slug, body_md: "x", status });
  expect(res.status).toBe(201);
  return ((await res.json()) as { slug: string }).slug;
}

async function addConversations(slug: string) {
  await holder.db.execute({
    sql: "INSERT INTO review_conversations (slug, type, messages) VALUES (?, 'post', '[\"review\"]')",
    args: [slug],
  });
  await holder.db.execute({
    sql: "INSERT INTO brainstorm_conversations (slug, type, messages) VALUES (?, 'post', '[\"brainstorm\"]')",
    args: [slug],
  });
}

async function conversationSlugs() {
  const review = await holder.db.execute("SELECT slug FROM review_conversations WHERE type = 'post'");
  const brainstorm = await holder.db.execute("SELECT slug FROM brainstorm_conversations WHERE type = 'post'");
  return {
    review: review.rows.map((r) => r.slug as string),
    brainstorm: brainstorm.rows.map((r) => r.slug as string),
  };
}

beforeEach(async () => {
  holder.db = createClient({ url: ":memory:" });
  await applyMigrations(holder.db);
});

describe("PUT /api/posts/:slug/publish", () => {
  it("moves the AI conversations when a draft- slug becomes a real one", async () => {
    await addPost("draft-abc");
    await addConversations("draft-abc");

    const res = await call("PUT", "/draft-abc/publish", { title: "My Post", date: "2026-12-17" });

    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ slug: "2026-12-17-my-post" });
    expect(await conversationSlugs()).toEqual({ review: ["2026-12-17-my-post"], brainstorm: ["2026-12-17-my-post"] });
  });

  it("picks a free slug when another post already has the title's slug", async () => {
    await addPost("2026-12-17-my-post", "My Post", "published");
    await addPost("draft-abc");

    const res = await call("PUT", "/draft-abc/publish", { title: "My Post", date: "2026-12-17" });

    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ slug: "2026-12-17-my-post-2" });
  });

  it("transliterates a Vietnamese title into the slug", async () => {
    await addPost("draft-abc");

    const res = await call("PUT", "/draft-abc/publish", { title: "Đà Lạt mùa đông", date: "2026-12-17" });

    expect(await res.json()).toMatchObject({ slug: "2026-12-17-da-lat-mua-dong" });
  });

  it("keeps the draft- slug when the title has no letters to slug", async () => {
    await addPost("draft-abc");

    const res = await call("PUT", "/draft-abc/publish", { title: "!!!" });

    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ slug: "draft-abc" });
  });

  it("returns 404 for a missing post", async () => {
    const res = await call("PUT", "/nope/publish", { title: "x" });
    expect(res.status).toBe(404);
  });
});

describe("PUT /api/posts/:slug/publish snapshot", () => {
  it("stores a snapshot of the published values", async () => {
    await addPost("hello");

    await call("PUT", "/hello/publish", { excerpt: "short", tags: ["zig"], date: "2026-12-18" });

    const row = await holder.db.execute("SELECT published_snapshot FROM posts WHERE slug = 'hello'");
    expect(JSON.parse(row.rows[0].published_snapshot as string)).toEqual({
      title: "Hello",
      body_md: "x",
      excerpt: "short",
      tags: '["zig"]',
      date: "2026-12-18",
    });
  });

  it("leaves the post unpublished when its snapshot cannot be saved", async () => {
    await addPost("hello");
    await holder.db.execute(
      "CREATE TRIGGER fail BEFORE UPDATE OF published_snapshot ON posts BEGIN SELECT RAISE(ABORT, 'boom'); END",
    );

    const res = await call("PUT", "/hello/publish", { title: "Hello" });

    expect(res.status).toBe(500);
    const row = await holder.db.execute("SELECT status FROM posts WHERE slug = 'hello'");
    expect(row.rows[0].status).toBe("draft");
  });
});

describe("POST /api/posts", () => {
  it("appends a number instead of failing on a taken slug", async () => {
    await addPost("hello");
    expect(await addPost("hello")).toBe("hello-2");
    expect(await addPost("hello")).toBe("hello-3");
  });
});

describe("PUT /api/posts/:slug", () => {
  it("renames into a free slug and carries the conversations along", async () => {
    await addPost("taken");
    await addPost("mine");
    await addConversations("mine");

    const res = await call("PUT", "/mine", { new_slug: "taken" });

    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ slug: "taken-2" });
    expect(await conversationSlugs()).toEqual({ review: ["taken-2"], brainstorm: ["taken-2"] });
  });

  it("keeps its own slug when the requested one maps back to it", async () => {
    await addPost("a");
    await addPost("a");

    const res = await call("PUT", "/a-2", { title: "Changed", new_slug: "a" });

    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ slug: "a-2", post: { title: "Changed" } });
  });

  it("returns 404 instead of throwing for a missing post", async () => {
    const res = await call("PUT", "/nope", { title: "x" });
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: "not found" });
  });
});

describe("DELETE /api/posts/:slug", () => {
  it("frees the slug for a new post and keeps the history with the deleted one", async () => {
    await addPost("hello");
    await addConversations("hello");

    expect((await call("DELETE", "/hello")).status).toBe(200);

    expect(await addPost("hello")).toBe("hello");
    const { review } = await conversationSlugs();
    expect(review).toHaveLength(1);
    expect(review[0]).toMatch(/^hello__deleted_\d+$/);
  });

  it("frees every slug in a batch delete", async () => {
    await addPost("a");
    await addPost("b");

    const res = await call("POST", "/batch/delete", { slugs: ["a", "b"] });

    expect(res.status).toBe(200);
    expect(await addPost("a")).toBe("a");
    expect(await addPost("b")).toBe("b");
  });
});

describe("error handler", () => {
  it("answers a unique clash as JSON 409", async () => {
    await addPost("a");
    await addPost("b");
    // Simulates a race: another request took the slug between the check and the write.
    await holder.db.execute(
      "CREATE TRIGGER grab BEFORE UPDATE OF slug ON posts BEGIN INSERT INTO posts (slug, title, body_md) VALUES (NEW.slug, 't', 'x'); END",
    );

    const res = await call("PUT", "/a", { new_slug: "c" });

    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: "already exists" });
  });
});

describe("batch publish", () => {
  it("snapshots what was published, so later edits show as unpublished", async () => {
    await addPost("a", "Alpha");

    expect((await call("POST", "/batch/publish", { slugs: ["a"] })).status).toBe(200);
    const row = await holder.db.execute("SELECT status, published_snapshot FROM posts WHERE slug = 'a'");
    expect(row.rows[0].status).toBe("published");
    expect(JSON.parse(row.rows[0].published_snapshot as string)).toMatchObject({ title: "Alpha", body_md: "x" });
  });
});

describe("GET /api/posts/:slug", () => {
  it("returns the post with its tags parsed, or 404", async () => {
    await addPost("a");
    const res = await call("GET", "/a");
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ post: { slug: "a", tags: [] } });
    expect((await call("GET", "/missing")).status).toBe(404);
  });
});
