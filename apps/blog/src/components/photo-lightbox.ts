import type { Photo } from "./photo-types.js";
import { thumbHashBase64ToDataURL } from "../lib/thumbhash.js";

const PEEK_GAP = 24;
const SLIDE_EASE = "cubic-bezier(0.2, 0.8, 0.2, 1)";

const styles = new CSSStyleSheet();
styles.replaceSync(/*css*/ `
  :host {
    display: block;
    position: fixed;
    inset: 0;
    z-index: 9999;
    opacity: 0;
    visibility: hidden;
    transition: opacity 0.25s ease, visibility 0.25s ease;
  }

  :host([open]) {
    opacity: 1;
    visibility: visible;
  }

  .backdrop {
    position: absolute;
    inset: 0;
    background: #000;
    opacity: var(--backdrop-opacity, 1);
  }

  .container {
    position: relative;
    width: 100%;
    height: 100%;
    display: flex;
    align-items: center;
    justify-content: center;
    /* Swipes are handled in script; the info panel keeps its own scrolling. */
    touch-action: none;
    user-select: none;
    -webkit-user-select: none;
    overflow: hidden;
  }

  /* Previous and next photos, parked one screen away and moved with the swipe. */
  .peek {
    position: absolute;
    top: 50%;
    left: 50%;
    width: min(96vw, calc(96vh * var(--ar, 1.5)));
    height: auto;
    aspect-ratio: var(--ar, 1.5);
    object-fit: contain;
    background-size: cover;
    pointer-events: none;
    -webkit-user-drag: none;
    will-change: transform;
  }

  .peek-prev {
    transform: translate(-50%, -50%) translateX(calc(-100vw - 24px));
  }

  .peek-next {
    transform: translate(-50%, -50%) translateX(calc(100vw + 24px));
  }

  .image-wrapper {
    position: relative;
    display: grid;
    place-items: center;
    will-change: transform;
  }

  .image-wrapper img {
    -webkit-user-drag: none;
  }

  /* Both layers fill the same box, sized from --ar (width / height). */
  .image-wrapper img {
    grid-area: 1 / 1;
    width: min(96vw, calc(96vh * var(--ar, 1.5)));
    height: auto;
    aspect-ratio: var(--ar, 1.5);
    object-fit: contain;
  }

  .image-wrapper img.preview {
    background-size: cover;
  }

  .image-wrapper img.preview:not([src]) {
    visibility: hidden;
  }

  .image-wrapper img.full {
    opacity: 0;
  }

  .image-wrapper img.full.loaded {
    opacity: 1;
    transition: opacity 0.2s ease;
  }

  .status {
    position: absolute;
    bottom: var(--fd-space-4, 16px);
    left: 50%;
    transform: translateX(-50%);
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 6px 12px;
    border-radius: 999px;
    background: rgba(0, 0, 0, 0.6);
    color: #fff;
    font-size: 13px;
    font-family: var(--fd-font-family, sans-serif);
    white-space: nowrap;
    z-index: 2;
    pointer-events: none;
  }

  .status:empty {
    display: none;
  }

  .spinner {
    position: absolute;
    bottom: var(--fd-space-4, 16px);
    left: 50%;
    width: 20px;
    height: 20px;
    margin-left: -10px;
    border: 2px solid rgba(255, 255, 255, 0.3);
    border-top-color: #fff;
    border-radius: 50%;
    animation: spin 0.8s linear infinite;
    z-index: 2;
    display: none;
  }

  :host([loading]) .spinner {
    display: block;
  }

  @keyframes spin {
    to { transform: rotate(360deg); }
  }

  @media (prefers-reduced-motion: reduce) {
    .image-wrapper img.full.loaded { transition: none; }
    .spinner { animation-duration: 2s; }
  }

  .counter {
    position: absolute;
    top: var(--fd-space-4, 16px);
    left: var(--fd-space-4, 16px);
    color: #fff;
    font-size: 14px;
    font-family: var(--fd-font-family, sans-serif);
    user-select: none;
    z-index: 2;
  }

  .info-btn {
    position: absolute;
    top: var(--fd-space-3, 12px);
    right: 80px;
    background: rgba(255, 255, 255, 0.1);
    border: none;
    color: #fff;
    width: 36px;
    height: 36px;
    border-radius: 50%;
    cursor: pointer;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 18px;
    font-family: serif;
    font-style: italic;
    font-weight: 600;
    z-index: 4;
    opacity: 0.7;
    transition: opacity 0.15s ease, background 0.15s ease;
  }

  .info-btn:hover, .info-btn.active { opacity: 1; background: rgba(255, 255, 255, 0.2); }

  .close-btn {
    position: absolute;
    top: var(--fd-space-3, 12px);
    right: var(--fd-space-4, 16px);
    background: rgba(255, 255, 255, 0.1);
    border: none;
    color: #fff;
    width: 36px;
    height: 36px;
    border-radius: 50%;
    cursor: pointer;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 22px;
    z-index: 4;
    opacity: 0.7;
    transition: opacity 0.15s ease, background 0.15s ease;
  }

  .close-btn:hover { opacity: 1; background: rgba(255, 255, 255, 0.2); }

  .nav-btn {
    position: absolute;
    top: 50%;
    transform: translateY(-50%);
    background: rgba(255, 255, 255, 0.1);
    border: none;
    color: #fff;
    width: 48px;
    height: 48px;
    border-radius: 50%;
    cursor: pointer;
    display: flex;
    align-items: center;
    justify-content: center;
    z-index: 2;
    opacity: 0.7;
    transition: opacity 0.15s ease, background 0.15s ease;
    padding: 0;
  }

  .nav-btn svg {
    width: 24px;
    height: 24px;
    fill: none;
    stroke: currentColor;
    stroke-width: 2;
    stroke-linecap: round;
    stroke-linejoin: round;
  }

  .nav-btn:hover {
    opacity: 1;
    background: rgba(255, 255, 255, 0.2);
  }

  .nav-prev {
    left: var(--fd-space-4, 16px);
  }

  .nav-next {
    right: var(--fd-space-4, 16px);
  }

  /* Mouse: arrows fade out when the mouse rests; clicking either half of the photo also moves. */
  :host([idle]) .nav-btn:not(:hover, :focus-visible) {
    opacity: 0;
    pointer-events: none;
    transition-duration: 0.4s;
  }

  @media (hover: hover) {
    .image-wrapper {
      cursor: pointer;
    }
  }

  /* Touch screens: swiping replaces the arrows. */
  @media (hover: none) and (pointer: coarse) {
    .nav-btn {
      display: none;
    }
  }

  .exif-panel {
    position: absolute;
    top: 0;
    right: 0;
    bottom: 0;
    width: 300px;
    background: rgba(0, 0, 0, 0.85);
    color: #fff;
    padding: var(--fd-space-6, 24px);
    font-family: var(--fd-font-family, sans-serif);
    transform: translateX(100%);
    transition: transform 0.25s ease;
    z-index: 3;
    overflow-y: auto;
    box-sizing: border-box;
  }

  .exif-panel.open {
    transform: translateX(0);
  }

  .exif-panel {
    touch-action: pan-y;
  }

  :host([controls-hidden]) .counter,
  :host([controls-hidden]) .info-btn,
  :host([controls-hidden]) .close-btn,
  :host([controls-hidden]) .nav-btn,
  :host([dragging]) .counter,
  :host([dragging]) .info-btn,
  :host([dragging]) .close-btn,
  :host([dragging]) .nav-btn {
    opacity: 0;
    pointer-events: none;
  }

  .exif-title {
    font-size: 18px;
    font-weight: 600;
    margin: 0 0 var(--fd-space-2, 8px) 0;
    color: #fff;
  }

  .exif-caption {
    font-size: 14px;
    color: rgba(255, 255, 255, 0.7);
    margin: 0 0 var(--fd-space-5, 20px) 0;
    line-height: 1.5;
  }

  .exif-row {
    display: flex;
    justify-content: space-between;
    padding: var(--fd-space-2, 8px) 0;
    border-bottom: 1px solid rgba(255, 255, 255, 0.1);
    font-size: 13px;
  }

  .exif-label {
    color: rgba(255, 255, 255, 0.5);
  }

  .exif-value {
    color: #fff;
    text-align: right;
  }
`);

