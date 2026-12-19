import { describe, expect, it, vi } from "vitest";
import app from "../index.js";

vi.mock("../db/client.js", () => ({ createDb: () => ({}) }));

type Stored = { body: ArrayBuffer; contentType: string; uploaded: Date };

function setup() {
  const objects = new Map<string, Stored>();
  const bucket = {
    put: vi.fn(async (key: string, body: ArrayBuffer, opts: { httpMetadata: { contentType: string } }) => {
      objects.set(key, { body, contentType: opts.httpMetadata.contentType, uploaded: new Date(0) });
    }),
    get: vi.fn(async (key: string) => {
      const o = objects.get(key);
      return o && { body: o.body, httpMetadata: { contentType: o.contentType }, httpEtag: `"${key}"` };
    }),
    list: vi.fn(async ({ prefix }: { prefix: string }) => ({
      objects: [...objects]
        .filter(([key]) => key.startsWith(prefix))
        .map(([key, o]) => ({
          key,
          size: o.body.byteLength,
          uploaded: o.uploaded,
          httpMetadata: { contentType: o.contentType },
        })),
    })),
    delete: vi.fn(async (key: string) => {
      objects.delete(key);
    }),
  };
  const env = {
    DEV_AUTH_BYPASS: "1",
    TURSO_URL: "file:unused",
    TURSO_AUTH_TOKEN: "unused",
    IMAGES_BUCKET: bucket,
    IMAGES_BASE_URL: "https://images.example",
  };
  const upload = (files: Record<string, File>, query = "") => {
    const form = new FormData();
    for (const [name, file] of Object.entries(files)) form.append(name, file);
    return app.request(`/api/images${query}`, { method: "POST", body: form }, env);
  };
  const request = (path: string, method = "GET") => app.request(`/api/images${path}`, { method }, env);
  return { objects, upload, request };
}

const png = (name: string, bytes = 4) => new File([new Uint8Array(bytes)], name, { type: "image/png" });
const webp = (name: string, bytes: number) => new File([new Uint8Array(bytes)], name, { type: "image/webp" });

describe("POST /api/images", () => {
  it("stores an editor image under a safe name", async () => {
    const { objects, upload } = setup();
    const res = await upload({ file: png("my photo (1).png") });

    expect(res.status).toBe(201);
    const { name, url } = (await res.json()) as { name: string; url: string };
    expect(name).toMatch(/^editor\/[a-z0-9]+-my_photo__1_\.png$/);
    expect(url).toBe(`https://images.example/${name}`);
    expect(objects.get(name)?.contentType).toBe("image/png");
  });

  it("stores the large and small thumbnails under one stem", async () => {
    const { objects, upload } = setup();
    const res = await upload({ file: webp("a.webp", 8), file_small: webp("a.webp", 2) }, "?prefix=thumb");

    expect(res.status).toBe(201);
    const { r2_key, small_url } = (await res.json()) as { r2_key: string; small_url: string };
    const smallKey = small_url.replace("https://images.example/", "");
    expect(r2_key).not.toBe(smallKey);
    expect(r2_key.replace(/-w\d+\.webp$/, "")).toBe(smallKey.replace(/-w\d+\.webp$/, ""));
    expect(objects.get(r2_key)?.body.byteLength).toBe(8);
    expect(objects.get(smallKey)?.body.byteLength).toBe(2);
  });

  it("refuses a missing file, an unsupported type and an unknown prefix", async () => {
    const { objects, upload } = setup();
    const missing = await upload({});
    const pdf = await upload({ file: new File(["x"], "a.pdf", { type: "application/pdf" }) });
    const prefix = await upload({ file: png("a.png") }, "?prefix=secrets");

    expect([missing.status, pdf.status, prefix.status]).toEqual([400, 400, 400]);
    expect(objects.size).toBe(0);
  });
});

describe("GET and DELETE /api/images", () => {
  it("serves a stored image with its type and a long cache", async () => {
    const { upload, request } = setup();
    const { name } = (await (await upload({ file: png("a.png") })).json()) as { name: string };
    const res = await request(`/${name}`);

    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("image/png");
    expect(res.headers.get("cache-control")).toContain("immutable");
  });

  it("returns 404 for an image that is not stored", async () => {
    expect((await setup().request("/editor/missing.png")).status).toBe(404);
  });

  it("lists editor images only", async () => {
    const { upload, request } = setup();
    await upload({ file: png("a.png") });
    await upload({ file: png("b.png") }, "?prefix=photos");
    const { images } = (await (await request("")).json()) as { images: { name: string }[] };

    expect(images.map((i) => i.name)).toEqual([expect.stringMatching(/^editor\//)]);
  });

  it("deletes an image", async () => {
    const { objects, upload, request } = setup();
    const { name } = (await (await upload({ file: png("a.png") })).json()) as { name: string };
    expect((await request(`/${name}`, "DELETE")).status).toBe(200);
    expect(objects.has(name)).toBe(false);
  });
});
