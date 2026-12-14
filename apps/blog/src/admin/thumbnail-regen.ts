/**
 * Regenerate a photo's thumbnail from its original (download → encode → upload → save).
 * Each failed step throws a ThumbnailRegenError with the reason.
 */

import { generateThumbnailPair } from "./gallery-utils.js";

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

/** Satisfied by both fetch's Response and the Hono RPC client's response. */
export type ApiResponse = Pick<Response, "ok" | "status" | "text">;

export interface RegenDeps {
  /** Defaults to the global fetch. Injected in tests. */
  fetch?: typeof fetch;
  /** Defaults to generateThumbnailPair (canvas based, browser only). Injected in tests. */
  encode?: (file: File) => Promise<{ thumb: File; small: File | null }>;
  /** Persist the new thumbnail URL on the photo. */
  save: (photoId: number, thumbnailUrl: string) => Promise<ApiResponse>;
}

/** Longest server error text kept in a message. */
const MAX_DETAIL = 120;

/** Same-origin URL for a photo's original (avoids CORS); falls back to `photo.url` without an `r2_key`. */
export function originalUrl(photo: { url: string; r2_key?: string }): string {
  if (!photo.r2_key) return photo.url;
  return `/api/images/${photo.r2_key.split("/").map(encodeURIComponent).join("/")}`;
}

/** Download an original without touching the browser cache (it's read once, and can be large). */
export async function fetchOriginal(url: string, fetchImpl: typeof fetch = fetch): Promise<Blob> {
  let res: Response;
  try {
    res = await fetchImpl(url, { cache: "no-store" });
  } catch (err) {
    // fetch rejects only on network-level failures; browsers don't say which.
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
  const encode = deps.encode ?? generateThumbnailPair;

  const blob = await fetchOriginal(originalUrl(photo), fetchImpl);

  let thumbs: { thumb: File; small: File | null };
  try {
    thumbs = await encode(new File([blob], `photo-${photo.id}.jpg`, { type: blob.type }));
  } catch (err) {
    throw new ThumbnailRegenError("encode", errorText(err));
  }

  const form = new FormData();
  form.append("file", thumbs.thumb);
  // Also gives existing photos their 400px sibling.
  if (thumbs.small) form.append("file_small", thumbs.small);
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

/** Batch summary with failures grouped by reason, e.g. "download failed: HTTP 403 (#9, #10)". */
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