class PhotoLightbox extends HTMLElement {
  private _photos: Photo[] = [];
  private _index = 0;
  private _exifOpen = false;
  private _preview!: HTMLImageElement;
  private _full!: HTMLImageElement;
  private _status!: HTMLElement;
  private _loadToken = 0;
  private _spinnerTimer = 0;
  private _counter!: HTMLElement;
  private _exifPanel!: HTMLElement;
  private _container!: HTMLElement;
  private _wrapper!: HTMLElement;
  private _peekPrev!: HTMLImageElement;
  private _peekNext!: HTMLImageElement;
  private _holdPeeks = false;
  private _drag: {
    id: number;
    x: number;
    y: number;
    time: number;
    axis: "" | "x" | "y";
    onImage: boolean;
    mouse: boolean;
  } | null = null;
  private _slideTimer = 0;
  private _idleTimer = 0;
  private _closeTimer = 0;
  private _queuedDir = 0;
  private _sliding = false;
  private _prevHtmlOverflow = "";
  private _savedScrollY = 0;
  private _scrollLocked = false;
  private _previouslyFocused: Element | null = null;
  private _ownsHistoryEntry = false;

  private _boundKeyHandler = this._onKeyDown.bind(this);
  private _boundTrapFocus = this._trapFocus.bind(this);
  private _boundPopState = this._onPopState.bind(this);
  private _boundPointerDown = this._onPointerDown.bind(this);
  private _boundPointerMove = this._onPointerMove.bind(this);
  private _boundPointerUp = this._onPointerUp.bind(this);
  private _boundPointerCancel = this._onPointerCancel.bind(this);

