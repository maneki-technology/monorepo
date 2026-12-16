import type { Photo } from "./photo-types.js";
import { thumbHashBase64ToDataURL } from "../lib/thumbhash.js";
import { displaySrcset, lightboxSizes, thumbSrcset, GRID_THUMB_SIZES } from "../lib/thumb-variants.js";
import { formatCamera } from "../lib/exif-format.js";
import "@maneki/ui-components/components/ui-image.js";

const styles = new CSSStyleSheet();
styles.replaceSync(/*css*/ `
  :host {
    display: block;
    position: relative;
  }

  /* The prerendered first photo, laid over the first tile until that tile's image is decoded. */
  slot.cover {
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    z-index: 1;
    pointer-events: none;
  }

  .grid {
    display: flex;
    gap: 16px;
    align-items: flex-start;
  }

  .grid-column {
    flex: 1;
    display: flex;
    flex-direction: column;
    gap: 16px;
    min-width: 0;
  }

  .grid-item {
    appearance: none;
    display: block;
    width: 100%;
    margin: 0;
    padding: 0;
    border: 0;
    font: inherit;
    color: inherit;
    text-align: left;
    background-color: transparent;
    border-radius: 8px;
    overflow: hidden;
    cursor: pointer;
    position: relative;
    background-size: cover;
    background-position: center;
    transition: transform 0.2s ease, box-shadow 0.2s ease;
  }

  .grid-item:hover,
  .grid-item:focus-visible {
    transform: scale(1.02);
    box-shadow: 0 8px 24px rgba(0, 0, 0, 0.3);
  }

  .grid-item:focus-visible {
    outline: 2px solid var(--blog-accent, #c2785c);
    outline-offset: 3px;
  }

  .grid-item ui-image {
    display: block;
    width: 100%;
    border-radius: 8px;
  }

  .grid-item-info {
    padding: 8px 10px;
    font-family: var(--fd-type-body-03-font-family, sans-serif);
    font-size: 11px;
    color: #fff;
    line-height: 1.4;
    display: flex;
    flex-wrap: wrap;
    gap: 4px 10px;
    position: absolute;
    bottom: 0;
    left: 0;
    right: 0;
    background: linear-gradient(transparent, rgba(0,0,0,0.7));
    border-radius: 0 0 8px 8px;
    padding: 24px 10px 8px;
    opacity: 0;
    transition: opacity 0.2s ease;
    pointer-events: none;
  }

  .grid-item:hover .grid-item-info,
  .grid-item:focus-visible .grid-item-info { opacity: 1; }

  .grid-item-info:empty { display: none; }

  .grid-item-info span { white-space: nowrap; }

  .grid-item-title { font-size: 13px; font-weight: 600; width: 100%; white-space: normal; }
`);

class PhotoGrid extends HTMLElement {
  private _container!: HTMLDivElement;
  private _slot!: HTMLSlotElement;
  private _photos: Photo[] = [];
  private _resizeObserver: ResizeObserver | null = null;
  private _lastColCount = 0;
  private _items: HTMLElement[] = [];
  private _laidOut = false;
  /** Where the grid sat when it was added, before the page switched to its wide layout. */
  private _connectRect: DOMRect | null = null;

