import type { Photo } from "./photo-types.js";
import { thumbHashBase64ToDataURL } from "../lib/thumbhash.js";
import { formatAperture, formatCamera, formatExifDate, formatShutter } from "../lib/exif-format.js";
import { displaySrcset } from "../lib/thumb-variants.js";

const PEEK_GAP = 24;
const SLIDE_EASE = "cubic-bezier(0.2, 0.8, 0.2, 1)";
const SHEET_EDGE_ZONE = 48;
const MAX_ZOOM = 4;
const DOUBLE_TAP_ZOOM = 2.5;

// A typed --panel-space can be transitioned, so the photo, title and arrows move together.
// @property is ignored inside shadow roots, so it is registered on the document.
try {
  CSS.registerProperty({ name: "--panel-space", syntax: "<length>", inherits: true, initialValue: "0px" });
} catch {
  // Already registered, or not supported: the panel still opens, without the shared motion.
}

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

  :host([instant]),
  :host([instant]) * {
    transition: none !important;
  }

  .backdrop {
    position: absolute;
    inset: 0;
    background: #000;
    opacity: var(--backdrop-opacity, 1);
  }

  .container {
    --panel-space: 0px;
    --caption-space: 0px;
    --photo-top: 0px;
    position: relative;
    width: 100%;
    height: 100%;
    display: flex;
    align-items: center;
    justify-content: center;
    box-sizing: border-box;
    padding-right: var(--panel-space);
    padding-top: var(--photo-top);
    padding-bottom: var(--caption-space);
    transition:
      --panel-space 0.25s ease,
      padding 0.25s ease;
    /* Swipes are handled in script; the info panel keeps its own scrolling. */
    touch-action: none;
    user-select: none;
    -webkit-user-select: none;
    overflow: hidden;
  }

  /* Previous and next photos, parked one screen away and moved with the swipe. */
  .peek {
    position: absolute;
    /* Middle of the space between --photo-top and the title band, like the photo. */
    top: calc(50% + (var(--photo-top) - var(--caption-space)) / 2);
    left: calc(50% - var(--panel-space) / 2);
    width: min(
      calc(var(--screen-w, 100vw) - var(--panel-space)),
      calc((var(--screen-h, 100vh) - var(--photo-top) - var(--caption-space)) * var(--ar, 1.5))
    );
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

  /* Same bottom inset as .caption, so the photo stops above the title. */
  .container.has-caption {
    --caption-space: calc(48px + env(safe-area-inset-bottom, 0px));
    /* Same as the gap between the photo and the title: 48px band - 12px offset - 15px line. */
    --photo-top: 21px;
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
    width: min(
      calc(var(--screen-w, 100vw) - var(--panel-space)),
      calc((var(--screen-h, 100vh) - var(--photo-top) - var(--caption-space)) * var(--ar, 1.5))
    );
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

  /* Pinch zoom moves all layers together. */
  .image-wrapper img {
    transform: translate(var(--zx, 0px), var(--zy, 0px)) scale(var(--zs, 1));
  }

  :host([zoom-settling]) .image-wrapper img.full,
  :host([zoom-settling]) .image-wrapper img.preview,
  :host([zoom-settling]) .image-wrapper img.zoom {
    transition:
      transform 220ms cubic-bezier(0.2, 0.8, 0.2, 1),
      opacity 0.2s ease;
  }

  :host([zoomed]) .caption {
    opacity: 0;
  }

  .image-wrapper img.full {
    opacity: 0;
  }

  .image-wrapper img.full.loaded {
    opacity: 1;
    transition: opacity 0.2s ease;
  }

  /* The original, loaded on top of the display size once the photo is zoomed. */
  .image-wrapper img.zoom {
    opacity: 0;
  }

  .image-wrapper img.zoom:not([src]) {
    visibility: hidden;
  }

  .image-wrapper img.zoom.loaded {
    opacity: 1;
    transition: opacity 0.2s ease;
  }

  .caption {
    position: absolute;
    bottom: calc(12px + env(safe-area-inset-bottom, 0px));
    left: calc(50% - var(--panel-space) / 2);
    transform: translateX(-50%);
    max-width: calc(90vw - var(--panel-space));
    margin: 0;
    color: rgba(255, 255, 255, 0.85);
    font-size: 13px;
    font-family: var(--fd-font-family, sans-serif);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    pointer-events: none;
    z-index: 2;
    transition: opacity 0.2s ease;
  }

  .caption:empty {
    display: none;
  }

  /* Hidden until the next photo is in place, so the old title doesn't come back mid-slide. */
  :host([dragging]) .caption,
  :host([sliding]) .caption {
    opacity: 0;
    transition: none;
  }

  .status {
    position: absolute;
    bottom: calc(var(--caption-space) + var(--fd-space-4, 16px));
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
    bottom: calc(var(--caption-space) + var(--fd-space-4, 16px));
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
    .image-wrapper img.full.loaded,
    .image-wrapper img.zoom.loaded { transition: none; }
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

  /* Left of the info button, same size and spacing as info → close. */
  .share-btn {
    position: absolute;
    top: var(--fd-space-3, 12px);
    right: 128px;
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
    padding: 0;
    z-index: 4;
    opacity: 0.7;
    transition: opacity 0.15s ease, background 0.15s ease;
  }

  .share-btn[hidden] { display: none; }

  .share-btn:hover { opacity: 1; background: rgba(255, 255, 255, 0.2); }

  .share-btn svg {
    width: 18px;
    height: 18px;
    fill: none;
    stroke: currentColor;
    stroke-width: 2;
    stroke-linecap: round;
    stroke-linejoin: round;
  }

  .share-note {
    position: absolute;
    top: calc(var(--fd-space-3, 12px) + 44px);
    right: var(--fd-space-4, 16px);
    padding: 6px 12px;
    border-radius: 999px;
    background: rgba(0, 0, 0, 0.6);
    color: #fff;
    font-size: 13px;
    font-family: var(--fd-font-family, sans-serif);
    white-space: nowrap;
    z-index: 4;
    pointer-events: none;
  }

  .share-note:empty { display: none; }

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
    right: calc(var(--panel-space) + var(--fd-space-4, 16px));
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
    width: 320px;
    background: #111;
    color: #fff;
    padding: 64px var(--fd-space-6, 24px) var(--fd-space-6, 24px);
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

  /* Desktop: the photo moves aside instead of being covered. */
  .container.exif-open {
    --panel-space: 320px;
  }

  /* Phone: the panel is a sheet from the bottom. */
  @media (max-width: 640px) {
    .container.exif-open {
      --panel-space: 0px;
    }

    .exif-panel {
      top: auto;
      left: 0;
      width: auto;
      max-height: 60vh;
      padding: 28px 20px calc(20px + env(safe-area-inset-bottom, 0px));
      border-radius: 16px 16px 0 0;
      transform: translateY(100%);
    }

    .exif-panel::before {
      content: "";
      position: absolute;
      top: 10px;
      left: 50%;
      width: 36px;
      height: 4px;
      margin-left: -18px;
      border-radius: 2px;
      background: rgba(255, 255, 255, 0.3);
    }

    .exif-panel.open {
      transform: translateY(0);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .container, .exif-panel { transition: none; }
  }

  .exif-panel {
    touch-action: pan-y;
  }

  :host([controls-hidden]) .counter,
  :host([controls-hidden]) .info-btn,
  :host([controls-hidden]) .share-btn,
  :host([controls-hidden]) .close-btn,
  :host([controls-hidden]) .nav-btn,
  :host([dragging]) .counter,
  :host([dragging]) .info-btn,
  :host([dragging]) .share-btn,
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
  private _original!: HTMLImageElement;
  private _status!: HTMLElement;
  private _loadToken = 0;
  private _spinnerTimer = 0;
  private _counter!: HTMLElement;
  private _exifPanel!: HTMLElement;
  private _container!: HTMLElement;
  private _caption!: HTMLElement;
  private _wrapper!: HTMLElement;
  private _peekPrev!: HTMLImageElement;
  private _peekNext!: HTMLImageElement;
  private _holdPeeks = false;
  private _drag: {
    id: number;
    x: number;
    y: number;
    time: number;
    axis: "" | "x" | "y" | "up" | "pan";
    onImage: boolean;
    mouse: boolean;
    zx: number;
    zy: number;
  } | null = null;
  private _slideTimer = 0;
  private _idleTimer = 0;
  private _closeTimer = 0;
  private _sheetDrag: { y: number; time: number; onHandle: boolean; active: boolean } | null = null;
  private _queuedDir = 0;
  private _zoom = { s: 1, x: 0, y: 0 };
  private _touches = new Map<number, { x: number; y: number }>();
  private _pinch: { d: number; s: number; x: number; y: number; mx: number; my: number } | null = null;
  private _lastTap: { t: number; x: number; y: number } | null = null;
  private _tapTimer = 0;
  private _zoomTimer = 0;
  private _prevHtmlOverflow = "";
  private _savedScrollY = 0;
  private _scrollLocked = false;
  private _previouslyFocused: Element | null = null;
  private _ownsHistoryEntry = false;
  private _shareNoteTimer = 0;

  private _boundKeyHandler = this._onKeyDown.bind(this);
  private _boundTrapFocus = this._trapFocus.bind(this);
  private _boundPopState = this._onPopState.bind(this);
  // The visible screen, in px: iPad Safari's 100vh includes the space under its toolbars.
  private _screenObserver = new ResizeObserver(([entry]) => {
    this._container.style.setProperty("--screen-w", `${entry.contentRect.width}px`);
    this._container.style.setProperty("--screen-h", `${entry.contentRect.height}px`);
  });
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
        <button class="share-btn" aria-label="Share photo" hidden><svg viewBox="0 0 24 24"><path d="M12 3v12"/><polyline points="7 8 12 3 17 8"/><path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7"/></svg></button>
        <button class="info-btn" aria-label="Toggle photo info">i</button>
        <p class="share-note" role="status"></p>
        <button class="close-btn" aria-label="Close lightbox">&times;</button>
        <button class="nav-btn nav-prev" aria-label="Previous photo"><svg viewBox="0 0 24 24"><polyline points="15 18 9 12 15 6"/></svg></button>
        <img class="peek peek-prev" alt="" aria-hidden="true" draggable="false" hidden />
        <img class="peek peek-next" alt="" aria-hidden="true" draggable="false" hidden />
        <div class="image-wrapper">
          <img class="preview" alt="" aria-hidden="true" draggable="false" />
          <img class="full" alt="" draggable="false" />
          <img class="zoom" alt="" aria-hidden="true" draggable="false" />
        </div>
        <p class="caption" aria-hidden="true"></p>
        <div class="spinner" aria-hidden="true"></div>
        <p class="status" role="status"></p>
        <button class="nav-btn nav-next" aria-label="Next photo"><svg viewBox="0 0 24 24"><polyline points="9 6 15 12 9 18"/></svg></button>
        <div class="exif-panel"></div>
      </div>
    `;

    this._preview = shadow.querySelector("img.preview")!;
    this._full = shadow.querySelector("img.full")!;
    this._original = shadow.querySelector("img.zoom")!;
    this._status = shadow.querySelector(".status")!;
    this._counter = shadow.querySelector(".counter")!;
    this._exifPanel = shadow.querySelector(".exif-panel")!;
    this._container = shadow.querySelector(".container")!;
    this._caption = shadow.querySelector(".caption")!;
    this._wrapper = shadow.querySelector(".image-wrapper")!;
    this._peekPrev = shadow.querySelector(".peek-prev")!;
    this._peekNext = shadow.querySelector(".peek-next")!;

    shadow.querySelector(".share-btn")!.addEventListener("click", () => void this._share());
    shadow.querySelector(".info-btn")!.addEventListener("click", () => this._toggleExif());
    shadow.querySelector(".close-btn")!.addEventListener("click", () => this.close());
    shadow.querySelector(".nav-prev")!.addEventListener("click", () => this._go(-1));
    shadow.querySelector(".nav-next")!.addEventListener("click", () => this._go(1));

    this._container.addEventListener("pointerdown", this._boundPointerDown);
    this._container.addEventListener("pointermove", this._boundPointerMove);
    this._container.addEventListener("pointerup", this._boundPointerUp);
    this._container.addEventListener("pointercancel", this._boundPointerCancel);
    this._container.addEventListener("pointermove", (e) => e.pointerType === "mouse" && this._wake());

    // Phone sheet: drag down to close. Touch events, so a pull at the top can stop the scroll.
    const panel = this._exifPanel;
    panel.addEventListener("touchstart", (e) => e.touches.length === 1 && this._sheetStart(e.touches[0].clientY), {
      passive: true,
    });
    panel.addEventListener("touchmove", (e) => this._sheetMove(e.touches[0].clientY) && e.preventDefault(), {
      passive: false,
    });
    panel.addEventListener("touchend", (e) => this._sheetEnd(e.changedTouches[0].clientY));
    panel.addEventListener("touchcancel", () => this._sheetEnd(null));
    panel.addEventListener("pointerdown", (e) => {
      if (e.pointerType !== "mouse" || e.button !== 0 || !this._sheetStart(e.clientY)) return;
      if (!this._sheetDrag?.onHandle) {
        this._sheetDrag = null;
        return;
      }
      panel.setPointerCapture(e.pointerId);
    });
    panel.addEventListener("pointermove", (e) => e.pointerType === "mouse" && this._sheetMove(e.clientY));
    panel.addEventListener("pointerup", (e) => e.pointerType === "mouse" && this._sheetEnd(e.clientY));
  }

  connectedCallback(): void {
    window.addEventListener("popstate", this._boundPopState);
    this._screenObserver.observe(this);
  }

  /** instant: appear already in place, with no fade or layout transition (a page loaded on a photo). */
  open(index: number, photos: Photo[], { instant = false }: { instant?: boolean } = {}): void {
    if (instant) {
      this.setAttribute("instant", "");
      requestAnimationFrame(() => requestAnimationFrame(() => this.removeAttribute("instant")));
    }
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
    // Follow focus into shadow roots, so closing returns to the grid tile, not its host.
    let active = document.activeElement;
    while (active?.shadowRoot?.activeElement) active = active.shadowRoot.activeElement;
    this._previouslyFocused = active;
    this._photos = photos;
    this._index = index;
    this._exifOpen = false;
    this._exifPanel.classList.remove("open");
    this._sheetDrag = null;
    this._exifPanel.style.transition = "";
    this._exifPanel.style.transform = "";
    this._container.classList.remove("exif-open");
    this.shadowRoot!.querySelector(".info-btn")?.classList.remove("active");
    this.removeAttribute("controls-hidden");
    window.clearTimeout(this._closeTimer);
    this._wake();
    this._resetDrag();
    this._touches.clear();
    this._pinch = null;
    this._lastTap = null;
    window.clearTimeout(this._tapTimer);
    this._shareBtn().hidden = !this._sharePath();
    this.setAttribute("open", "");
    this._lockScroll();
    document.addEventListener("keydown", this._boundKeyHandler);
    document.addEventListener("keydown", this._boundTrapFocus);
    this._show();
    const closeBtn = this.shadowRoot!.querySelector<HTMLElement>(".close-btn");
    closeBtn?.focus();
  }

  /** Tells the page which photo is showing (null: closed), e.g. to match the tab title. */
  private _emitPhotoChange(photo: Photo | null): void {
    this.dispatchEvent(new CustomEvent("photo-change", { detail: { photo } }));
  }

  private _closeView(): void {
    this.removeAttribute("open");
    this._emitPhotoChange(null);
    this._setShareNote("");
    window.clearTimeout(this._idleTimer);
    window.clearTimeout(this._tapTimer);
    this._pinch = null;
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
    this._screenObserver.disconnect();
    window.clearTimeout(this._tapTimer);
    window.clearTimeout(this._zoomTimer);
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
    // A deep link becomes the plain page plus a lightbox entry on top.
    this._replaceUrl(null, history.state);
    history.pushState({ photoLightbox: true }, "", this._photoUrl(photo.id));
  }

  private _replaceUrl(photoId: number | null, state: unknown = null): void {
    history.replaceState(state, "", this._photoUrl(photoId));
  }

  /**
   * Address of the page with a photo open (null: closed), as path + query. With a
   * photo-path attribute each photo has a path of its own (<photo-path>/<id>), else ?photo=<id>.
   */
  private _photoUrl(photoId: number | null): string {
    const url = new URL(window.location.href);
    url.searchParams.delete("photo");
    const base = this.getAttribute("photo-path");
    if (base) url.pathname = photoId == null ? base : `${base}/${photoId}`;
    else if (photoId != null) url.searchParams.set("photo", String(photoId));
    return url.pathname + url.search;
  }

  /** Where a photo's own page lives: photo-path, or share-path on pages that keep ?photo= (e.g. /map). */
  private _sharePath(): string | null {
    return this.getAttribute("photo-path") || this.getAttribute("share-path");
  }

  private _shareBtn(): HTMLButtonElement {
    return this.shadowRoot!.querySelector<HTMLButtonElement>(".share-btn")!;
  }

  /**
   * Touch screens get the system share sheet; elsewhere the link is copied, since a
   * desktop share sheet offers fewer places than pasting the link.
   */
  private async _share(): Promise<void> {
    const photo = this._photos[this._index];
    const base = this._sharePath();
    if (!photo || !base) return;
    const url = `${window.location.origin}${base}/${photo.id}`;
    if (navigator.share && matchMedia("(pointer: coarse)").matches) {
      try {
        await navigator.share({ title: photo.title || document.title, url });
        return;
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      this._setShareNote("Link copied");
    } catch {
      this._setShareNote("Couldn't copy the link");
    }
  }

  private _setShareNote(text: string): void {
    const note = this.shadowRoot!.querySelector<HTMLElement>(".share-note")!;
    note.textContent = text;
    window.clearTimeout(this._shareNoteTimer);
    if (text) this._shareNoteTimer = window.setTimeout(() => (note.textContent = ""), 2000);
  }

  /** The photo id in the current address, or null. */
  private _urlPhotoId(): number | null {
    const base = this.getAttribute("photo-path");
    const path = window.location.pathname;
    const fromPath = base && path.startsWith(`${base}/`) ? path.slice(base.length + 1) : "";
    const id = /^\d+$/.test(fromPath) ? fromPath : new URLSearchParams(window.location.search).get("photo");
    return id ? Number(id) : null;
  }

  private _onPopState(): void {
    const open = this.hasAttribute("open");
    if (open && !isLightboxState(history.state)) {
      // Back (button, gesture or key) while open: close without touching history again.
      this._ownsHistoryEntry = false;
      this._closeView();
    } else if (!open && isLightboxState(history.state) && this._photos.length) {
      // Forward onto a lightbox entry: open that photo again.
      const id = this._urlPhotoId();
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
    this._setZoom(1, 0, 0);

    this._loadImage(photo);

    if (this.hasAttribute("open")) {
      this._replaceUrl(photo.id, history.state);
      this._emitPhotoChange(photo);
    }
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
    const srcset = photo.thumbnailUrl ? displaySrcset(photo.thumbnailUrl, photo.url, photo.width) : "";
    if (srcset) {
      this._full.sizes = this._displaySizes(photo);
      this._full.srcset = srcset;
    }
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
    this._full.removeAttribute("srcset");
    this._full.removeAttribute("sizes");
    this._full.removeAttribute("src");
    this._original.classList.remove("loaded");
    this._original.removeAttribute("src");
    this._preview.onload = null;
    this._preview.removeAttribute("src");
    this._preview.style.backgroundImage = "";
  }

  private _stopSpinner(): void {
    window.clearTimeout(this._spinnerTimer);
    this.removeAttribute("loading");
  }

  /** `sizes` for the photo: its width on screen, as the .image-wrapper img rule lays it out. */
  private _displaySizes(photo: Photo): string {
    const ar = photo.width > 0 && photo.height > 0 ? photo.width / photo.height : 1.5;
    return `${Math.ceil(Math.min(window.innerWidth, window.innerHeight * ar))}px`;
  }

  /**
   * Loads the original into the zoom layer, when the photo shows the display size.
   * It fades in over the display size once decoded; until then the zoom shows that.
   */
  private _loadOriginal(): void {
    const photo = this._photos[this._index];
    if (!photo || !this._full.srcset || this._original.getAttribute("src")) return;
    if (this._full.currentSrc === new URL(photo.url, location.href).href) return;
    const token = this._loadToken;
    this._original.src = photo.url;
    this._original
      .decode()
      .then(() => {
        if (token !== this._loadToken) return;
        this._setAspect(this._original.naturalWidth, this._original.naturalHeight);
        this._original.classList.add("loaded");
      })
      .catch(() => {});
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
    // Thumbnails: previous, next and two more ahead. Display size: previous and next only.
    for (const offset of [-1, 1, 2, 3]) {
      const i = (((this._index + offset) % len) + len) % len;
      if (seen.has(i)) continue;
      seen.add(i);
      const adj = this._photos[i];
      if (!adj) continue;
      const preview = this._previewUrl(adj);
      if (preview) new Image().src = preview;
      if (Math.abs(offset) !== 1 || connection?.saveData) continue;
      const srcset = adj.thumbnailUrl ? displaySrcset(adj.thumbnailUrl, adj.url, adj.width) : "";
      if (!srcset) continue;
      // Same choice as _loadImage makes: the display file, or the original where the screen needs more pixels.
      const img = new Image();
      img.sizes = this._displaySizes(adj);
      img.srcset = srcset;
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
      ["Camera", formatCamera(exif.Make, exif.Model)],
      ["Lens", exif.LensModel],
      ["Focal Length", exif.FocalLength],
      ["Aperture", formatAperture(exif.FNumber)],
      ["Shutter Speed", formatShutter(exif.ExposureTime)],
      ["ISO", exif.ISO],
      ["Date", formatExifDate(exif.DateTimeOriginal)],
    ];

    this._caption.textContent = photo.title || "";
    this._container.classList.toggle("has-caption", Boolean(photo.title));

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
        if (this._exifOpen) this._toggleExif();
        else this.close();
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
    const focusable = this.shadowRoot!.querySelectorAll<HTMLElement>(
      'button:not([hidden]), [tabindex]:not([tabindex="-1"])',
    );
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
    this._container.classList.toggle("exif-open", this._exifOpen);
    this.shadowRoot!.querySelector(".info-btn")?.classList.toggle("active", this._exifOpen);
  }

  private _isSheet(): boolean {
    return window.matchMedia("(max-width: 640px)").matches;
  }

  private _sheetStart(y: number): boolean {
    this._sheetDrag = null;
    if (!this._exifOpen || !this._isSheet()) return false;
    const onHandle = y - this._exifPanel.getBoundingClientRect().top < 32;
    if (!onHandle && this._exifPanel.scrollTop > 0) return false;
    this._sheetDrag = { y, time: performance.now(), onHandle, active: false };
    return true;
  }

  /** Returns true while the sheet follows the finger (the caller then blocks scrolling). */
  private _sheetMove(y: number): boolean {
    const drag = this._sheetDrag;
    if (!drag) return false;
    const dy = y - drag.y;
    if (!drag.active) {
      if (dy < -6 && !drag.onHandle) this._sheetDrag = null;
      if (dy <= 6) return drag.onHandle || dy > 0;
      drag.active = true;
      this._exifPanel.style.transition = "none";
    }
    this._exifPanel.style.transform = `translateY(${Math.max(dy, 0)}px)`;
    return true;
  }

  private _sheetEnd(y: number | null): void {
    const drag = this._sheetDrag;
    this._sheetDrag = null;
    if (!drag?.active) return;
    const panel = this._exifPanel;
    const dy = y == null ? 0 : y - drag.y;
    const dt = Math.max(performance.now() - drag.time, 1);
    const dismiss = dy > 80 || dy / dt > 0.5;
    let ms = dismiss ? Math.round(Math.min(250, Math.max(120, (panel.offsetHeight - dy) / Math.max(dy / dt, 1)))) : 200;
    if (this._reducedMotion()) ms = 0;
    panel.style.transition = ms ? `transform ${ms}ms ${SLIDE_EASE}` : "none";
    panel.style.transform = "";
    if (dismiss) this._toggleExif();
    window.setTimeout(() => {
      if (!this._sheetDrag) panel.style.transition = "";
    }, ms);
  }

  private _onPointerDown(e: PointerEvent): void {
    if (e.button !== 0) return;
    const path = e.composedPath();
    const skip = (el: EventTarget) => el instanceof HTMLButtonElement || el === this._exifPanel || el === this._counter;
    if (path.some(skip)) return;
    if (e.pointerType === "touch") {
      this._touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this._touches.size === 2) {
        this._startPinch();
        return;
      }
    }
    if (!e.isPrimary || this._drag || this._pinch) return;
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
      zx: 0,
      zy: 0,
    };
    this._container.setPointerCapture(e.pointerId);
  }

  private _onPointerMove(e: PointerEvent): void {
    if (this._touches.has(e.pointerId)) this._touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (this._pinch) {
      if (this._touches.size >= 2) this._movePinch();
      return;
    }
    const drag = this._drag;
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x;
    const dy = e.clientY - drag.y;
    if (!drag.axis) {
      if (Math.hypot(dx, dy) < 10) return;
      drag.axis = Math.abs(dx) > Math.abs(dy) ? "x" : "y";
      if (this._zoom.s > 1) {
        drag.axis = "pan";
        drag.zx = this._zoom.x;
        drag.zy = this._zoom.y;
      } else if (drag.axis === "y" && this._canSwipeUpSheet(drag, dx, dy)) {
        drag.axis = "up";
        this._exifPanel.style.transition = "none";
      }
      this._wrapper.style.transition = "none";
      this.setAttribute("dragging", "");
    }
    if (drag.axis === "pan") {
      // Past the photo's edge the pan slows down, then springs back on release.
      const [bx, by] = this._zoomBounds(this._zoom.s);
      const give = (v: number, [lo, hi]: number[]) => (v < lo ? lo + (v - lo) / 3 : v > hi ? hi + (v - hi) / 3 : v);
      this._setZoom(this._zoom.s, give(drag.zx + dx, bx), give(drag.zy + dy, by));
    } else if (drag.axis === "x") {
      this._moveTrack(dx);
    } else if (drag.axis === "up") {
      // The sheet comes up with the finger from its closed position.
      this._exifPanel.style.transform = `translateY(${Math.max(this._exifPanel.offsetHeight + dy, 0)}px)`;
    } else {
      // Down follows the finger; up only gives a little.
      const y = dy > 0 ? dy : dy / 4;
      const scale = 1 - Math.min(Math.max(y, 0) / window.innerHeight, 1) * 0.25;
      this._wrapper.style.transform = `translateY(${y}px) scale(${scale})`;
      this.style.setProperty("--backdrop-opacity", String(1 - Math.min(Math.max(y, 0) / 400, 0.6)));
    }
  }

  private _onPointerUp(e: PointerEvent): void {
    this._touches.delete(e.pointerId);
    if (this._pinch) {
      if (this._touches.size < 2) this._endPinch();
      return;
    }
    const drag = this._drag;
    if (!drag || e.pointerId !== drag.id) return;
    this._drag = null;
    this.removeAttribute("dragging");
    const dx = e.clientX - drag.x;
    const dy = e.clientY - drag.y;
    const dt = Math.max(performance.now() - drag.time, 1);

    if (!drag.axis) {
      if (dt < 500) this._onTap(drag.onImage, drag.mouse, e.clientX, e.clientY);
      return;
    }
    if (drag.axis === "pan") {
      this._settleZoom(this._zoom.s, this._zoom.x, this._zoom.y);
    } else if (drag.axis === "x" && (Math.abs(dx) > window.innerWidth * 0.2 || Math.abs(dx) / dt > 0.4)) {
      this._slide(dx < 0 ? 1 : -1, dx, dt);
    } else if (drag.axis === "up") {
      this._settleSwipeUp(-dy, dt);
    } else if (drag.axis === "y" && (dy > 120 || dy / dt > 0.5)) {
      this._dismissDown(dy, dt);
    } else {
      this._snapBack();
    }
  }

  private _onPointerCancel(e: PointerEvent): void {
    this._touches.delete(e.pointerId);
    if (this._pinch) {
      if (this._touches.size < 2) this._endPinch();
      return;
    }
    if (!this._drag || e.pointerId !== this._drag.id) return;
    const axis = this._drag.axis;
    this._drag = null;
    this.removeAttribute("dragging");
    if (axis === "up") this._settleSwipeUp(0, 1);
    else if (axis === "pan") this._settleZoom(this._zoom.s, this._zoom.x, this._zoom.y);
    else this._snapBack();
  }

  /** Centre of the photo's untransformed box, in viewport coordinates. */
  private _zoomCenter(): { x: number; y: number } {
    const box = this._container.getBoundingClientRect();
    const w = this._wrapper;
    return { x: box.left + w.offsetLeft + w.offsetWidth / 2, y: box.top + w.offsetTop + w.offsetHeight / 2 };
  }

  /** How far the zoomed photo may move on each axis while still covering the screen. */
  private _zoomBounds(s: number): [number, number][] {
    const box = this._container.getBoundingClientRect();
    const c = this._zoomCenter();
    const range = (lo: number, hi: number, centre: number, size: number): [number, number] =>
      size <= hi - lo ? [0, 0] : [hi - centre - size / 2, lo - centre + size / 2];
    return [
      range(box.left, box.right, c.x, this._full.offsetWidth * s),
      range(box.top, box.bottom, c.y, this._full.offsetHeight * s),
    ];
  }

  private _setZoom(s: number, x: number, y: number, animate = false): void {
    this._zoom = { s, x, y };
    window.clearTimeout(this._zoomTimer);
    if (animate && !this._reducedMotion()) {
      this.setAttribute("zoom-settling", "");
      this._zoomTimer = window.setTimeout(() => this.removeAttribute("zoom-settling"), 220);
    } else {
      this.removeAttribute("zoom-settling");
    }
    const w = this._wrapper.style;
    if (s === 1 && x === 0 && y === 0) {
      w.removeProperty("--zs");
      w.removeProperty("--zx");
      w.removeProperty("--zy");
    } else {
      w.setProperty("--zs", String(s));
      w.setProperty("--zx", `${x}px`);
      w.setProperty("--zy", `${y}px`);
    }
    this.toggleAttribute("zoomed", s > 1);
    if (s > 1) this._loadOriginal();
  }

  /** Brings the zoom back inside 1x to MAX_ZOOM and the photo back over the screen. */
  private _settleZoom(s: number, x: number, y: number): void {
    if (s <= 1.02) {
      this._setZoom(1, 0, 0, true);
      return;
    }
    if (s > MAX_ZOOM) {
      x *= MAX_ZOOM / s;
      y *= MAX_ZOOM / s;
      s = MAX_ZOOM;
    }
    const [bx, by] = this._zoomBounds(s);
    const clamp = (v: number, [lo, hi]: number[]) => Math.min(Math.max(v, lo), hi);
    this._setZoom(s, clamp(x, bx), clamp(y, by), true);
  }

  private _startPinch(): void {
    if (this._exifOpen || this._sliding) return;
    const drag = this._drag;
    if (drag) {
      // The first finger's swipe gives way to the pinch.
      this._drag = null;
      this.removeAttribute("dragging");
      if (drag.axis === "up") this._settleSwipeUp(0, 1);
      else if (drag.axis && drag.axis !== "pan") this._snapBack();
    }
    window.clearTimeout(this._tapTimer);
    this._lastTap = null;
    this._loadOriginal();
    const [a, b] = [...this._touches.values()];
    const c = this._zoomCenter();
    this._pinch = {
      d: Math.max(Math.hypot(a.x - b.x, a.y - b.y), 1),
      s: this._zoom.s,
      x: this._zoom.x,
      y: this._zoom.y,
      mx: (a.x + b.x) / 2 - c.x,
      my: (a.y + b.y) / 2 - c.y,
    };
    for (const id of this._touches.keys()) {
      if (!this._container.hasPointerCapture(id)) this._container.setPointerCapture(id);
    }
  }

  private _movePinch(): void {
    const p = this._pinch!;
    const [a, b] = [...this._touches.values()];
    const c = this._zoomCenter();
    const s = Math.min(Math.max((p.s * Math.hypot(a.x - b.x, a.y - b.y)) / p.d, 0.7), MAX_ZOOM * 1.25);
    // Keep the point that was under the fingers under them as they move apart and pan.
    const ux = (p.mx - p.x) / p.s;
    const uy = (p.my - p.y) / p.s;
    this._setZoom(s, (a.x + b.x) / 2 - c.x - ux * s, (a.y + b.y) / 2 - c.y - uy * s);
  }

  private _endPinch(): void {
    this._pinch = null;
    this._settleZoom(this._zoom.s, this._zoom.x, this._zoom.y);
  }

  /** Double tap: zoom in on that point, or back out when already zoomed. */
  private _toggleZoomAt(px: number, py: number): void {
    if (this._zoom.s > 1) {
      this._setZoom(1, 0, 0, true);
      return;
    }
    const c = this._zoomCenter();
    const s = DOUBLE_TAP_ZOOM;
    this._settleZoom(s, (px - c.x) * (1 - s), (py - c.y) * (1 - s));
  }

  /** A clearly upward touch swipe on a phone, not started at the bottom edge where the system gesture lives. */
  private _canSwipeUpSheet(drag: { y: number; mouse: boolean }, dx: number, dy: number): boolean {
    return (
      dy < 0 &&
      Math.abs(dy) > Math.abs(dx) * 1.5 &&
      !drag.mouse &&
      !this._exifOpen &&
      this._isSheet() &&
      drag.y < window.innerHeight - SHEET_EDGE_ZONE
    );
  }

  private _settleSwipeUp(dist: number, dt: number): void {
    const panel = this._exifPanel;
    const open = dist > 80 || dist / dt > 0.5;
    let ms = open
      ? Math.round(Math.min(250, Math.max(120, (panel.offsetHeight - dist) / Math.max(dist / dt, 1))))
      : 200;
    if (this._reducedMotion()) ms = 0;
    panel.style.transition = ms ? `transform ${ms}ms ${SLIDE_EASE}` : "none";
    panel.style.transform = "";
    if (open) this._toggleExif();
    window.setTimeout(() => {
      if (this._drag?.axis !== "up") panel.style.transition = "";
    }, ms);
  }

  /** A mouse click on either half of the photo goes back or forward; a touch tap shows or hides the controls. */
  private _onTap(onImage: boolean, mouse: boolean, x: number, y: number): void {
    if (this._exifOpen) {
      this._toggleExif();
    } else if (onImage && mouse) {
      const box = this._wrapper.getBoundingClientRect();
      this._go(x < box.left + box.width / 2 ? -1 : 1);
    } else if (onImage) {
      // Wait briefly, so a double tap zooms without flashing the controls.
      const last = this._lastTap;
      const now = performance.now();
      window.clearTimeout(this._tapTimer);
      if (last && now - last.t < 300 && Math.hypot(x - last.x, y - last.y) < 30) {
        this._lastTap = null;
        this._toggleZoomAt(x, y);
      } else {
        this._lastTap = { t: now, x, y };
        this._tapTimer = window.setTimeout(() => {
          this._lastTap = null;
          if (this.hasAttribute("open")) this.toggleAttribute("controls-hidden");
        }, 300);
      }
    } else {
      this.close();
    }
  }

  /** Previous/next from a button or arrow key, with the same slide as a swipe. */
  private _go(dir: number): void {
    if (this._drag || this._pinch) return;
    if (this._zoom.s > 1) this._setZoom(1, 0, 0);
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

  /** Reflected as [sliding], which the styles use to hide the title. */
  private get _sliding(): boolean {
    return this.hasAttribute("sliding");
  }

  private set _sliding(on: boolean) {
    this.toggleAttribute("sliding", on);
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