  constructor() {
    super();
    const shadow = this.attachShadow({ mode: "open" });
    shadow.adoptedStyleSheets = [styles];

    shadow.innerHTML = `
      <div class="backdrop"></div>
      <div class="container" role="dialog" aria-modal="true" aria-label="Photo lightbox">
        <span class="counter" aria-live="polite"></span>
        <button class="info-btn" aria-label="Toggle photo info">i</button>
        <button class="close-btn" aria-label="Close lightbox">&times;</button>
        <button class="nav-btn nav-prev" aria-label="Previous photo"><svg viewBox="0 0 24 24"><polyline points="15 18 9 12 15 6"/></svg></button>
        <img class="peek peek-prev" alt="" aria-hidden="true" draggable="false" hidden />
        <img class="peek peek-next" alt="" aria-hidden="true" draggable="false" hidden />
        <div class="image-wrapper">
          <img class="preview" alt="" aria-hidden="true" draggable="false" />
          <img class="full" alt="" draggable="false" />
        </div>
        <div class="spinner" aria-hidden="true"></div>
        <p class="status" role="status"></p>
        <button class="nav-btn nav-next" aria-label="Next photo"><svg viewBox="0 0 24 24"><polyline points="9 6 15 12 9 18"/></svg></button>
        <div class="exif-panel"></div>
      </div>
    `;

    this._preview = shadow.querySelector("img.preview")!;
    this._full = shadow.querySelector("img.full")!;
    this._status = shadow.querySelector(".status")!;
    this._counter = shadow.querySelector(".counter")!;
    this._exifPanel = shadow.querySelector(".exif-panel")!;
    this._container = shadow.querySelector(".container")!;
    this._wrapper = shadow.querySelector(".image-wrapper")!;
    this._peekPrev = shadow.querySelector(".peek-prev")!;
    this._peekNext = shadow.querySelector(".peek-next")!;

    shadow.querySelector(".info-btn")!.addEventListener("click", () => this._toggleExif());
    shadow.querySelector(".close-btn")!.addEventListener("click", () => this.close());
    shadow.querySelector(".nav-prev")!.addEventListener("click", () => this._go(-1));
    shadow.querySelector(".nav-next")!.addEventListener("click", () => this._go(1));

    this._container.addEventListener("pointerdown", this._boundPointerDown);
    this._container.addEventListener("pointermove", this._boundPointerMove);
    this._container.addEventListener("pointerup", this._boundPointerUp);
    this._container.addEventListener("pointercancel", this._boundPointerCancel);
    this._container.addEventListener("pointermove", (e) => e.pointerType === "mouse" && this._wake());
  }

