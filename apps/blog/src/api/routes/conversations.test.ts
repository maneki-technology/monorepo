import { createClient, type Client } from "@libsql/client";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { applyMigrations } from "../db/migrate.js";

const holder = vi.hoisted(() => ({ db: null as unknown as Client }));
vi.mock("../db/client.js", () => ({ createDb: () => holder.db }));

const { default: app } = await import("../index.js");

const env = { DEV_AUTH_BYPASS: "1", TURSO_URL: "file:unused", TURSO_AUTH_TOKEN: "unused" };

function call(method: string, path: string, body?: unknown) {
  return app.request(
    `/api${path}`,
    {
      method,
      headers: body === undefined ? {} : { "content-type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    },
    env,
  );
}

const load = async (path: string) => (await call("GET", path)).json();
const messages = [
  { role: "user", content: "Review this" },
  { role: "assistant", content: "Looks good" },
];

beforeEach(async () => {
  holder.db = createClient({ url: ":memory:" });
  await applyMigrations(holder.db);
});

describe("/api/review-conversations", () => {
  it("returns the defaults when nothing is saved", async () => {
    expect(await load("/review-conversations/post/hello")).toEqual({ messages: [], audience: "general" });
  });

  it("saves and loads messages and audience, apart for posts and projects", async () => {
    await call("PUT", "/review-conversations/post/hello", { messages, audience: "developers" });

    expect(await load("/review-conversations/post/hello")).toEqual({ messages, audience: "developers" });
    expect(await load("/review-conversations/project/hello")).toEqual({ messages: [], audience: "general" });
  });

  it("replaces the saved chat on the next save", async () => {
    await call("PUT", "/review-conversations/post/hello", { messages });
    await call("PUT", "/review-conversations/post/hello", { messages: messages.slice(0, 1) });
    expect(await load("/review-conversations/post/hello")).toEqual({
      messages: messages.slice(0, 1),
      audience: "general",
    });
  });

  it("moves the chat to a new slug", async () => {
    await call("PUT", "/review-conversations/post/draft-1", { messages });
    await call("PATCH", "/review-conversations/post/draft-1/rename", { newSlug: "hello" });

    expect(await load("/review-conversations/post/hello")).toMatchObject({ messages });
    expect(await load("/review-conversations/post/draft-1")).toMatchObject({ messages: [] });
  });

  it("deletes the chat", async () => {
    await call("PUT", "/review-conversations/post/hello", { messages });
    await call("DELETE", "/review-conversations/post/hello");
    expect(await load("/review-conversations/post/hello")).toMatchObject({ messages: [] });
  });

  it("refuses a message with an unknown role or audience", async () => {
    const badRole = await call("PUT", "/review-conversations/post/hello", {
      messages: [{ role: "system", content: "x" }],
    });
    const badAudience = await call("PUT", "/review-conversations/post/hello", { messages, audience: "everyone" });

    expect([badRole.status, badAudience.status]).toEqual([400, 400]);
    expect(await load("/review-conversations/post/hello")).toMatchObject({ messages: [] });
  });
});

describe("/api/brainstorm-conversations", () => {
  it("saves focus and audience with the messages", async () => {
    expect(await load("/brainstorm-conversations/post/hello")).toEqual({
      messages: [],
      focus: "open",
      audience: "general",
    });

    await call("PUT", "/brainstorm-conversations/post/hello", { messages, focus: "hooks", audience: "lifestyle" });
    expect(await load("/brainstorm-conversations/post/hello")).toEqual({
      messages,
      focus: "hooks",
      audience: "lifestyle",
    });
  });
});
