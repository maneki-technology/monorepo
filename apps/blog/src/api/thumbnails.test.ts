import { describe, it, expect } from "vitest";
import { putThumbnail, deleteThumbnail, safeStem } from "./thumbnails.js";

function fakeBucket() {
  const objects = new Map<string, string>();
  const deleted: string[] = [];
  const bucket = {
    async put(key: string, _body: ArrayBuffer, opts: R2PutOptions) {
      objects.set(key, (opts.httpMetadata as R2HTTPMetadata).contentType ?? "");
    },
    async delete(key: string) {
      deleted.push(key);
    },
  } as unknown as R2Bucket;
  return { bucket, objects, deleted };
}

const webp = (name: string) => new File(["x"], name, { type: "image/webp" });
const BASE = "https://img.example";

describe("putThumbnail", () => {
  it("stores a pair under one stem when both files share a type", async () => {
    const { bucket, objects } = fakeBucket();
    const out = await putThumbnail(bucket, BASE, "mabc-IMG_1", "mabc-IMG_1.webp", webp("a.webp"), webp("b.webp"));
    expect(out.url).toBe(`${BASE}/thumb/mabc-IMG_1-w800.webp`);
    expect(out.smallUrl).toBe(`${BASE}/thumb/mabc-IMG_1-w400.webp`);
    expect([...objects.keys()].sort()).toEqual(["thumb/mabc-IMG_1-w400.webp", "thumb/mabc-IMG_1-w800.webp"]);
  });

  it("stores a trio under the t3 stem when the 600px file is given too", async () => {
    const { bucket, objects } = fakeBucket();
    const out = await putThumbnail(bucket, BASE, "m", "m.webp", webp("a.webp"), webp("b.webp"), webp("c.webp"));
    expect(out.url).toBe(`${BASE}/thumb/m-t3-w800.webp`);
    expect(out.smallUrl).toBe(`${BASE}/thumb/m-t3-w400.webp`);
    expect([...objects.keys()].sort()).toEqual([
      "thumb/m-t3-w400.webp",
      "thumb/m-t3-w600.webp",
      "thumb/m-t3-w800.webp",
    ]);
  });

  it("stores the 1600px display file under the t4 stem with the trio", async () => {
    const { bucket, objects } = fakeBucket();
    const out = await putThumbnail(bucket, BASE, "m", "m.webp", webp("a"), webp("b"), webp("c"), webp("d"));
    expect(out.url).toBe(`${BASE}/thumb/m-t4-w800.webp`);
    expect([...objects.keys()].sort()).toEqual([
      "thumb/m-t4-w1600.webp",
      "thumb/m-t4-w400.webp",
      "thumb/m-t4-w600.webp",
      "thumb/m-t4-w800.webp",
    ]);
  });

  it("stores a trio when the display file has another type or comes without a 600px file", async () => {
    const { bucket, objects } = fakeBucket();
    const jpeg = new File(["x"], "d.jpg", { type: "image/jpeg" });
    const mixed = await putThumbnail(bucket, BASE, "q", "q.webp", webp("a"), webp("b"), webp("c"), jpeg);
    expect(mixed.url).toBe(`${BASE}/thumb/q-t3-w800.webp`);
    const noMedium = await putThumbnail(bucket, BASE, "r", "r.webp", webp("a"), webp("b"), undefined, webp("d"));
    expect(noMedium.url).toBe(`${BASE}/thumb/r-w800.webp`);
    expect([...objects.keys()].filter((k) => k.includes("1600"))).toEqual([]);
  });

  it("falls back to a pair when the 600px file has another type", async () => {
    const { bucket, objects } = fakeBucket();
    const jpeg = new File(["x"], "c.jpg", { type: "image/jpeg" });
    const out = await putThumbnail(bucket, BASE, "p", "p.webp", webp("a.webp"), webp("b.webp"), jpeg);
    expect(out.url).toBe(`${BASE}/thumb/p-w800.webp`);
    expect([...objects.keys()].sort()).toEqual(["thumb/p-w400.webp", "thumb/p-w800.webp"]);
  });

  it("stores only the 800px file, under the old name, without a usable sibling", async () => {
    const { bucket, objects } = fakeBucket();
    const jpeg = new File(["x"], "b.jpg", { type: "image/jpeg" });
    const mixed = await putThumbnail(bucket, BASE, "s", "s-old.webp", webp("a.webp"), jpeg);
    expect(mixed).toEqual({ key: "thumb/s-old.webp", url: `${BASE}/thumb/s-old.webp`, smallUrl: "" });
    const none = await putThumbnail(bucket, BASE, "t", "t-old.webp", webp("a.webp"), undefined);
    expect(none.smallUrl).toBe("");
    expect([...objects.keys()].sort()).toEqual(["thumb/s-old.webp", "thumb/t-old.webp"]);
  });
});

describe("deleteThumbnail", () => {
  it("removes both siblings of a trio", async () => {
    const { bucket, deleted } = fakeBucket();
    await deleteThumbnail(bucket, `${BASE}/thumb/s-t3-w800.webp`);
    expect(deleted.sort()).toEqual(["thumb/s-t3-w400.webp", "thumb/s-t3-w600.webp", "thumb/s-t3-w800.webp"]);
  });

  it("removes the display file of a t4 thumbnail too", async () => {
    const { bucket, deleted } = fakeBucket();
    await deleteThumbnail(bucket, `${BASE}/thumb/s-t4-w800.webp`);
    expect(deleted.sort()).toEqual([
      "thumb/s-t4-w1600.webp",
      "thumb/s-t4-w400.webp",
      "thumb/s-t4-w600.webp",
      "thumb/s-t4-w800.webp",
    ]);
  });

  it("removes the 400px sibling of a pair", async () => {
    const { bucket, deleted } = fakeBucket();
    await deleteThumbnail(bucket, `${BASE}/thumb/s-w800.webp`);
    expect(deleted.sort()).toEqual(["thumb/s-w400.webp", "thumb/s-w800.webp"]);
  });

  it("removes only the file itself for an old thumbnail", async () => {
    const { bucket, deleted } = fakeBucket();
    await deleteThumbnail(bucket, `${BASE}/thumb/mx-photo-30.jpg`);
    expect(deleted).toEqual(["thumb/mx-photo-30.jpg"]);
  });
});

describe("safeStem", () => {
  it("drops the extension and unsafe characters", () => {
    expect(safeStem("Photo 1.HEIC")).toBe("Photo_1");
    expect(safeStem(".jpg")).toBe("photo");
  });
});
