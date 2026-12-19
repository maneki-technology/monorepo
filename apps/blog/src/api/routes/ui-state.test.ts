import { createClient, type Client } from "@libsql/client";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { applyMigrations } from "../db/migrate.js";

const holder = vi.hoisted(() => ({ db: null as unknown as Client }));
vi.mock("../db/client.js", () => ({ createDb: () => holder.db }));

const { default: app } = await import("../index.js");

const env = { DEV_AUTH_BYPASS: "1", TURSO_URL: "file:unused", TURSO_AUTH_TOKEN: "unused" };

const get = async (page: string) =>
  ((await (await app.request(`/api/ui-state/${page}`, {}, env)).json()) as { state: unknown }).state;
const put = (page: string, body: unknown) =>
  app.request(
    `/api/ui-state/${page}`,
    { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(body) },
    env,
  );

beforeEach(async () => {
  holder.db = createClient({ url: ":memory:" });
  await applyMigrations(holder.db);
});

describe("/api/ui-state/:page", () => {
  it("returns an empty state for a page with nothing saved", async () => {
    expect(await get("gallery")).toEqual({});
  });

  it("replaces the saved state on each save", async () => {
    await put("gallery", { tab: "photos", sort: "date" });
    expect((await put("gallery", { tab: "albums" })).status).toBe(200);
    expect(await get("gallery")).toEqual({ tab: "albums" });
  });

  it("keeps each page's state apart", async () => {
    await put("gallery", { tab: "albums" });
    await put("editor", { openTabs: ["a"] });
    expect(await get("gallery")).toEqual({ tab: "albums" });
    expect(await get("editor")).toEqual({ openTabs: ["a"] });
  });

  it("refuses a body that is not an object", async () => {
    expect((await put("gallery", "tab")).status).toBe(400);
    expect(await get("gallery")).toEqual({});
  });

  it("reads a stored state that is not valid JSON as empty", async () => {
    await holder.db.execute(
      "INSERT INTO ui_state (user_email, page, state) VALUES ('dev@localhost', 'gallery', 'not json')",
    );
    expect(await get("gallery")).toEqual({});
  });
});
