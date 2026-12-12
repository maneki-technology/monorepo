/**
 * Regenerate one photo's thumbnail from its original: download → encode →
 * upload → save. Shared by the gallery's "Regenerate Thumbnails" batch action
 * and the photo modal's "Regen Thumb" button.
 *
 * Every step that can fail throws a `ThumbnailRegenError` naming the step and
 * the reason (HTTP status, server message or network error), so the UI can say
 * which photo failed and why. Before this module existed, both callers skipped
 * non-2xx responses silently and only network errors produced a (reason-less)
 * message.
 */

import { generateThumbnail } from "./gallery-utils.js";

export type RegenStep = "download" | "encode" | "upload" | "save";

export class ThumbnailRegenError extends Error {
  readonly step: RegenStep;
  readonly status?: number;

  constructor(step: RegenStep, reason: string, status?: number) {
    super(reason);
    this.name = "ThumbnailRegenError";
    this.step = step;
    this.status = status;
  }
}

/**
 * The parts of a response we read. Lets `save` return either a plain fetch
 * Response or the typed Hono RPC client's response.
 */
export type ApiResponse = Pick<Response, "ok" | "status" | "text">;

export interface RegenDeps {
  /** Defaults to the global fetch. Injected in tests. */
  fetch?: typeof fetch;
  /** Defaults to generateThumbnail (canvas based, browser only). Injected in tests. */
  encode?: (file: File) => Promise<File>;
  /** Persist the new thumbnail URL on the photo. Must resolve to the API response. */
  save: (photoId: number, thumbnailUrl: string) => Promise<ApiResponse>;
}

/** Longest server error text we put in a message. Keeps the toast readable. */
const MAX_DETAIL = 120;

/**
 * Download the original image for regeneration, bypassing the browser's HTTP cache.
 *
 * Why `cache: "no-store"`: originals are served with
 * `Cache-Control: public, max-age=31536000, immutable`, and the gallery grid has
 * usually loaded the same URL already through a plain `<img>` (a no-CORS
 * request). The original URL is on the R2 images domain, so this `fetch` is a
 * CORS request. If the browser reuses the cached copy that was stored without
 * `Access-Control-Allow-Origin`, the CORS check fails and fetch rejects with a
 * bare network error ("Load failed" in Safari). That is the suspected cause of
 * the failure seen on photo #19; it has not been reproduced in Safari.
 * `no-store` makes the browser go to the network and also keeps these large
 * originals out of the cache, since the admin only needs them once here.
 *
 * Alternatives considered and rejected:
 * - `cache: "reload"`: also skips the cached copy, but writes every original
 *   (up to 2400px) back into the cache for no benefit.
 * - A cache-busting query param (`?v=<timestamp>`): works for the browser cache
 *   too, but every distinct URL is a separate entry in Cloudflare's edge cache,
 *   so a batch run would fill the CDN with one-off keys and always hit R2.
 *   `no-store` only affects the browser cache and leaves the CDN alone.
 * - `img.crossOrigin = "anonymous"` + canvas: not needed, the code already
 *   fetches the bytes and decodes them from a same-origin blob URL, so the
 *   canvas is never tainted; the problem is only the fetch itself.
 */
export async function fetchOriginal(url: string, fetchImpl: typeof fetch = fetch): Promise<Blob> {
  let res: Response;
  try {
    res = await fetchImpl(url, { cache: "no-store" });
  } catch (err) {
    // fetch only rejects for network-level failures: offline, DNS, or a CORS
    // check that failed. Browsers hide which one on purpose.
    throw new ThumbnailRegenError("download", `network error (${errorText(err)}), possibly CORS`);
  }
  if (!res.ok) {
    throw new ThumbnailRegenError("download", `HTTP ${res.status}${await serverDetail(res)}`, res.status);
  }
  return res.blob();
}

/** Regenerate the thumbnail of one photo and return the new thumbnail URL. */
export async function regenerateThumbnail(photo: { id: number; url: string }, deps: RegenDeps): Promise<string> {
  const fetchImpl = deps.fetch ?? fetch;
  const encode = deps.encode ?? generateThumbnail;

  const blob = await fetchOriginal(photo.url, fetchImpl);

  let thumb: File;
  try {
    thumb = await encode(new File([blob], `photo-${photo.id}.jpg`, { type: blob.type }));
  } catch (err) {
    throw new ThumbnailRegenError("encode", errorText(err));
  }

  const form = new FormData();
  form.append("file", thumb);
  const uploadRes = await request("upload", () =>
    fetchImpl("/api/images?prefix=thumb", { method: "POST", body: form, credentials: "same-origin" }),
  );
  const { url } = (await uploadRes.json()) as { url: string };

  await request("save", () => deps.save(photo.id, url));
  return url;
}

/** One line for the UI, e.g. `#19: download failed: HTTP 403 (forbidden)`. */
export function describeRegenFailure(photoId: number, err: unknown): string {
  if (err instanceof ThumbnailRegenError) return `#${photoId}: ${err.step} failed: ${err.message}`;
  return `#${photoId}: ${errorText(err)}`;
}

/** Run a same-origin API call and turn both network and HTTP errors into a ThumbnailRegenError. */
async function request<R extends ApiResponse>(step: RegenStep, call: () => Promise<R>): Promise<R> {
  let res: R;
  try {
    res = await call();
  } catch (err) {
    throw new ThumbnailRegenError(step, `network error (${errorText(err)})`);
  }
  if (!res.ok) {
    throw new ThumbnailRegenError(step, `HTTP ${res.status}${await serverDetail(res)}`, res.status);
  }
  return res;
}

/** The API answers errors as `{ error: "..." }`; other servers send text or HTML. */
async function serverDetail(res: ApiResponse): Promise<string> {
  let text: string;
  try {
    text = (await res.text()).trim();
  } catch {
    return "";
  }
  if (!text) return "";
  try {
    const body = JSON.parse(text) as { error?: unknown };
    if (typeof body.error === "string") text = body.error;
  } catch {
    // Not JSON. An HTML error page says nothing useful in a toast.
    if (text.startsWith("<")) return "";
  }
  return ` (${text.length > MAX_DETAIL ? `${text.slice(0, MAX_DETAIL)}…` : text})`;
}

function errorText(err: unknown): string {
  if (err instanceof Error) return err.message || err.name;
  return String(err);
}
