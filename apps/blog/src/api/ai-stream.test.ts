import { afterEach, describe, expect, it, vi } from "vitest";
import app from "./index.js";
import { AI_MODEL } from "./ai-stream.js";

const dbExecute = vi.hoisted(() => vi.fn());
vi.mock("./db/client.js", () => ({ createDb: () => ({ execute: dbExecute }) }));

const env = {
  DEV_AUTH_BYPASS: "1",
  TURSO_URL: "file:unused",
  TURSO_AUTH_TOKEN: "unused",
  ANTHROPIC_API_KEY: "test-key",
  AI_GATEWAY_URL: "https://gateway.test",
};

afterEach(() => {
  vi.unstubAllGlobals();
  dbExecute.mockReset();
});

function sse(...events: unknown[]) {
  const text = events.map((e) => `data: ${typeof e === "string" ? e : JSON.stringify(e)}\n\n`).join("");
  return new Response(text, { status: 200, headers: { "content-type": "text/event-stream" } });
}

const delta = (text: string) => ({ type: "content_block_delta", delta: { type: "text_delta", text } });

async function post(path: string, body: unknown) {
  const res = await app.request(
    path,
    { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) },
    env,
  );
  const lines = (await res.text()).split("\n").filter(Boolean);
  return { res, events: lines.map((l) => JSON.parse(l)) };
}

describe("AI streaming routes", () => {
  it.each([
    ["/api/review", { title: "T", content: "Draft" }],
    ["/api/brainstorm", { title: "T" }],
  ])("%s relays text deltas as NDJSON and ends with done", async (path, body) => {
    const fetchMock = vi.fn().mockResolvedValue(sse({ type: "message_start" }, delta("Hel"), delta("lo"), "[DONE]"));
    vi.stubGlobal("fetch", fetchMock);

    const { res, events } = await post(path, body);

    expect(res.headers.get("content-type")).toContain("text/event-stream");
    expect(events).toEqual([{ type: "content", data: "Hel" }, { type: "content", data: "lo" }, { type: "done" }]);
    expect(fetchMock.mock.calls[0][0]).toBe("https://gateway.test/anthropic/v1/messages");
    const sent = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(sent).toMatchObject({ model: AI_MODEL, stream: true });
    expect(sent.messages[0].role).toBe("user");
  });

  it("passes the gateway error through", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("overloaded", { status: 529 })));
    const { events } = await post("/api/review", { title: "T", content: "Draft" });
    expect(events).toEqual([{ type: "error", message: "529 overloaded" }]);
  });

  it("keeps each route's audience wording", async () => {
    const fetchMock = vi.fn().mockImplementation(async () => sse(delta("x")));
    vi.stubGlobal("fetch", fetchMock);
    await post("/api/review", { title: "T", content: "Draft", audience: "developers" });
    await post("/api/brainstorm", { title: "T", audience: "developers" });
    const first = (call: number) => JSON.parse(fetchMock.mock.calls[call][1].body).messages[0].content as string;
    expect(first(0)).toContain("The target audience is software developers");
    expect(first(1)).toContain("Target audience: software developers");
  });
});

describe("saved AI conversations", () => {
  it("returns defaults when nothing is saved", async () => {
    dbExecute.mockResolvedValue({ rows: [] });
    const review = await app.request("/api/review-conversations/post/a", {}, env);
    const brainstorm = await app.request("/api/brainstorm-conversations/post/a", {}, env);
    expect(await review.json()).toEqual({ messages: [], audience: "general" });
    expect(await brainstorm.json()).toEqual({ messages: [], focus: "open", audience: "general" });
  });

  it("upserts brainstorm settings into their own columns", async () => {
    dbExecute.mockResolvedValue({ rows: [] });
    const messages = [{ role: "user", content: "hi" }];
    const res = await app.request(
      "/api/brainstorm-conversations/project/a",
      {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ focus: "hooks", audience: "lifestyle", messages }),
      },
      env,
    );
    expect(res.status).toBe(200);
    const { sql, args } = dbExecute.mock.calls[0][0];
    expect(sql).toContain("INSERT INTO brainstorm_conversations (slug, type, focus, audience, messages, updated_at)");
    expect(sql).toContain("focus = excluded.focus, audience = excluded.audience");
    expect(args).toEqual(["a", "project", "hooks", "lifestyle", JSON.stringify(messages)]);
  });

  it("loads and renames review conversations in their own table", async () => {
    const saved = { messages: '[{"role":"user","content":"x"}]', audience: "developers" };
    dbExecute.mockResolvedValueOnce({ rows: [saved] });
    const res = await app.request("/api/review-conversations/post/a", {}, env);
    expect(await res.json()).toEqual({ messages: [{ role: "user", content: "x" }], audience: "developers" });
    expect(dbExecute.mock.calls[0][0].sql).toBe(
      "SELECT messages, audience FROM review_conversations WHERE slug = ? AND type = ?",
    );

    dbExecute.mockResolvedValueOnce({ rows: [] });
    await app.request(
      "/api/review-conversations/post/a/rename",
      { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ newSlug: "b" }) },
      env,
    );
    expect(dbExecute.mock.calls[1][0].sql).toContain("UPDATE review_conversations SET slug = ?");
    expect(dbExecute.mock.calls[1][0].args).toEqual(["b", "a", "post"]);
  });
});
