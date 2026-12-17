/**
 * /photography — Public photography page.
 * Masonry grid with tag filtering and lightbox.
 */

import { photos, tags as allTags } from "virtual:photos";
import type { Route } from "../router.js";
import { SITE_TITLE } from "../config.js";
import { thumbSrcset, GRID_THUMB_SIZES, GRID_MULTI_COLUMN_MEDIA } from "../lib/thumb-variants.js";
import { thumbHashBase64ToDataURL } from "../lib/thumbhash.js";
import { photoIdFromRoute, photoPageMeta, photoRouteId } from "../lib/photo-share.js";
import { moveOverlayToBody } from "../lib/body-overlay.js";
import type { Photo } from "../components/photo-types.js";
import "../components/photo-grid.js";
import "../components/photo-lightbox.js";

function toPhoto(p: (typeof photos)[number]): Photo {
  return {
    id: p.id,
    url: p.url,
    thumbnailUrl: p.thumbnailUrl,
    title: p.title,
    caption: p.caption,
    albumId: p.albumId,
    category: p.category,
    tags: p.tags,
    location: p.location,
    latitude: p.latitude,
    longitude: p.longitude,
    width: p.width,
    height: p.height,
    thumbhash: p.thumbhash,
    exif: p.exif,
    sortOrder: p.sortOrder,
    featured: p.featured,
  };
}

const allPhotos: Photo[] = photos.map(toPhoto);

const escapeHtml = (v: string) => v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");

/** First paint of /photography/<id>: the photo on black, laid out like the lightbox, until it opens. */
function photoCover(photo: Photo): string {
  const src = photo.thumbnailUrl || photo.url;
  return `
    <div id="photo-cover" class="photo-cover${photo.title ? "" : " no-caption"}" aria-hidden="true">
      <img src="${escapeHtml(src)}" alt="" fetchpriority="high" />
      ${photo.title ? `<p>${escapeHtml(photo.title)}</p>` : ""}
    </div>
    <noscript><style>.photo-cover { display: none; }</style></noscript>
  `;
}

/** The first grid photo as plain HTML, shown on phones until PhotoGrid has built its own tile. */
function firstPhoto(photo: Photo | undefined): string {
  if (!photo?.thumbnailUrl) return "";
  const srcset = thumbSrcset(photo.thumbnailUrl, photo.width);
  let placeholder = "";
  if (photo.thumbhash) {
    try {
      placeholder = thumbHashBase64ToDataURL(photo.thumbhash);
    } catch {
      /* ignore */
    }
  }
  const ratio = photo.width && photo.height ? `aspect-ratio:${photo.width} / ${photo.height};` : "";
  const background = placeholder ? `background-image:url(${placeholder});` : "";
  const responsive = srcset ? ` srcset="${escapeHtml(srcset)}" sizes="${GRID_THUMB_SIZES}"` : "";
  return `<div class="photo-grid-first" style="${ratio}${background}" aria-hidden="true"><img src="${escapeHtml(photo.thumbnailUrl)}"${responsive} alt="" fetchpriority="high" /></div>`;
}

function renderGallery(direct?: Photo): string {
  return `
    ${direct ? photoCover(direct) : ""}
    <div class="row gap-1 mb-3" style="justify-content:space-between;align-items:center;flex-wrap:wrap;">
      <h1 class="heading-02" style="margin:0;">Photography</h1>
      <a href="/map" class="inline-link body-02" style="display:inline-flex;align-items:center;gap:4px;">🗺️ Explore Map</a>
    </div>
    <p class="body-02 text-secondary mb-3">Moments to remember.</p>
    ${
      allTags.length > 0
        ? `
      <div id="photo-filters" class="photo-filters row gap-1 mb-4" role="listbox" aria-multiselectable="true" aria-orientation="horizontal" aria-label="Filter photos by tag">
        <ui-tag type="selectable" size="s" data-tag="all" state="selected">All</ui-tag>
        ${allTags.map((t) => `<ui-tag type="selectable" size="s" data-tag="${t}">${t}</ui-tag>`).join("")}
      </div>
    `
        : ""
    }
    <photo-grid id="photo-grid"${direct ? " data-direct" : ""}>${direct ? "" : firstPhoto(allPhotos[0])}</photo-grid>
    <photo-lightbox id="photo-lightbox" photo-path="/photography"></photo-lightbox>
    ${allPhotos.length === 0 ? `<p class="body-01 text-secondary mt-4">No photos yet.</p>` : ""}
    <noscript>
      <div style="columns:3;column-gap:16px;">
        ${allPhotos.map((p) => `<img src="${p.url}" alt="${p.title}" width="${p.width}" height="${p.height}" style="width:100%;height:auto;margin-bottom:16px;border-radius:8px;" loading="lazy">`).join("")}
      </div>
    </noscript>
  `;
}

