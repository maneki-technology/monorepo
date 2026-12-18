import { afterEach, describe, expect, it, vi } from "vitest";
import { regenerateFailureSummary, regenerateThumbnail, regenerateThumbnails } from "./regenerate-thumbnail.js";

vi.mock("./gallery-utils.js", () => ({
  generateThumbnailPair: async (file: File) => ({ thumb: file, small: null, medium: null, display: null }),
  appendThumbnails: (form: FormData, field: string, { thumb }: { thumb: File }) => form.append(field, thumb),
}));

afterEach(() => {
  vi.unstubAllGlobals();
});

const original = () => new Response(new Blob(["img"], { type: "image/jpeg" }));
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

/** fetch stub answering, in order: download original, thumbnail upload, photo PUT. */
function stubFetch(...responses: Array<Response | Error>) {
  const fetchMock = vi.fn();
  for (const r of responses) {
    if (r instanceof Error) fetchMock.mockRejectedValueOnce(r);
    else fetchMock.mockResolvedValueOnce(r);
  }
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

describe("regenerateThumbnail", () => {
  it("uploads new thumbnails and saves the URL on the photo", async () => {
    const fetchMock = stubFetch(original(), json({ url: "https://img/thumb/a-w800.webp" }), json({ ok: true }));
    await expect(regenerateThumbnail({ id: 7, url: "https://img/photos/a.jpg" })).resolves.toBe(
      "https://img/thumb/a-w800.webp",
    );
    expect(fetchMock.mock.calls[1][0]).toBe("/api/images?prefix=thumb");
    expect(fetchMock.mock.calls[2][0]).toBe("/api/photos/7");
    expect(JSON.parse(fetchMock.mock.calls[2][1].body)).toEqual({ thumbnail_url: "https://img/thumb/a-w800.webp" });
  });

  it("fails when the original can't be downloaded", async () => {
    stubFetch(new Response("", { status: 404 }));
    await expect(regenerateThumbnail({ id: 1, url: "x" })).rejects.toThrow("couldn't download the original (HTTP 404)");
  });

  it("fails with the server's reason when the upload is refused, without touching the photo", async () => {
    const fetchMock = stubFetch(original(), json({ error: "File too large" }, 413));
    await expect(regenerateThumbnail({ id: 1, url: "x" })).rejects.toThrow("thumbnail upload failed: File too large");
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("fails when saving the photo is refused", async () => {
    stubFetch(original(), json({ url: "u" }), json({ error: "Photo not found" }, 404));
    await expect(regenerateThumbnail({ id: 1, url: "x" })).rejects.toThrow(
      "saving the new thumbnail failed: Photo not found",
    );
  });
});

describe("regenerateThumbnails", () => {
  it("keeps going after a failure and reports which photos failed", async () => {
    const ok = (url: string) => [original(), json({ url }), json({})];
    stubFetch(...ok("u1"), new Error("offline"), ...ok("u3"));
    const failed = await regenerateThumbnails([
      { id: 1, url: "a" },
      { id: 2, url: "b" },
      { id: 3, url: "c" },
    ]);
    expect(failed).toEqual([{ id: 2, message: "couldn't download the original" }]);
  });
});

describe("regenerateFailureSummary", () => {
  it("lists the first failures and counts the rest", () => {
    const failed = [1, 2, 3, 4, 5].map((id) => ({ id, message: "offline" }));
    expect(regenerateFailureSummary(30, failed)).toBe(
      "Couldn't regenerate 5 of 30 thumbnails: #1 (offline), #2 (offline), #3 (offline), and 2 more.",
    );
    expect(regenerateFailureSummary(3, failed.slice(0, 1))).toBe(
      "Couldn't regenerate 1 of 3 thumbnails: #1 (offline).",
    );
  });
});