  connectedCallback(): void {
    window.addEventListener("popstate", this._boundPopState);
  }

  open(index: number, photos: Photo[]): void {
    this._openView(index, photos);
    this._pushHistoryEntry();
  }

  close(): void {
    this._closeView();
    // Drop our history entry, so Back afterwards leaves the page as expected.
    if (this._ownsHistoryEntry && isLightboxState(history.state)) {
      this._ownsHistoryEntry = false;
      history.back();
    } else {
      this._ownsHistoryEntry = false;
      this._replaceUrl(null);
    }
  }

  private _openView(index: number, photos: Photo[]): void {
    this._previouslyFocused = document.activeElement;
    this._photos = photos;
    this._index = index;
    this._exifOpen = false;
    this._exifPanel.classList.remove("open");
    this.removeAttribute("controls-hidden");
    window.clearTimeout(this._closeTimer);
    this._wake();
    this._resetDrag();
    this.setAttribute("open", "");
    this._lockScroll();
    document.addEventListener("keydown", this._boundKeyHandler);
    document.addEventListener("keydown", this._boundTrapFocus);
    this._show();
    const closeBtn = this.shadowRoot!.querySelector<HTMLElement>(".close-btn");
    closeBtn?.focus();
  }

  private _closeView(): void {
    this.removeAttribute("open");
    window.clearTimeout(this._idleTimer);
    this._drag = null;
    this._sliding = false;
    this._holdPeeks = false;
    this._queuedDir = 0;
    this._wrapper.style.visibility = "";
    this.removeAttribute("dragging");
    window.clearTimeout(this._slideTimer);
    // Clear the photo once the fade-out is over, so it fades with the lightbox.
    window.clearTimeout(this._closeTimer);
    this._closeTimer = window.setTimeout(() => {
      if (this.hasAttribute("open")) return;
      this._resetImage();
      this._moveTrack(0);
      this.style.removeProperty("--backdrop-opacity");
    }, 300);
    this._unlockScroll(true);
    document.removeEventListener("keydown", this._boundKeyHandler);
    document.removeEventListener("keydown", this._boundTrapFocus);
    if (this._previouslyFocused instanceof HTMLElement) {
      this._previouslyFocused.focus({ preventScroll: true });
    }
    this._previouslyFocused = null;
  }

  disconnectedCallback(): void {
    // The router can remove the page (e.g. Back while open) without close() being called.
    window.removeEventListener("popstate", this._boundPopState);
    window.clearTimeout(this._closeTimer);
    window.clearTimeout(this._idleTimer);
    this._ownsHistoryEntry = false;
    this._unlockScroll(false);
    document.removeEventListener("keydown", this._boundKeyHandler);
    document.removeEventListener("keydown", this._boundTrapFocus);
  }

  // Lock on <html>, not <body>: index.html gives html/body `height: 100%` and
  // `overflow-x: clip`, so `overflow: hidden` on <body> shrinks the page to one screen.
  private _lockScroll(): void {
    if (this._scrollLocked) return;
    this._scrollLocked = true;
    this._savedScrollY = window.scrollY;
    this._prevHtmlOverflow = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
  }

  private _unlockScroll(restorePosition: boolean): void {
    if (!this._scrollLocked) return;
    this._scrollLocked = false;
    document.documentElement.style.overflow = this._prevHtmlOverflow;
    if (restorePosition && window.scrollY !== this._savedScrollY) {
      window.scrollTo({ top: this._savedScrollY, behavior: "instant" });
    }
  }

  private _pushHistoryEntry(): void {
    const photo = this._photos[this._index];
    if (!photo) return;
    this._ownsHistoryEntry = true;
    if (isLightboxState(history.state)) {
      // Reload or Forward onto an entry we made earlier: reuse it.
      this._replaceUrl(photo.id, history.state);
      return;
    }
    // A deep link (?photo=) becomes the plain page plus a lightbox entry on top.
    this._replaceUrl(null, history.state);
    const url = new URL(window.location.href);
    url.searchParams.set("photo", String(photo.id));
    history.pushState({ photoLightbox: true }, "", url.pathname + url.search);
  }