  constructor() {
    super();
    const shadow = this.attachShadow({ mode: "open" });
    shadow.adoptedStyleSheets = [styles];

    this._container = document.createElement("div");
    this._container.className = "grid";
    shadow.appendChild(this._container);
    this._slot = document.createElement("slot");
    shadow.appendChild(this._slot);

    this._container.addEventListener("click", (e: Event) => {
      const target = (e.target as HTMLElement).closest(".grid-item") as HTMLElement | null;
      if (!target) return;
      const index = Number(target.dataset.index);
      if (Number.isNaN(index)) return;
      this.dispatchEvent(
        new CustomEvent("photo-select", {
          detail: { index },
          bubbles: true,
        }),
      );
    });

    // Warm the full-size photo when someone shows intent to open it.
    //
    // What: hovering a tile (pointerover) or pressing/touching it (pointerdown) starts the
    // download of the file the lightbox will show for that tile (the 1600px display file or
    // the original, picked the same way), once per photo. Nothing else fetches originals from
    // the grid; the lightbox still preloads its previous/next photo once it is open.
    //
    // Why: the grid used to preload the original (up to 2400px wide) of every tile within
    // 200px of the viewport after page load. With 4-5 columns on desktop that is most of the
    // screen. Lighthouse counted 24-26 MB of total transfer per desktop load of /photography
    // (6-7.5 MB on mobile), mostly originals of photos the visitor never opens. The lightbox
    // keeps its image faded until the original has loaded, so a head start still matters:
    // with a mouse, hover comes before the click, and on touch screens pointerdown fires
    // before click.
    //
    // Alternatives considered and rejected:
    // - Keep the viewport preload with a smaller rootMargin or a cap on the count: still
    //   downloads originals for tiles nobody opens, and any cap is arbitrary per screen size.
    // - Use <link rel="prefetch"> for visible originals: lowers the priority but not the
    //   bytes; visitors on metered data pay the same.
    // - Gate the preload on navigator.connection.effectiveType: Chromium-only, and a fast
    //   connection is not the same as unmetered data.
    // - Fetch the original only when the lightbox opens: no wasted bytes, but the lightbox
    //   would sit faded for the whole download of a multi-megabyte image after every click.
    const warm = (e: Event) => {
      const target = (e.target as HTMLElement).closest(".grid-item") as HTMLElement | null;
      if (target) this._preloadFull(Number(target.dataset.index));
    };
    this._container.addEventListener("pointerover", warm);
    this._container.addEventListener("pointerdown", warm);
  }

  connectedCallback(): void {
    this._connectRect = this.getBoundingClientRect();
    this._resizeObserver = new ResizeObserver(() => {
      if (this._items.length === 0) return;
      const cols = this._getColumnCount();
      if (cols !== this._lastColCount) this._slide(() => this._place(cols));
    });
    this._resizeObserver.observe(this);
  }

  disconnectedCallback(): void {
    this._resizeObserver?.disconnect();
    this._resizeObserver = null;
  }

  private _getColumnCount(w = this.clientWidth): number {
    if (w >= 2200) return 6;
    if (w >= 1400) return 5;
    if (w >= 1024) return 4;
    if (w >= 640) return 3;
    return 1;
  }

  setPhotos(photos: Photo[]): void {
    this._photos = photos;
    const from = this._laidOut ? null : this._connectRect;
    this._laidOut = true;
    const colCount = this._getColumnCount();
    const first = this._takeFirstPhoto(photos, colCount);
    this._build(colCount, Boolean(first));
    const now = this.getBoundingClientRect();
    if (from && from.width > 0 && Math.abs(from.width - now.width) > 1) {
      // The page widened after the grid was added: lay out at the old width first, then slide into place.
      this._place(this._getColumnCount(from.width), from.width, from.left - now.left);
      this._slide(() => this._place(colCount));
    } else {
      this._place(colCount);
    }
    if (first) this._uncoverWhenReady(first);
  }

  /** The prerendered first photo (light DOM), if it is showing and stands for this grid's first tile. */
  private _takeFirstPhoto(photos: Photo[], colCount: number): HTMLElement | null {
    const first = this.querySelector<HTMLElement>(".photo-grid-first");
    if (!first) return null;
    const src = first.querySelector("img")?.getAttribute("src");
    const showing = getComputedStyle(first).display !== "none";
    if (!showing || colCount !== 1 || !photos[0] || src !== photos[0].thumbnailUrl) {
      first.remove();
      return null;
    }
    this._slot.classList.add("cover");
    return first;
  }

