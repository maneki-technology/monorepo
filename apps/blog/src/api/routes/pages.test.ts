import { createClient, type Client } from "@libsql/client";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { applyMigrations } from "../db/migrate.js";

const holder = vi.hoisted(() => ({ db: null as unknown as Client }));
vi.mock("../db/client.js", () => ({ createDb: () => holder.db }));

const { default: app } = await import("../index.js");

const env = { DEV_AUTH_BYPASS: "1", TURSO_URL: "file:unused", TURSO_AUTH_TOKEN: "unused" };

function call(method: string, path: string, body?: unknown) {
  return app.request(
    `/api/pages${path}`,
    {
      method,
      headers: body === undefined ? {} : { "content-type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    },
    env,
  );
}

type Page = { slug: string; title: string; content: string; status: string };

async function page(slug: string) {
  const res = await call("GET", `/${slug}`);
  return res.status === 200 ? ((await res.json()) as { page: Page }).page : null;
}

async function listSlugs(query = "") {
  const res = await call("GET", query);
  return ((await res.json()) as { pages: Page[] }).pages.map((p) => p.slug).sort();
}

beforeEach(async () => {
  holder.db = createClient({ url: ":memory:" });
  await applyMigrations(holder.db);
});

describe("POST /api/pages", () => {
  it("creates a draft page", async () => {
    const res = await call("POST", "", { slug: "about", title: "About", content: "# Hi" });
    expect(res.status).toBe(201);
    expect(await page("about")).toMatchObject({ slug: "about", title: "About", content: "# Hi", status: "draft" });
  });

  it("refuses a slug that is not lowercase kebab-case", async () => {
    const res = await call("POST", "", { slug: "About Me", title: "About" });
    expect(res.status).toBe(400);
    expect(await listSlugs()).toEqual([]);
  });
});

describe("GET /api/pages", () => {
  it("lists pages that are not deleted, or only those with the status asked for", async () => {
    await call("POST", "", { slug: "about", title: "About", status: "published" });
    await call("POST", "", { slug: "resume", title: "Resume" });
    await call("POST", "", { slug: "old", title: "Old" });
    await call("DELETE", "/old");

    expect(await listSlugs()).toEqual(["about", "resume"]);
    expect(await listSlugs("?status=published")).toEqual(["about"]);
  });

  it("returns 404 for a page that does not exist", async () => {
    expect((await call("GET", "/missing")).status).toBe(404);
  });
});

describe("PUT /api/pages/:slug", () => {
  it("updates only the fields sent", async () => {
    await call("POST", "", { slug: "about", title: "About", content: "old" });
    const res = await call("PUT", "/about", { content: "new", status: "published" });

    expect(res.status).toBe(200);
    expect(await page("about")).toMatchObject({ title: "About", content: "new", status: "published" });
  });

  it("moves the page to a new slug", async () => {
    await call("POST", "", { slug: "cv", title: "Resume" });
    const res = await call("PUT", "/cv", { new_slug: "resume" });

    expect(((await res.json()) as { page: Page }).page.slug).toBe("resume");
    expect(await page("cv")).toBeNull();
    expect(await page("resume")).toMatchObject({ title: "Resume" });
  });

  it("refuses an update with no fields", async () => {
    await call("POST", "", { slug: "about", title: "About" });
    expect((await call("PUT", "/about", {})).status).toBe(400);
  });
});

describe("DELETE /api/pages/:slug", () => {
  it("keeps the row and marks it deleted", async () => {
    await call("POST", "", { slug: "about", title: "About" });
    expect((await call("DELETE", "/about")).status).toBe(200);
    expect(await page("about")).toMatchObject({ status: "deleted" });
  });
});