  private _replaceUrl(photoId: number | null, state: unknown = null): void {
    const url = new URL(window.location.href);
    if (photoId == null) url.searchParams.delete("photo");
    else url.searchParams.set("photo", String(photoId));
    history.replaceState(state, "", url.pathname + url.search);
  }

  private _onPopState(): void {
    const open = this.hasAttribute("open");
    if (open && !isLightboxState(history.state)) {
      // Back (button, gesture or key) while open: close without touching history again.
      this._ownsHistoryEntry = false;
      this._closeView();
    } else if (!open && isLightboxState(history.state) && this._photos.length) {
      // Forward onto a lightbox entry: open that photo again.
      const id = Number(new URLSearchParams(window.location.search).get("photo"));
      const index = this._photos.findIndex((p) => p.id === id);
      if (index >= 0) {
        this._ownsHistoryEntry = true;
        this._openView(index, this._photos);
      }
    }
  }

  private _navigate(dir: number): void {
    const len = this._photos.length;
    this._index = (this._index + dir + len) % len;
    this._show();
  }

  private _show(): void {
    const photo = this._photos[this._index];
    if (!photo) return;

    this._counter.textContent = `${this._index + 1} / ${this._photos.length}`;
    this._container.setAttribute("aria-label", `Photo lightbox, ${this._index + 1} of ${this._photos.length}`);
    this._updateExif(photo);

    this._loadImage(photo);

    if (this.hasAttribute("open")) this._replaceUrl(photo.id, history.state);
    this._preloadAdjacent();
    if (!this._holdPeeks) this._updatePeeks();
  }

  private _updatePeeks(): void {
    const len = this._photos.length;
    const pairs: [HTMLImageElement, number][] = [
      [this._peekPrev, -1],
      [this._peekNext, 1],
    ];
    for (const [peek, offset] of pairs) {
      const photo = len > 1 ? this._photos[(this._index + offset + len) % len] : undefined;
      peek.onload = null;
      if (!photo) {
        peek.hidden = true;
        peek.removeAttribute("src");
        continue;
      }
      peek.hidden = false;
      if (photo.width > 0 && photo.height > 0) peek.style.setProperty("--ar", String(photo.width / photo.height));
      const placeholder = this._placeholder(photo);
      peek.style.backgroundImage = placeholder ? `url("${placeholder}")` : "";
      const src = this._previewUrl(photo) || placeholder;
      if (!src) {
        peek.removeAttribute("src");
        continue;
      }
      peek.onload = () => {
        peek.style.backgroundImage = "";
      };
      peek.src = src;
      peek.decode().catch(() => {});
    }
  }

  private _loadImage(photo: Photo): void {
    this._resetImage();
    const token = this._loadToken;

    if (photo.width > 0 && photo.height > 0) this._setAspect(photo.width, photo.height);

    const placeholder = this._placeholder(photo);
    this._preview.style.backgroundImage = placeholder ? `url("${placeholder}")` : "";
    const previewSrc = this._previewUrl(photo) || placeholder;
    if (previewSrc) {
      this._preview.onload = () => {
        if (token !== this._loadToken) return;
        this._preview.style.backgroundImage = "";
        // Stored sizes can be wrong for older uploads; the file's own size wins.
        this._setAspect(this._preview.naturalWidth, this._preview.naturalHeight);
      };
      this._preview.src = previewSrc;
    }

    this._full.alt = photo.title || "";
    this._full.src = photo.url;
    this._spinnerTimer = window.setTimeout(() => {
      if (token === this._loadToken) this.setAttribute("loading", "");
    }, 400);
    this._full
      .decode()
      .then(() => {
        if (token !== this._loadToken) return;
        this._setAspect(this._full.naturalWidth, this._full.naturalHeight);
        this._full.classList.add("loaded");
        this._stopSpinner();
      })
      .catch(() => {
        if (token !== this._loadToken) return;
        this._stopSpinner();
        this._status.textContent = previewSrc ? "Couldn't load the full-size photo" : "Couldn't load this photo";
      });
  }

