import { describe, it, expect } from "vitest";
import { Hono } from "hono";
import { zValidator } from "@hono/zod-validator";
import { z } from "zod";
import { responseErrorMessage } from "./response-error.js";

const app = new Hono()
  .post("/validated", zValidator("json", z.object({ title: z.string().min(1), width: z.number() })), (c) =>
    c.json({ ok: true }),
  )
  .post("/route-error", (c) => c.json({ error: "no file provided" }, 400))
  .post("/throws", () => {
    throw new Error("db down");
  });

function post(path: string, body?: unknown) {
  return app.request(path, {
    method: "POST",
    body: body === undefined ? undefined : JSON.stringify(body),
    headers: { "content-type": "application/json" },
  });
}

describe("responseErrorMessage", () => {
  it("uses the route's error string", async () => {
    expect(await responseErrorMessage(await post("/route-error"))).toBe("no file provided");
  });

  it("names the first zValidator issue and counts the rest", async () => {
    const res = await post("/validated", { title: "", width: "x" });
    expect(res.status).toBe(400);
    expect(await responseErrorMessage(res)).toBe("title: Too small: expected string to have >=1 characters (+1 more)");
  });

  it("falls back to the plain text of an unhandled error", async () => {
    expect(await responseErrorMessage(await post("/throws"))).toBe("Internal Server Error");
  });

  it("uses the status when the body is empty or an HTML page", async () => {
    expect(await responseErrorMessage(new Response("", { status: 502, statusText: "Bad Gateway" }))).toBe(
      "HTTP 502 Bad Gateway",
    );
    expect(await responseErrorMessage(new Response("<html><body>Oops</body></html>", { status: 503 }))).toBe(
      "HTTP 503",
    );
  });
});
