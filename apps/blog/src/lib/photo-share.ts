/** Per-photo addresses and the link-preview data that goes with them. */

import { SITE_URL } from "../config.js";
import type { PageImage } from "./page-meta.js";

export const PHOTO_PAGE = "photography";

interface SharedPhoto {
  id: number;
  url: string;
  title: string;
  caption: string;
  location: string;
  width: number;
  height: number;
}

/** Route id of one photo's page, e.g. "photography/22". */
export function photoRouteId(id: number): string {
  return `${PHOTO_PAGE}/${id}`;
}

/** The photo id in a route id like "photography/22", or null. */
export function photoIdFromRoute(routeId: string): number | null {
  const match = /^photography\/(\d+)$/.exec(routeId);
  return match ? Number(match[1]) : null;
}

/**
 * Title, description and picture for a photo's link preview. With no description,
 * falls back to where it was taken, so the preview never repeats the site default.
 * The picture URL is absolute, as link previews require.
 */
export function photoPageMeta(
  photo: SharedPhoto,
  author: string,
): { title: string; description: string; image: PageImage } {
  const title = photo.title.trim() || "Photo";
  const place = photo.location.trim();
  const description = photo.caption.trim() || (place ? `Photo by ${author}, ${place}.` : `Photo by ${author}.`);
  return {
    title,
    description,
    image: {
      url: new URL(photo.url, SITE_URL).href,
      width: photo.width > 0 ? photo.width : undefined,
      height: photo.height > 0 ? photo.height : undefined,
      alt: title,
    },
  };
}