  private _resetImage(): void {
    this._loadToken++;
    this._stopSpinner();
    this._status.textContent = "";
    this._full.classList.remove("loaded");
    this._full.removeAttribute("src");
    this._preview.onload = null;
    this._preview.removeAttribute("src");
    this._preview.style.backgroundImage = "";
  }

  private _stopSpinner(): void {
    window.clearTimeout(this._spinnerTimer);
    this.removeAttribute("loading");
  }

  private _setAspect(width: number, height: number): void {
    if (width > 0 && height > 0) this._container.style.setProperty("--ar", String(width / height));
  }

  private _previewUrl(photo: Photo): string {
    return photo.thumbnailUrl && photo.thumbnailUrl !== photo.url ? photo.thumbnailUrl : "";
  }

  private _placeholder(photo: Photo): string {
    if (!photo.thumbhash) return "";
    try {
      return thumbHashBase64ToDataURL(photo.thumbhash);
    } catch {
      return "";
    }
  }

  private _preloadAdjacent(): void {
    const len = this._photos.length;
    const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
    const seen = new Set([this._index]);
    // Thumbnails: previous, next and two more ahead. Originals: previous and next only.
    for (const offset of [-1, 1, 2, 3]) {
      const i = (((this._index + offset) % len) + len) % len;
      if (seen.has(i)) continue;
      seen.add(i);
      const adj = this._photos[i];
      if (!adj) continue;
      const preview = this._previewUrl(adj);
      if (preview) new Image().src = preview;
      if (Math.abs(offset) === 1 && !connection?.saveData) new Image().src = adj.url;
    }
  }

  private _updateExif(photo: Photo): void {
    const exif = photo.exif || {};
    const infoRows: [string, unknown][] = [
      ["Location", photo.location],
      ["Category", photo.category],
      ["Tags", photo.tags?.length ? photo.tags.join(", ") : null],
    ];
    const exifRows: [string, unknown][] = [
      ["Camera", exif.Make && exif.Model ? `${exif.Make} ${exif.Model}` : exif.Make || exif.Model],
      ["Lens", exif.LensModel],
      ["Focal Length", exif.FocalLength],
      ["Aperture", exif.FNumber != null ? `ƒ/${String(exif.FNumber).replace(/^f\//, "")}` : null],
      ["Shutter Speed", exif.ExposureTime],
      ["ISO", exif.ISO],
      ["Date", exif.DateTimeOriginal],
    ];

    const filteredInfo = infoRows.filter(([, v]) => v != null && v !== "");
    const filteredExif = exifRows.filter(([, v]) => v != null && v !== "");

    this._exifPanel.innerHTML = `
      ${photo.title ? `<p class="exif-title">${this._esc(photo.title)}</p>` : ""}
      ${photo.caption ? `<p class="exif-caption">${this._esc(photo.caption)}</p>` : ""}
      ${filteredInfo.map(([label, value]) => `<div class="exif-row"><span class="exif-label">${label}</span><span class="exif-value">${this._esc(String(value))}</span></div>`).join("")}
      ${filteredInfo.length && filteredExif.length ? `<div style="height:8px;"></div>` : ""}
      ${filteredExif.map(([label, value]) => `<div class="exif-row"><span class="exif-label">${label}</span><span class="exif-value">${this._esc(String(value))}</span></div>`).join("")}
    `;
  }

  private _esc(s: string): string {
    const el = document.createElement("span");
    el.textContent = s;
    return el.innerHTML;
  }

  private _onKeyDown(e: KeyboardEvent): void {
    switch (e.key) {
      case "Escape":
        this.close();
        break;
      case "ArrowLeft":
        this._go(-1);
        break;
      case "ArrowRight":
        this._go(1);
        break;
      case "i":
        this._toggleExif();
        break;
    }
  }

  private _trapFocus(e: KeyboardEvent): void {
    if (e.key !== "Tab") return;
    const focusable = this.shadowRoot!.querySelectorAll<HTMLElement>('button, [tabindex]:not([tabindex="-1"])');
    if (focusable.length === 0) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    const active = this.shadowRoot!.activeElement as HTMLElement | null;
    if (e.shiftKey) {
      if (active === first || !active) {
        e.preventDefault();
        last.focus();
      }
    } else {
      if (active === last || !active) {
        e.preventDefault();
        first.focus();
      }
    }
  }

