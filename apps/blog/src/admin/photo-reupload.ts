/** Replace a photo's image file. Shared by the gallery list and the photo modal. */

import ExifReader from "exifreader";
import { generateThumbHash } from "../lib/thumbhash.js";
import { generateThumbnailPair, measureImage, optimizeImage } from "./gallery-utils.js";

export interface ReuploadResult {
  url: string;
  thumbnail_url: string;
  r2_key: string;
  thumbhash: string;
  width: number;
  height: number;
  /** Present only when the new file had EXIF. */
  exif_json?: string;
}

/** The EXIF fields the gallery shows, or {} when the file has none. */
export async function readExif(file: File): Promise<Record<string, string>> {
  const exif: Record<string, string> = {};
  const tags = ExifReader.load(await file.arrayBuffer(), { expanded: true }).exif;
  if (!tags) return exif;
  const fields: Array<[string, keyof typeof tags]> = [
    ["Make", "Make"],
    ["Model", "Model"],
    ["LensModel", "LensModel"],
    ["FocalLength", "FocalLength"],
    ["FNumber", "FNumber"],
    ["ExposureTime", "ExposureTime"],
    ["ISO", "ISOSpeedRatings"],
    ["DateTimeOriginal", "DateTimeOriginal"],
  ];
  for (const [name, tag] of fields) {
    const value = tags[tag] as { description?: unknown } | undefined;
    if (value?.description !== undefined) exif[name] = String(value.description);
  }
  return exif;
}

/** Upload `file` as the new image of photo `id`. Throws an Error with a message to show. */
export async function reuploadPhoto(id: number, file: File): Promise<ReuploadResult> {
  const [optimized, thumbs, thumbhash, exif] = await Promise.all([
    optimizeImage(file),
    generateThumbnailPair(file),
    generateThumbHash(file).catch(() => ""),
    readExif(file).catch(() => ({})),
  ]);
  const dims = await measureImage(optimized);

  const form = new FormData();
  form.append("file", optimized);
  form.append("thumbnail", thumbs.thumb);
  if (thumbs.small) form.append("thumbnail_small", thumbs.small);
  if (thumbs.medium) form.append("thumbnail_medium", thumbs.medium);
  form.append("width", String(dims.width));
  form.append("height", String(dims.height));
  form.append("thumbhash", thumbhash);
  if (Object.keys(exif).length) form.append("exif_json", JSON.stringify(exif));

  let res: Response;
  try {
    res = await fetch(`/api/photos/${id}/reupload`, { method: "POST", body: form, credentials: "same-origin" });
  } catch {
    throw new Error("Reupload failed: no connection to the server.");
  }
  const data = (await res.json().catch(() => ({}))) as Partial<ReuploadResult> & { error?: string };
  if (!res.ok || !data.url) {
    throw new Error(`Reupload failed: ${data.error || `server answered ${res.status}`}.`);
  }
  return data as ReuploadResult;
}
