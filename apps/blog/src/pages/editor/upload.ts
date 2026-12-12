/**
 * Image upload helper — optimizes and uploads to POST /api/images, inserts markdown at cursor.
 */

import { insertAtCursor } from "./toolbar.js";
import { resizeAndEncode } from "../../lib/image-encode.js";

const MAX_WIDTH = 1200;
const QUALITY = 0.85;

/**
 * Resize + compress image client-side before upload: at most MAX_WIDTH wide, WebP
 * (JPEG where the browser can't encode WebP). Used for post images and project covers.
 */
export async function optimizeImage(file: File): Promise<File> {
  // Skip small images (< 100KB)
  if (file.size < 100 * 1024) return file;
  return resizeAndEncode(file, MAX_WIDTH, QUALITY);
}

export async function uploadFile(file: File, textarea: HTMLTextAreaElement): Promise<void> {
  // Optimize before upload
  const optimized = await optimizeImage(file);

  // Show uploading placeholder
  const placeholder = `![Uploading ${file.name}...]()`;
  insertAtCursor(textarea, placeholder);

  try {
    const formData = new FormData();
    formData.append("file", optimized);

    const res = await fetch("/api/images", {
      method: "POST",
      body: formData,
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: "upload failed" }));
      textarea.value = textarea.value.replace(placeholder, `![Upload failed: ${(err as { error: string }).error}]()`);
      textarea.dispatchEvent(new Event("input", { bubbles: true }));
      return;
    }

    const data = (await res.json()) as { url: string; name: string };
    const markdown = `![${file.name}](${data.url})`;
    textarea.value = textarea.value.replace(placeholder, markdown);
    textarea.dispatchEvent(new Event("input", { bubbles: true }));
  } catch {
    textarea.value = textarea.value.replace(placeholder, "![Upload failed]()");
    textarea.dispatchEvent(new Event("input", { bubbles: true }));
  }
}