  /** Removes the prerendered first photo once the first tile can paint the same file. */
  private _uncoverWhenReady(first: HTMLElement): void {
    const img = first.querySelector("img");
    const probe = new Image();
    if (img) {
      probe.sizes = img.sizes;
      probe.srcset = img.srcset;
      probe.src = img.src;
    }
    const remove = () => {
      first.remove();
      this._slot.classList.remove("cover");
    };
    void probe
      .decode()
      .catch(() => {})
      .finally(() => requestAnimationFrame(() => requestAnimationFrame(remove)));
  }

  /** Moves each tile from where it was to where `change` puts it, so a new column count slides instead of jumping. */
  private _slide(change: () => void): void {
    if (!matchMedia("(prefers-reduced-motion: no-preference)").matches) {
      change();
      return;
    }
    const first = this._items.map((item) => item.getBoundingClientRect());
    change();
    const offscreen = (r: DOMRect) => r.bottom < 0 || r.top > window.innerHeight;
    this._items.forEach((item, i) => {
      const a = first[i];
      const b = item.getBoundingClientRect();
      if (b.width === 0 || (offscreen(a) && offscreen(b))) return;
      const dx = a.left - b.left;
      const dy = a.top - b.top;
      const scale = a.width / b.width;
      if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5 && Math.abs(scale - 1) < 0.001) return;
      item.animate(
        [
          { transformOrigin: "0 0", transform: `translate(${dx}px, ${dy}px) scale(${scale})` },
          { transformOrigin: "0 0", transform: "none" },
        ],
        { duration: 400, easing: "ease" },
      );
    });
  }

  /** Puts the tiles into `colCount` masonry columns. `width` and `offset` lay them out as if the grid were narrower. */
  private _place(colCount: number, width?: number, offset = 0): void {
    this._lastColCount = colCount;
    this._container.style.width = width ? `${width}px` : "";
    this._container.style.marginLeft = width ? `${offset}px` : "";
    const focused = this.shadowRoot?.activeElement as HTMLElement | null;
    this._container.replaceChildren();
    if (this._items.length === 0) return;

    const columns: HTMLDivElement[] = [];
    const heights: number[] = [];
    for (let c = 0; c < colCount; c++) {
      const col = document.createElement("div");
      col.className = "grid-column";
      columns.push(col);
      heights.push(0);
      this._container.appendChild(col);
    }
    this._items.forEach((item, i) => {
      const photo = this._photos[i];
      let shortest = 0;
      for (let c = 1; c < colCount; c++) {
        if (heights[c] < heights[shortest]) shortest = c;
      }
      columns[shortest].appendChild(item);
      heights[shortest] += photo.height && photo.width ? photo.height / photo.width : 1;
    });
    focused?.focus({ preventScroll: true });
  }

  /**
   * Creates one tile per photo. `colCount` decides which tiles load first. With `firstCovered`
   * the first tile skips its placeholder fade, so it is fully shown when the cover comes off.
   */
  private _build(colCount: number, firstCovered = false): void {
    const photos = this._photos;
    this._items = [];

    for (let i = 0; i < photos.length; i++) {
      const photo = photos[i];
      const item = document.createElement("button");
      item.type = "button";
      item.className = "grid-item";
      item.dataset.index = String(i);
      item.setAttribute("aria-label", photo.title || `Photo ${i + 1}`);

      if (photo.width && photo.height) {
        item.style.aspectRatio = `${photo.width} / ${photo.height}`;
      }

      let placeholder = "";
      if (photo.thumbhash) {
        try {
          placeholder = thumbHashBase64ToDataURL(photo.thumbhash);
        } catch {
          /* ignore */
        }
      }

      const uiImage = document.createElement("ui-image");
      // Set before src so the <img> knows its candidates when it starts loading.
      const srcset = photo.thumbnailUrl ? thumbSrcset(photo.thumbnailUrl, photo.width) : "";
      if (srcset) {
        uiImage.setAttribute("srcset", srcset);
        uiImage.setAttribute("sizes", GRID_THUMB_SIZES);
      }
      uiImage.setAttribute("src", photo.thumbnailUrl || photo.url);
      uiImage.setAttribute("alt", photo.title || "");
      if (placeholder && !(firstCovered && i === 0)) uiImage.setAttribute("placeholder", placeholder);
      uiImage.style.setProperty("--ui-image-fit", "cover");
      // Loading priority.
      //
      // What: only the first two photos (at most one per column) get fetchpriority="high".
      // The rest of the first row loads eagerly at normal priority, and every row below it
      // is loading="lazy".
      //
      // Why: the LCP element is one of the first two photos (masonry puts photo 0 and 1 at
      // the top of the first two columns; which one paints larger depends on aspect ratio),
      // and photographyRoute.preloadImages preloads exactly those two. Marking the whole
      // first row high (4-5 images on desktop) made them compete with each other for
      // bandwidth, which delays the actual LCP image.
      //
      // Alternatives considered and rejected:
      // - High priority on photo 0 only: on desktop photo 1 is often the larger paint, so the
      //   LCP image could end up at normal priority.
      // - Drop fetchpriority and rely on the preload links: those exist only in prerendered
      //   HTML. After a client-side navigation to /photography the <img> priority is all the
      //   browser has.
      // - Lazy-load the rest of the first row: those tiles are above the fold, and lazy
      //   loading makes the browser wait for layout before it starts fetching them.
      if (i < Math.min(colCount, 2)) {
        uiImage.setAttribute("fetchpriority", "high");
      } else if (i >= colCount) {
        uiImage.setAttribute("loading", "lazy");
      }
      uiImage.setAttribute("decoding", "async");

      item.appendChild(uiImage);

      // EXIF caption
      const exif = photo.exif || {};
      const parts: string[] = [];
      const camera = formatCamera(exif.Make, exif.Model);
      if (camera) parts.push(camera);
      if (exif.FocalLength) parts.push(`${String(exif.FocalLength).replace(/\s*mm$/i, "")} mm`);
      if (exif.FNumber != null) parts.push(`ƒ/${String(exif.FNumber).replace(/^f\//, "")}`);
      if (exif.ExposureTime) parts.push(`${exif.ExposureTime}s`);
      if (exif.ISO) parts.push(`ISO ${exif.ISO}`);

      if (photo.title || parts.length > 0) {
        // A span: a <button> may only hold phrasing content.
        const info = document.createElement("span");
        info.className = "grid-item-info";
        info.setAttribute("aria-hidden", "true");
        const texts = photo.title ? [photo.title, ...parts] : parts;
        texts.forEach((text, n) => {
          const span = document.createElement("span");
          if (photo.title && n === 0) span.className = "grid-item-title";
          span.textContent = text;
          info.appendChild(span);
        });
        item.appendChild(info);
      }

      this._items.push(item);
    }
  }

  /** Photos already warmed by _preloadFull, so repeated hovers don't refetch. */
  private _warmed = new Set<string>();

  private _preloadFull(index: number): void {
    const photo = this._photos[index];
    if (!photo || !photo.thumbnailUrl || photo.thumbnailUrl === photo.url) return;
    if (this._warmed.has(photo.url)) return;
    // Respect data saver: the lightbox still loads the photo on open, so this only gives up
    // the head start.
    const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
    if (connection?.saveData) return;
    this._warmed.add(photo.url);
    const img = new Image();
    img.decoding = "async";
    const srcset = displaySrcset(photo.thumbnailUrl, photo.url, photo.width);
    if (srcset) {
      img.sizes = lightboxSizes(photo.width, photo.height);
      img.srcset = srcset;
    }
    img.src = photo.url;
  }
}

customElements.define("photo-grid", PhotoGrid);

export { PhotoGrid };