export const photographyRoute: Route = {
  id: "photography",
  meta: {
    title: "Photography",
    description: "Photos from travels and daily life.",
  },
  // First photos land at the top of the grid's first columns: the likely LCP images.
  // Same srcset/sizes as PhotoGrid, so the preload and the tile pick the same file.
  preloadImages: () =>
    allPhotos.slice(0, 2).map((p, i) => {
      const href = p.thumbnailUrl || p.url;
      const srcset = p.thumbnailUrl ? thumbSrcset(p.thumbnailUrl, p.width) : "";
      // Phones show one column, so the second photo starts below the fold there.
      const media = i > 0 ? GRID_MULTI_COLUMN_MEDIA : undefined;
      return srcset ? { href, srcset, sizes: GRID_THUMB_SIZES, media } : { href, media };
    }),
  render: () => renderGallery(),
  setup: () => {
    const grid = document.getElementById("photo-grid") as (HTMLElement & { setPhotos(p: Photo[]): void }) | null;
    const lightbox = document.getElementById("photo-lightbox") as
      (HTMLElement & { open(i: number, p: Photo[], o?: { instant?: boolean }): void }) | null;
    const filters = document.getElementById("photo-filters");
    const content = document.getElementById("content");
    if (lightbox && content) moveOverlayToBody(lightbox, content);

    if (!grid) return;
    const gridEl = grid;

    let currentPhotos = allPhotos;
    gridEl.setPhotos(currentPhotos);

    // Open lightbox on photo click
    grid.addEventListener("photo-select", ((e: CustomEvent) => {
      const index = e.detail?.index ?? 0;
      lightbox?.open(index, currentPhotos);
    }) as EventListener);

    // The tab title follows the open photo, like the address does.
    lightbox?.addEventListener("photo-change", ((e: CustomEvent<{ photo: Photo | null }>) => {
      const title = e.detail.photo ? photoPageMeta(e.detail.photo, SITE_TITLE).title : "Photography";
      document.title = `${title} \u2014 ${SITE_TITLE}`;
    }) as EventListener);

    // Open the photo in the address: /photography/<id>, or ?photo=<id> from older links.
    const params = new URLSearchParams(window.location.search);
    const photoId = photoIdFromRoute(window.location.pathname.slice(1)) ?? Number(params.get("photo"));
    const cover = document.getElementById("photo-cover");
    if (photoId) {
      const idx = currentPhotos.findIndex((p) => p.id === photoId);
      if (idx >= 0) lightbox?.open(idx, currentPhotos, { instant: Boolean(cover) });
    }
    if (cover) {
      const img = cover.querySelector("img");
      const remove = () => requestAnimationFrame(() => requestAnimationFrame(() => cover.remove()));
      void (img ? img.decode() : Promise.resolve()).catch(() => {}).finally(remove);
    }

    // Tag filter
    if (filters) {
      const selectedTags = new Set<string>();

      function applyFilter(): void {
        if (selectedTags.size === 0) {
          currentPhotos = allPhotos;
        } else {
          currentPhotos = allPhotos.filter((p) => p.tags.some((t) => selectedTags.has(t)));
        }
        gridEl.setPhotos(currentPhotos);

        // Sync "All" tag visual state
        const allTag = filters!.querySelector('ui-tag[data-tag="all"]') as HTMLElement | null;
        if (allTag) allTag.setAttribute("state", selectedTags.size === 0 ? "selected" : "enabled");

        // Update URL
        const url = new URL(window.location.href);
        url.pathname = "/photography";
        url.searchParams.delete("tag");
        url.searchParams.delete("photo");
        for (const t of selectedTags) url.searchParams.append("tag", t);
        history.replaceState(null, "", url.toString());
      }

      filters.addEventListener("change", ((e: CustomEvent) => {
        const tag = (e.target as HTMLElement).closest("ui-tag[data-tag]") as HTMLElement | null;
        if (!tag) return;
        const tagName = tag.dataset.tag!;
        const isSelected = e.detail?.selected;

        if (tagName === "all") {
          // "All" clicked — clear all other selections
          selectedTags.clear();
          filters!.querySelectorAll('ui-tag:not([data-tag="all"])').forEach((t) => t.setAttribute("state", "enabled"));
          // Force "All" to stay selected
          tag.setAttribute("state", "selected");
        } else {
          if (isSelected) {
            selectedTags.add(tagName);
          } else {
            selectedTags.delete(tagName);
          }
        }

        applyFilter();
      }) as EventListener);

      // Restore filter from URL
      const tagParams = params.getAll("tag");
      if (tagParams.length > 0) {
        let firstSelected: HTMLElement | null = null;
        for (const t of tagParams) {
          const tagEl = filters.querySelector(`ui-tag[data-tag="${t}"]`) as HTMLElement | null;
          if (tagEl) {
            selectedTags.add(t);
            tagEl.setAttribute("state", "selected");
            firstSelected ??= tagEl;
          }
        }
        applyFilter();
        // On phones the filters scroll sideways; bring the selected tag into view.
        if (firstSelected) filters.scrollLeft = firstSelected.offsetLeft - filters.offsetLeft;
      }
    }
  },
};

/** One page per photo, /photography/<id>: the gallery with that photo open, and its own link preview. */
function photoRoute(photo: Photo): Route {
  return {
    id: photoRouteId(photo.id),
    meta: photoPageMeta(photo, SITE_TITLE),
    // The lightbox shows this first, above the grid.
    preloadImages: () => (photo.thumbnailUrl ? [photo.thumbnailUrl] : []),
    render: () => renderGallery(photo),
    setup: photographyRoute.setup,
  };
}

export const photoRoutes: Route[] = allPhotos.map(photoRoute);

export function findPhotoRoute(routeId: string): Route | undefined {
  const id = photoIdFromRoute(routeId);
  const photo = allPhotos.find((p) => p.id === id);
  return photo ? photoRoute(photo) : undefined;
}