  private _toggleExif(): void {
    this._exifOpen = !this._exifOpen;
    this._exifPanel.classList.toggle("open", this._exifOpen);
    this.shadowRoot!.querySelector(".info-btn")?.classList.toggle("active", this._exifOpen);
  }

  private _onPointerDown(e: PointerEvent): void {
    if (!e.isPrimary || e.button !== 0 || this._drag) return;
    const path = e.composedPath();
    const skip = (el: EventTarget) => el instanceof HTMLButtonElement || el === this._exifPanel || el === this._counter;
    if (path.some(skip)) return;
    if (this._sliding) {
      // A click while the photo is still moving: queue the next move rather than drop it.
      if (e.pointerType === "mouse" && !this._exifOpen) this._go(e.clientX < window.innerWidth / 2 ? -1 : 1);
      return;
    }
    this._drag = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      time: performance.now(),
      axis: "",
      onImage: path.some((el) => el instanceof HTMLImageElement),
      mouse: e.pointerType === "mouse",
    };
    this._container.setPointerCapture(e.pointerId);
  }

  private _onPointerMove(e: PointerEvent): void {
    const drag = this._drag;
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x;
    const dy = e.clientY - drag.y;
    if (!drag.axis) {
      if (Math.hypot(dx, dy) < 10) return;
      drag.axis = Math.abs(dx) > Math.abs(dy) ? "x" : "y";
      this._wrapper.style.transition = "none";
      this.setAttribute("dragging", "");
    }
    if (drag.axis === "x") {
      this._moveTrack(dx);
    } else {
      // Down follows the finger; up only gives a little.
      const y = dy > 0 ? dy : dy / 4;
      const scale = 1 - Math.min(Math.max(y, 0) / window.innerHeight, 1) * 0.25;
      this._wrapper.style.transform = `translateY(${y}px) scale(${scale})`;
      this.style.setProperty("--backdrop-opacity", String(1 - Math.min(Math.max(y, 0) / 400, 0.6)));
    }
  }

  private _onPointerUp(e: PointerEvent): void {
    const drag = this._drag;
    if (!drag || e.pointerId !== drag.id) return;
    this._drag = null;
    this.removeAttribute("dragging");
    const dx = e.clientX - drag.x;
    const dy = e.clientY - drag.y;
    const dt = Math.max(performance.now() - drag.time, 1);

    if (!drag.axis) {
      if (dt < 500) this._onTap(drag.onImage, drag.mouse ? e.clientX : null);
      return;
    }
    if (drag.axis === "x" && (Math.abs(dx) > window.innerWidth * 0.2 || Math.abs(dx) / dt > 0.4)) {
      this._slide(dx < 0 ? 1 : -1, dx, dt);
    } else if (drag.axis === "y" && (dy > 120 || dy / dt > 0.5)) {
      this._dismissDown(dy, dt);
    } else {
      this._snapBack();
    }
  }

  private _onPointerCancel(e: PointerEvent): void {
    if (!this._drag || e.pointerId !== this._drag.id) return;
    this._drag = null;
    this.removeAttribute("dragging");
    this._snapBack();
  }

  /** mouseX is set for a mouse click: there each half of the photo goes back or forward. */
  private _onTap(onImage: boolean, mouseX: number | null): void {
    if (this._exifOpen) {
      this._toggleExif();
    } else if (onImage && mouseX != null) {
      const box = this._wrapper.getBoundingClientRect();
      this._go(mouseX < box.left + box.width / 2 ? -1 : 1);
    } else if (onImage) {
      this.toggleAttribute("controls-hidden");
    } else {
      this.close();
    }
  }

  /** Previous/next from a button or arrow key, with the same slide as a swipe. */
  private _go(dir: number): void {
    if (this._drag) return;
    if (this._sliding) {
      this._queuedDir = dir;
      return;
    }
    this._slide(dir);
  }

  private _dismissDown(dy: number, dt: number): void {
    if (!this._reducedMotion()) {
      const speed = Math.max(dy / dt, 1);
      const ms = Math.round(Math.min(250, Math.max(120, (window.innerHeight - dy) / speed)));
      this._wrapper.style.transition = `transform ${ms}ms ${SLIDE_EASE}`;
      this._wrapper.style.transform = `translateY(${window.innerHeight}px) scale(0.75)`;
    }
    this.close();
  }

  private _slide(dir: number, dx = 0, dt = 1): void {
    if (this._photos.length < 2) {
      this._snapBack();
      return;
    }
    if (this._reducedMotion()) {
      this._resetDrag();
      this._navigate(dir);
      return;
    }
    const step = window.innerWidth + PEEK_GAP;
    const remaining = Math.max(step - Math.abs(dx), 0);
    const speed = Math.max(Math.abs(dx) / dt, 1.5);
    const ms = Math.round(Math.min(320, Math.max(140, remaining / speed)));
    this._sliding = true;
    this._moveTrack(-dir * step, ms, SLIDE_EASE);
    window.clearTimeout(this._slideTimer);
    this._slideTimer = window.setTimeout(() => this._finishSlide(dir), ms);
  }

  private _finishSlide(dir: number): void {
    // Keep the incoming peek in place until the new photo can paint.
    const w = this._wrapper;
    this._holdPeeks = true;
    w.style.visibility = "hidden";
    w.style.transition = "none";
    w.style.transform = "";
    this._navigate(dir);
    const never = () => new Promise<void>(() => {});
    const ready: Promise<unknown>[] = [this._full.decode().catch(never), new Promise((r) => window.setTimeout(r, 400))];
    if (this._preview.getAttribute("src")) ready.push(this._preview.decode().catch(never));
    void Promise.race(ready).then(() => {
      if (!this._holdPeeks) return;
      this._releasePeeks();
    });
  }

  private _releasePeeks(): void {
    this._holdPeeks = false;
    this._sliding = false;
    this._wrapper.style.visibility = "";
    this._moveTrack(0);
    this._updatePeeks();
    const queued = this._queuedDir;
    this._queuedDir = 0;
    if (queued) {
      // Apply the reset positions first, or the peeks would animate from where they were.
      void this._container.offsetWidth;
      this._slide(queued);
    }
  }

  /** Moves the photo and both peeks together by x px. */
  private _moveTrack(x: number, ms = 0, ease = "ease-out"): void {
    const transition = ms ? `transform ${ms}ms ${ease}` : "none";
    const step = window.innerWidth + PEEK_GAP;
    this._wrapper.style.transition = transition;
    this._wrapper.style.transform = x ? `translateX(${x}px)` : "";
    this._peekPrev.style.transition = transition;
    this._peekPrev.style.transform = `translate(-50%, -50%) translateX(${x - step}px)`;
    this._peekNext.style.transition = transition;
    this._peekNext.style.transform = `translate(-50%, -50%) translateX(${x + step}px)`;
  }

  private _snapBack(): void {
    this._moveTrack(0, this._reducedMotion() ? 0 : 200);
    this.style.removeProperty("--backdrop-opacity");
  }

  private _resetDrag(): void {
    this._drag = null;
    this._sliding = false;
    window.clearTimeout(this._slideTimer);
    this._holdPeeks = false;
    this._queuedDir = 0;
    this._wrapper.style.visibility = "";
    this.removeAttribute("dragging");
    this._moveTrack(0);
    this.style.removeProperty("--backdrop-opacity");
  }

  /** Shows the arrows again and hides them after 2 s without mouse movement. */
  private _wake(): void {
    this.removeAttribute("idle");
    window.clearTimeout(this._idleTimer);
    this._idleTimer = window.setTimeout(() => {
      if (this.hasAttribute("open")) this.setAttribute("idle", "");
    }, 2000);
  }

  private _reducedMotion(): boolean {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  }
}

function isLightboxState(state: unknown): boolean {
  return typeof state === "object" && state !== null && (state as { photoLightbox?: unknown }).photoLightbox === true;
}

customElements.define("photo-lightbox", PhotoLightbox);

export { PhotoLightbox };
