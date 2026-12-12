import { describe, it, expect, vi } from "vitest";
import {
  describeRegenFailure,
  fetchOriginal,
  originalUrl,
  regenerateThumbnail,
  summarizeRegenFailures,
  ThumbnailRegenError,
} from "./thumbnail-regen.js";

const photo = { id: 19, url: "https://images.example.com/photos/abc.jpg", r2_key: "photos/abc.jpg" };
const sameOrigin = "/api/images/photos/abc.jpg";
const encode = async (file: File) => ({
  thumb: new File([file], "thumb.webp", { type: "image/webp" }),
  small: new File([file], "thumb-400.webp", { type: "image/webp" }),
});
const ok = () => Promise.resolve(new Response(null, { status: 200 }));

/** A fetch stand-in that answers the original download and the thumbnail upload. */
function fakeFetch(opts: { original?: () => Promise<Response>; upload?: () => Promise<Response> } = {}) {
  return vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url === sameOrigin || url === photo.url) {
      return opts.original ? opts.original() : new Response(new Blob(["img"], { type: "image/jpeg" }));
    }
    if (url.startsWith("/api/images")) {
      return opts.upload ? opts.upload() : Response.json({ url: "https://images.example.com/thumb/new.webp" });
    }
    throw new Error(`unexpected fetch ${url}`);
  }) as unknown as typeof fetch & ReturnType<typeof vi.fn>;
}

async function failure(p: Promise<unknown>): Promise<ThumbnailRegenError> {
  const err = await p.then(
    () => null,
    (e: unknown) => e,
  );
  expect(err).toBeInstanceOf(ThumbnailRegenError);
  return err as ThumbnailRegenError;
}

describe("fetchOriginal", () => {
  it("bypasses the browser cache", async () => {
    const f = fakeFetch();
    await fetchOriginal(photo.url, f);
    expect(f).toHaveBeenCalledWith(photo.url, { cache: "no-store" });
  });

  it("reports the HTTP status and the server's error message", async () => {
    const f = fakeFetch({ original: async () => Response.json({ error: "not found" }, { status: 404 }) });
    const err = await failure(fetchOriginal(photo.url, f));
    expect(err.step).toBe("download");
    expect(err.status).toBe(404);
    expect(err.message).toBe("HTTP 404 (not found)");
  });

  it("leaves out an HTML error page", async () => {
    const f = fakeFetch({ original: async () => new Response("<html>oops</html>", { status: 502 }) });
    expect((await failure(fetchOriginal(photo.url, f))).message).toBe("HTTP 502");
  });

  it("reports a network error with its message", async () => {
    const f = fakeFetch({ original: () => Promise.reject(new TypeError("Load failed")) });
    const err = await failure(fetchOriginal(photo.url, f));
    expect(err.step).toBe("download");
    expect(err.message).toBe("network error (Load failed)");
  });
});

describe("originalUrl", () => {
  it("uses the same-origin API route for the R2 key", () => {
    expect(originalUrl(photo)).toBe(sameOrigin);
  });

  it("encodes each part of the key but keeps the slash", () => {
    expect(originalUrl({ url: "x", r2_key: "photos/a b#c.jpg" })).toBe("/api/images/photos/a%20b%23c.jpg");
  });

  it("falls back to the stored URL when there is no key", () => {
    expect(originalUrl({ url: photo.url, r2_key: "" })).toBe(photo.url);
  });
});

describe("regenerateThumbnail", () => {
  it("downloads the original from our own API, not the image domain", async () => {
    const f = fakeFetch();
    await regenerateThumbnail(photo, { fetch: f, encode, save: vi.fn(ok) });
    expect(f).toHaveBeenCalledWith(sameOrigin, { cache: "no-store" });
  });

  it("uploads the encoded thumbnail, saves its URL and returns it", async () => {
    const f = fakeFetch();
    const save = vi.fn(ok);
    const url = await regenerateThumbnail(photo, { fetch: f, encode, save });
    expect(url).toBe("https://images.example.com/thumb/new.webp");
    expect(save).toHaveBeenCalledWith(19, url);
    const uploadInit = f.mock.calls[1][1] as RequestInit;
    expect((uploadInit.body as FormData).get("file")).toBeInstanceOf(File);
    expect((uploadInit.body as FormData).get("file_small")).toBeInstanceOf(File);
  });

  it("names the upload step and the server's reason", async () => {
    const f = fakeFetch({
      upload: async () => Response.json({ error: "unsupported type: text/html" }, { status: 400 }),
    });
    const save = vi.fn(ok);
    const err = await failure(regenerateThumbnail(photo, { fetch: f, encode, save }));
    expect(err.step).toBe("upload");
    expect(err.message).toBe("HTTP 400 (unsupported type: text/html)");
    expect(save).not.toHaveBeenCalled();
  });

  it("fails when saving the thumbnail URL fails", async () => {
    const save = vi.fn(async () => new Response("Unauthorized", { status: 401 }));
    const err = await failure(regenerateThumbnail(photo, { fetch: fakeFetch(), encode, save }));
    expect(err.step).toBe("save");
    expect(err.message).toBe("HTTP 401 (Unauthorized)");
  });

  it("names the encode step when the thumbnail can't be made", async () => {
    const broken = async () => {
      throw new Error("canvas unavailable");
    };
    const err = await failure(regenerateThumbnail(photo, { fetch: fakeFetch(), encode: broken, save: vi.fn(ok) }));
    expect(err.step).toBe("encode");
  });

  it("cuts a long server message", async () => {
    const f = fakeFetch({ original: async () => new Response("x".repeat(500), { status: 500 }) });
    const err = await failure(regenerateThumbnail(photo, { fetch: f, encode, save: vi.fn(ok) }));
    expect(err.message.length).toBeLessThan(140);
    expect(err.message.endsWith("…)")).toBe(true);
  });
});

describe("summarizeRegenFailures", () => {
  it("groups photos that failed for the same reason", () => {
    const net = () => new ThumbnailRegenError("download", "network error (Load failed)");
    const summary = summarizeRegenFailures([
      { photoId: 9, error: net() },
      { photoId: 10, error: net() },
      { photoId: 11, error: new ThumbnailRegenError("upload", "HTTP 400", 400) },
    ]);
    expect(summary).toBe("download failed: network error (Load failed) (#9, #10); upload failed: HTTP 400 (#11)");
  });
});

describe("describeRegenFailure", () => {
  it("says which photo, which step and why", () => {
    expect(describeRegenFailure(19, new ThumbnailRegenError("download", "HTTP 403", 403))).toBe(
      "#19: download failed: HTTP 403",
    );
  });

  it("falls back to the error message for unexpected errors", () => {
    expect(describeRegenFailure(7, new Error("boom"))).toBe("#7: boom");
  });
});
