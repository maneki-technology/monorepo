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
 * Same-origin URL for a photo's original, served by `GET /api/images/:prefix/:name`
 * straight from the R2 binding.
 *
 * Why: `photo.url` points at the R2 custom domain (blog-images.maneki.tech), so
 * fetching it from the admin is a cross-origin request that only works if the
 * bucket's CORS policy allows the admin's origin. On the PR preview
 * (*.pages.dev, Safari on iPhone) every photo failed with "Load failed" even
 * with the browser cache bypassed, so the cross-origin request itself is being
 * refused. Going through our own API removes CORS from the path entirely, for
 * production and for every preview host.
 *
 * Alternatives considered and rejected:
 * - Add a CORS policy on the bucket allowing the admin origins: works, but
 *   preview hosts change per branch (`<branch>.maneki-blog.pages.dev`), so it
 *   would need a wildcard or an update per preview, and it is an infra change
 *   outside the repo.
 * - Keep the cross-origin fetch and only bypass the cache (first version of
 *   this PR): the failure on the preview shows that isn't enough.
 *
 * Falls back to `photo.url` when a row has no `r2_key`.
 */
export function originalUrl(photo: { url: string; r2_key?: string }): string {
  if (!photo.r2_key) return photo.url;
  return `/api/images/${photo.r2_key.split("/").map(encodeURIComponent).join("/")}`;
}

/**
 * Download the original image for regeneration.
 *
 * Uses `cache: "no-store"`: originals are served with a 1-year immutable cache
 * header, and the admin only needs each one once here, so there's no reason
 * to read a cached copy or write these large files (up to 2400px) into the
 * browser cache. `cache: "reload"` was rejected because it writes every
 * original back into the cache.
 */
export async function fetchOriginal(url: string, fetchImpl: typeof fetch = fetch): Promise<Blob> {
  let res: Response;
  try {
    res = await fetchImpl(url, { cache: "no-store" });
  } catch (err) {
    // fetch only rejects for network-level failures: offline, DNS, or a CORS
    // check that failed (only possible for the photo.url fallback). Browsers
    // hide which one on purpose.
    throw new ThumbnailRegenError("download", `network error (${errorText(err)})`);
  }
  if (!res.ok) {
    throw new ThumbnailRegenError("download", `HTTP ${res.status}${await serverDetail(res)}`, res.status);
  }
  return res.blob();
}

/** Regenerate the thumbnail of one photo and return the new thumbnail URL. */
export async function regenerateThumbnail(
  photo: { id: number; url: string; r2_key?: string },
  deps: RegenDeps,
): Promise<string> {
  const fetchImpl = deps.fetch ?? fetch;
  const encode = deps.encode ?? generateThumbnail;

  const blob = await fetchOriginal(originalUrl(photo), fetchImpl);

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

/**
 * One short summary for a batch: failures with the same reason are grouped, so
 * 19 identical network errors read as one line with the photo ids instead of
 * filling the screen (as they did on the first preview test).
 */
export function summarizeRegenFailures(failures: { photoId: number; error: unknown }[]): string {
  const byReason = new Map<string, number[]>();
  for (const { photoId, error } of failures) {
    const reason = error instanceof ThumbnailRegenError ? `${error.step} failed: ${error.message}` : errorText(error);
    const ids = byReason.get(reason) ?? [];
    ids.push(photoId);
    byReason.set(reason, ids);
  }
  return [...byReason].map(([reason, ids]) => `${reason} (${ids.map((id) => `#${id}`).join(", ")})`).join("; ");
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
