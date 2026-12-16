import { afterEach, describe, expect, it, vi } from "vitest";
import app from "../index.js";

const dbExecute = vi.hoisted(() => vi.fn());
const dbBatch = vi.hoisted(() => vi.fn());
vi.mock("../db/client.js", () => ({ createDb: () => ({ execute: dbExecute, batch: dbBatch }) }));

function fakeBucket() {
  const objects = new Map<string, unknown>();
  const deleted: string[] = [];
  const bucket = {
    put: vi.fn(async (key: string, value: unknown) => {
      objects.set(key, value);
    }),
    delete: vi.fn(async (keys: string | string[]) => {
      for (const key of [keys].flat()) {
        deleted.push(key);
        objects.delete(key);
      }
    }),
  };
  return { bucket, objects, deleted };
}

const OLD_ROW = { r2_key: "photos/old-a.jpg", thumbnail_url: "/api/images/thumb/old-t3-w800.webp" };

function setup() {
  const { bucket, objects, deleted } = fakeBucket();
  const env = {
    DEV_AUTH_BYPASS: "1",
    TURSO_URL: "file:unused",
    TURSO_AUTH_TOKEN: "unused",
    IMAGES_BUCKET: bucket,
    IMAGES_BASE_URL: "/api/images",
  };
  dbExecute.mockImplementation(async (stmt: { sql: string } | string) => {
    const sql = typeof stmt === "string" ? stmt : stmt.sql;
    if (sql.startsWith("SELECT r2_key, thumbnail_url FROM photos WHERE id")) return { rows: [OLD_ROW] };
    return { rows: [] };
  });
  dbBatch.mockResolvedValue([]);
  return { env, bucket, objects, deleted };
}

const webp = (name: string) => new File([new Uint8Array([1, 2, 3])], name, { type: "image/webp" });

function form(parts: Record<string, string | File>) {
  const body = new FormData();
  for (const [k, v] of Object.entries(parts)) body.append(k, v);
  return body;
}

const reupload = (env: object, body: FormData) => app.request("/api/photos/7/reupload", { method: "POST", body }, env);

afterEach(() => {
  dbExecute.mockReset();
  dbBatch.mockReset();
});

describe("POST /api/photos/:id/reupload", () => {
  it("keeps the old files and queues them for deletion after the next deploy", async () => {
    const { env, objects, deleted } = setup();
    const res = await reupload(
      env,
      form({
        file: webp("new.webp"),
        thumbnail: webp("t.webp"),
        thumbnail_small: webp("s.webp"),
        thumbnail_medium: webp("m.webp"),
        width: "2400",
        height: "1600",
        thumbhash: "abc=",
        exif_json: JSON.stringify({ Make: "FUJIFILM" }),
      }),
    );

    expect(res.status).toBe(200);
    const data = (await res.json()) as Record<string, unknown>;
    expect(data).toMatchObject({ thumbhash: "abc=", width: 2400, height: 1600, exif_json: '{"Make":"FUJIFILM"}' });
    expect(deleted).toEqual([]);
    expect([...objects.keys()].filter((k) => k.startsWith("thumb/"))).toHaveLength(3);

    const [statements, mode] = dbBatch.mock.calls[0];
    expect(mode).toBe("write");
    expect(statements[0].sql).toContain("UPDATE photos SET");
    expect(statements[0].sql).toContain("exif_json = ?");
    expect(statements[0].args).toContain("abc=");
    const trashed = statements.slice(1).map((s: { args: string[] }) => s.args[0]);
    expect(trashed.sort()).toEqual([
      "photos/old-a.jpg",
      "thumb/old-t3-w400.webp",
      "thumb/old-t3-w600.webp",
      "thumb/old-t3-w800.webp",
    ]);
  });

  it("leaves EXIF alone when the new file has none", async () => {
    const { env } = setup();
    const res = await reupload(env, form({ file: webp("new.webp") }));
    expect(res.status).toBe(200);
    expect(dbBatch.mock.calls[0][0][0].sql).not.toContain("exif_json");
  });

  it("refuses a file type the image routes don't accept", async () => {
    const { env, bucket } = setup();
    const res = await reupload(env, form({ file: new File(["x"], "a.html", { type: "text/html" }) }));
    expect(res.status).toBe(400);
    expect(bucket.put).not.toHaveBeenCalled();
    expect(dbBatch).not.toHaveBeenCalled();
  });

  it("refuses EXIF that isn't a JSON object", async () => {
    const { env, bucket } = setup();
    const res = await reupload(env, form({ file: webp("new.webp"), exif_json: "[1]" }));
    expect(res.status).toBe(400);
    expect(bucket.put).not.toHaveBeenCalled();
  });

  it("removes the new files when storing them fails before the row changes", async () => {
    const { env, bucket, objects } = setup();
    bucket.put.mockImplementationOnce(async (key: string, value: unknown) => {
      objects.set(key, value);
    });
    bucket.put.mockRejectedValueOnce(new Error("R2 down"));
    const res = await reupload(env, form({ file: webp("new.webp"), thumbnail: webp("t.jpg") }));
    expect(res.status).toBe(500);
    expect(((await res.json()) as { error: string }).error).toContain("unchanged");
    expect(objects.size).toBe(0);
    expect(dbBatch).not.toHaveBeenCalled();
  });

  it("keeps the new files when the row write may have gone through", async () => {
    const { env, objects } = setup();
    dbBatch.mockRejectedValueOnce(new Error("connection reset"));
    const res = await reupload(env, form({ file: webp("new.webp") }));
    expect(res.status).toBe(500);
    expect(objects.size).toBe(1);
  });
});
