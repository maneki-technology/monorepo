/**
 * Rebuilds photos' thumbnails (the 800px file plus its 400px, 600px and 1600px
 * siblings) from the published originals, for the gallery's bulk button and the
 * photo modal.
 */

import { responseErrorMessage } from "../lib/response-error.js";
import { appendThumbnails, generateThumbnailPair } from "./gallery-utils.js";

export interface RegenerateFailure {
  id: number;
  message: string;
}

/** Regenerate one photo's thumbnails and save the new URL. Throws an Error with a message to show. */
export async function regenerateThumbnail(photo: { id: number; url: string }): Promise<string> {
  let res: Response;
  try {
    res = await fetch(photo.url);
  } catch {
    throw new Error("couldn't download the original");
  }
  if (!res.ok) throw new Error(`couldn't download the original (HTTP ${res.status})`);
  const blob = await res.blob();
  const file = new File([blob], `photo-${photo.id}.jpg`, { type: blob.type });

  const form = new FormData();
  appendThumbnails(form, "file", await generateThumbnailPair(file));
  const upload = await fetch("/api/images?prefix=thumb", { method: "POST", body: form, credentials: "same-origin" });
  if (!upload.ok) throw new Error(`thumbnail upload failed: ${await responseErrorMessage(upload)}`);
  const { url } = (await upload.json().catch(() => ({}))) as { url?: string };
  if (!url) throw new Error("the server sent no thumbnail URL");

  const save = await fetch(`/api/photos/${photo.id}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    credentials: "same-origin",
    body: JSON.stringify({ thumbnail_url: url }),
  });
  if (!save.ok) throw new Error(`saving the new thumbnail failed: ${await responseErrorMessage(save)}`);
  return url;
}

/** Regenerate each photo in turn; returns the ones that failed and why. */
export async function regenerateThumbnails(photos: { id: number; url: string }[]): Promise<RegenerateFailure[]> {
  const failed: RegenerateFailure[] = [];
  for (const photo of photos) {
    try {
      await regenerateThumbnail(photo);
    } catch (err) {
      failed.push({ id: photo.id, message: err instanceof Error ? err.message : String(err) });
    }
  }
  return failed;
}

/** Toast text for a bulk run with failures, e.g. "Couldn't regenerate 2 of 30 thumbnails: #4 (…), #9 (…)." */
export function regenerateFailureSummary(total: number, failed: RegenerateFailure[], shown = 3): string {
  const listed = failed.slice(0, shown).map((f) => `#${f.id} (${f.message})`);
  const more = failed.length > shown ? `, and ${failed.length - shown} more` : "";
  return `Couldn't regenerate ${failed.length} of ${total} thumbnails: ${listed.join(", ")}${more}.`;
}
