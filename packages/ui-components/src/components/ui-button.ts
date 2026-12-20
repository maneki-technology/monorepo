import { defineCustomElement } from "../define-custom-element.js";
// ─── Type-safe property unions ───────────────────────────────────────────────

export type ButtonAction = "primary" | "secondary" | "destructive" | "info" | "contrast";
export type ButtonEmphasis = "bold" | "subtle" | "minimal";
export type ButtonSize = "s" | "m" | "l" | "xl";
export type ButtonShape = "basic" | "rounded";
export type ButtonIcon = "text-only" | "leading-icon" | "trailing-icon" | "icon-only";
export type ButtonStatus = "none" | "error" | "loading" | "success";
export type ButtonType = "button" | "submit" | "reset";

import {
  ACTIVE_BOLD,
  ACTIVE_SUBTLE,
  BORDER_FOCUS,
  BW_MD,
  BW_SM,
  HOVER_BOLD,
  HOVER_SUBTLE,
  RADIUS_PILL,
  RADIUS_LG,
  RADIUS_SM,
  RADIUS_MD,
  SP_0_5,
  SP_0_75,
  SP_1,
  SP_1_5,
  SP_2,
  SP_2_5,
  SP_3,
  SP_4,
  SURFACE_ACTION,
  SURFACE_ACTION_HOVER,
  SURFACE_ACTION_CONTRAST,
  SURFACE_CONTRAST,
  SURFACE_DESTRUCTIVE,
  SURFACE_DESTRUCTIVE_HOVER,
  SURFACE_PRIMARY,
  SURFACE_SUCCESS,
  SURFACE_TERTIARY,
  TEXT_PRIMARY,
  TEXT_ACTION_CONTRAST,
  TYPE_BODY_01,
  TYPE_BODY_02,
  TYPE_BODY_03,
} from "@maneki/foundation";
import "./ui-icon.js";
const WHITE = "#ffffff";
// ─── Styles ──────────────────────────────────────────────────────────────────

const STYLES = /* css */ `
  *,
  *::before,
  *::after {
    box-sizing: border-box;
  }

  :host {
    display: inline-block;
  }

  /* ── Base button ─────────────────────────────────────────────────────────── */

  button {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: ${SP_1};
    border-width: ${BW_SM};
    border-style: solid;
    border-color: transparent;
    cursor: pointer;
    user-select: none;
    -webkit-user-select: none;
    font-family: var(--ui-btn-font-family, "Geist", sans-serif);
    font-weight: var(--ui-btn-font-weight, 500);
    transition:
      background var(--ui-btn-transition-duration, 0.15s) ease,
      border-color var(--ui-btn-transition-duration, 0.15s) ease,
      box-shadow var(--ui-btn-transition-duration, 0.15s) ease,
      opacity var(--ui-btn-transition-duration, 0.15s) ease,
      transform var(--ui-btn-transition-duration, 0.15s) ease;
  }

  /* ── Size: m (default) ───────────────────────────────────────────────────── */

  :host button,
  :host([size="m"]) button {
    ${TYPE_BODY_02}
    padding: ${SP_0_75} ${SP_2};
  }

  :host([shape="rounded"]) button,
  :host([shape="rounded"][size="m"]) button {
    padding: ${SP_0_75} ${SP_2_5};
  }

  /* ── Size: s ─────────────────────────────────────────────────────────────── */

  :host([size="s"]) button {
    ${TYPE_BODY_03}
    padding: ${SP_0_5} ${SP_1_5};
  }

  :host([size="s"][shape="rounded"]) button {
    padding: ${SP_0_5} ${SP_1_5};
  }

  /* ── Size: l ─────────────────────────────────────────────────────────────── */

  :host([size="l"]) button {
    ${TYPE_BODY_01}
    padding: ${SP_1} ${SP_3};
  }

  :host([size="l"][shape="rounded"]) button {
    padding: ${SP_1} ${SP_3};
  }

  /* ── Size: xl ────────────────────────────────────────────────────────────── */

  :host([size="xl"]) button {
    ${TYPE_BODY_01}
    padding: ${SP_1_5} ${SP_4};
  }

  :host([size="xl"][shape="rounded"]) button {
    padding: ${SP_1_5} ${SP_4};
  }

  /* ── Icon-only padding (square) ──────────────────────────────────────────── */

  :host([icon="icon-only"]) button,
  :host([icon="icon-only"][size="m"]) button {
    padding: ${SP_0_75};
  }

  :host([icon="icon-only"][size="s"]) button {
    padding: ${SP_0_5};
  }

  :host([icon="icon-only"][size="l"]) button {
    padding: ${SP_1};
  }

  :host([icon="icon-only"][size="xl"]) button {
    padding: ${SP_1_5};
  }

  /* ── Shape ───────────────────────────────────────────────────────────────── */

  :host button {
    border-radius: var(--ui-btn-radius, ${RADIUS_LG});
  }

  :host([shape="rounded"]) button {
    border-radius: var(--ui-btn-radius, ${RADIUS_PILL});
  }

  :host([size="s"]) button {
    border-radius: var(--ui-btn-radius, ${RADIUS_MD});
  }

  /* ── Action × Emphasis: PRIMARY ──────────────────────────────────────────── */

  /* bold (default) */
  :host button,
  :host([action="primary"]) button,
  :host([action="primary"][emphasis="bold"]) button {
    background-color: var(--ui-btn-bg, ${SURFACE_ACTION});
    color: var(--ui-btn-color, ${WHITE});
    border-color: var(--ui-btn-border-color, ${SURFACE_ACTION});
  }

  /* subtle */
  :host([emphasis="subtle"]) button,
  :host([action="primary"][emphasis="subtle"]) button {
    background-color: transparent;
    color: var(--ui-btn-color, ${SURFACE_ACTION});
    border-color: var(--ui-btn-border-color, ${SURFACE_ACTION});
  }

  /* minimal */
  :host([emphasis="minimal"]) button,
  :host([action="primary"][emphasis="minimal"]) button {
    background-color: transparent;
    color: var(--ui-btn-color, ${SURFACE_ACTION});
    border-color: transparent;
  }

  /* ── Action × Emphasis: SECONDARY ────────────────────────────────────────── */

  :host([action="secondary"]) button,
  :host([action="secondary"][emphasis="bold"]) button {
    background-color: var(--ui-btn-bg, ${SURFACE_TERTIARY});
    color: var(--ui-btn-color, ${TEXT_PRIMARY});
    border-color: var(--ui-btn-border-color, ${SURFACE_TERTIARY});
  }

  :host([action="secondary"][emphasis="subtle"]) button {
    background-color: transparent;
    color: var(--ui-btn-color, ${TEXT_PRIMARY});
    border-color: var(--ui-btn-border-color, ${TEXT_PRIMARY});
  }

  :host([action="secondary"][emphasis="minimal"]) button {
    background-color: transparent;
    color: var(--ui-btn-color, ${TEXT_PRIMARY});
    border-color: transparent;
  }

  /* ── Action × Emphasis: DESTRUCTIVE ──────────────────────────────────────── */

  :host([action="destructive"]) button,
  :host([action="destructive"][emphasis="bold"]) button {
    background-color: var(--ui-btn-bg, ${SURFACE_DESTRUCTIVE});
    color: var(--ui-btn-color, ${WHITE});
    border-color: var(--ui-btn-border-color, ${SURFACE_DESTRUCTIVE});
  }

  :host([action="destructive"][emphasis="subtle"]) button {
    background-color: transparent;
    color: var(--ui-btn-color, ${SURFACE_DESTRUCTIVE});
    border-color: var(--ui-btn-border-color, ${SURFACE_DESTRUCTIVE});
  }

  :host([action="destructive"][emphasis="minimal"]) button {
    background-color: transparent;
    color: var(--ui-btn-color, ${SURFACE_DESTRUCTIVE});
    border-color: transparent;
  }

  /* ── Action × Emphasis: INFO ─────────────────────────────────────────────── */

  :host([action="info"]) button,
  :host([action="info"][emphasis="bold"]) button {
    background-color: var(--ui-btn-bg, ${SURFACE_ACTION_CONTRAST});
    color: var(--ui-btn-color, ${WHITE});
    border-color: var(--ui-btn-border-color, ${SURFACE_ACTION_CONTRAST});
  }

  :host([action="info"][emphasis="subtle"]) button {
    background-color: transparent;
    color: var(--ui-btn-color, ${TEXT_ACTION_CONTRAST});
    border-color: var(--ui-btn-border-color, ${TEXT_ACTION_CONTRAST});
  }

  :host([action="info"][emphasis="minimal"]) button {
    background-color: transparent;
    color: var(--ui-btn-color, ${TEXT_ACTION_CONTRAST});
    border-color: transparent;
  }

  /* ── Action × Emphasis: CONTRAST ─────────────────────────────────────────── */

  :host([action="contrast"]) button,
  :host([action="contrast"][emphasis="bold"]) button {
    background-color: var(--ui-btn-bg, ${SURFACE_PRIMARY});
    color: var(--ui-btn-color, ${SURFACE_CONTRAST});
    border-color: var(--ui-btn-border-color, ${SURFACE_PRIMARY});
  }

  :host([action="contrast"][emphasis="subtle"]) button {
    background-color: transparent;
    color: var(--ui-btn-color, ${WHITE});
    border-color: var(--ui-btn-border-color, ${WHITE});
  }

  :host([action="contrast"][emphasis="minimal"]) button {
    background-color: transparent;
    color: var(--ui-btn-color, ${WHITE});
    border-color: transparent;
  }

  /* ── Hover state ─────────────────────────────────────────────────────────── */

  /* bold hover — each action has its own hover */
  :host([action="primary"]:not([emphasis="subtle"]):not([emphasis="minimal"])) button:hover,
  :host(:not([action]):not([status]):not([emphasis="subtle"]):not([emphasis="minimal"])) button:hover,
  :host(:not([action])[status="none"]:not([emphasis="subtle"]):not([emphasis="minimal"])) button:hover {
    background-color: var(--ui-btn-bg-hover, ${SURFACE_ACTION_HOVER});
    background-image: none;
  }

  :host([action="destructive"]:not([emphasis="subtle"]):not([emphasis="minimal"])) button:hover {
    background-color: var(--ui-btn-bg-hover, ${SURFACE_DESTRUCTIVE_HOVER});
    background-image: none;
  }

  :host([action="secondary"]:not([emphasis="subtle"]):not([emphasis="minimal"])) button:hover {
    background-image: linear-gradient(${HOVER_BOLD}, ${HOVER_BOLD});
  }

  :host([action="info"]:not([emphasis="subtle"]):not([emphasis="minimal"])) button:hover {
    background-image: linear-gradient(rgba(255, 255, 255, 0.15), rgba(255, 255, 255, 0.15));
  }

  :host([action="contrast"]:not([emphasis="subtle"]):not([emphasis="minimal"])) button:hover {
    background-image: linear-gradient(${HOVER_BOLD}, ${HOVER_BOLD});
  }

  /* subtle/minimal hover — add a light fill */
  :host([emphasis="subtle"]) button:hover,
  :host([emphasis="minimal"]) button:hover {
    background-image: none;
    background-color: ${HOVER_SUBTLE};
  }

  /* ── Active state ────────────────────────────────────────────────────────── */

  button:active {
    background-image: linear-gradient(${ACTIVE_BOLD}, ${ACTIVE_BOLD});
    transform: scale(0.98);
  }

  :host([emphasis="subtle"]) button:active,
  :host([emphasis="minimal"]) button:active {
    background-image: none;
    background-color: ${ACTIVE_SUBTLE};
    transform: scale(0.98);
  }

  /* ── Focus-visible (double ring) ─────────────────────────────────────────── */

  button:focus-visible {
    outline: none;
    box-shadow: 0 0 0 var(--ui-ring-offset, ${BW_SM}) ${WHITE}, 0 0 0 var(--ui-ring-width, ${BW_MD}) ${BORDER_FOCUS};
  }

  :host([action="secondary"]) button:focus-visible {
    box-shadow: 0 0 0 var(--ui-ring-offset, ${BW_SM}) ${WHITE}, 0 0 0 var(--ui-ring-width, ${BW_MD}) ${TEXT_PRIMARY};
  }

  :host([action="destructive"]) button:focus-visible {
    box-shadow: 0 0 0 var(--ui-ring-offset, ${BW_SM}) ${WHITE}, 0 0 0 var(--ui-ring-width, ${BW_MD}) ${SURFACE_DESTRUCTIVE};
  }

  :host([action="info"]) button:focus-visible {
    box-shadow: 0 0 0 var(--ui-ring-offset, ${BW_SM}) ${WHITE}, 0 0 0 var(--ui-ring-width, ${BW_MD}) ${SURFACE_ACTION_CONTRAST};
  }

  :host([action="contrast"]) button:focus-visible {
    box-shadow: 0 0 0 var(--ui-ring-offset, ${BW_SM}) ${TEXT_PRIMARY}, 0 0 0 var(--ui-ring-width, ${BW_MD}) ${WHITE};
  }

  /* ── Disabled ────────────────────────────────────────────────────────────── */

  :host([disabled]) button {
    cursor: not-allowed;
    pointer-events: none;
    opacity: var(--ui-disabled-opacity, 0.3);
  }

  :host([disabled]) button ::slotted(*),
  :host([disabled]) button .status-icon {
    opacity: 0.8;
  }

  /* ── Icon slot visibility ────────────────────────────────────────────────── */

  .slot-icon-start,
  .slot-icon-end {
    display: none;
    align-items: center;
    justify-content: center;
    line-height: 0;
  }

  :host([icon="leading-icon"]) .slot-icon-start,
  :host([icon="icon-only"]) .slot-icon-start {
    display: inline-flex;
  }

  :host([icon="trailing-icon"]) .slot-icon-end {
    display: inline-flex;
  }

  /* Hide default text slot for icon-only */
  :host([icon="icon-only"]) .slot-text {
    display: none;
  }

  /* ── Status indicator ────────────────────────────────────────────────────── */

  .content-wrapper {
    display: contents;
  }

  .status-icon {
    display: none;
    align-items: center;
    justify-content: center;
    width: 20px;
    height: 20px;
    line-height: 0;
    --ui-icon-size: 20px;
  }

  :host([size="s"]) .status-icon {
    width: 16px;
    height: 16px;
    --ui-icon-size: 16px;
  }

  :host([size="l"]) .status-icon,
  :host([size="xl"]) .status-icon {
    width: 24px;
    height: 24px;
    --ui-icon-size: 24px;
  }

  /* When status is active, hide content visually but keep layout, overlay status icon */
  :host([status="error"]) .content-wrapper,
  :host([status="success"]) .content-wrapper,
  :host([status="loading"]) .content-wrapper {
    visibility: hidden;
  }

  :host([status="error"]) button,
  :host([status="success"]) button,
  :host([status="loading"]) button {
    position: relative;
  }

  :host([status="error"]) .status-icon,
  :host([status="success"]) .status-icon,
  :host([status="loading"]) .status-icon {
    display: inline-flex;
    position: absolute;
    top: 50%;
    left: 50%;
    transform: translate(-50%, -50%);
  }

  /* Status colors override action */
  :host([status="error"]) button {
    background-color: ${SURFACE_DESTRUCTIVE};
    color: #ffffff;
    border-color: ${SURFACE_DESTRUCTIVE};
  }

  :host([status="success"]) button {
    background-color: ${SURFACE_SUCCESS};
    color: #ffffff;
    border-color: ${SURFACE_SUCCESS};
  }

  /* Loading spinner animation */
  @keyframes ui-btn-spin {
    to { transform: rotate(360deg); }
  }

  :host([status="loading"]) .status-icon ui-icon {
    animation: ui-btn-spin 0.7s linear infinite;
  }

  /* ── Reduced motion ──────────────────────────────────────────────────────── */

  @media (prefers-reduced-motion: reduce) {
    button {
      transition-duration: 0.01ms !important;
    }

    :host([status="loading"]) .status-icon ui-icon {
      animation-duration: 2s;
    }
  }
`;

// ─── Component ───────────────────────────────────────────────────────────────

const sheet = new CSSStyleSheet();
sheet.replaceSync(STYLES);

export class UiButton extends HTMLElement {
  static formAssociated = true;
  static readonly observedAttributes = [
    "action",
    "emphasis",
    "size",
    "shape",
    "icon",
    "status",
    "disabled",
    "type",
    "aria-label",
    "aria-labelledby",
    "aria-describedby",
  ];

  private _internals: ElementInternals;
  private _button: HTMLButtonElement;
  private _contentWrapper: HTMLElement;
  private _statusIcon: HTMLElement;

  constructor() {
    super();
    this._internals = this.attachInternals();
    const shadow = this.attachShadow({ mode: "open" });

    shadow.adoptedStyleSheets = [sheet];

    const button = document.createElement("button");
    button.type = "button";
    button.setAttribute("part", "button");
    button.addEventListener("click", () => {
      const form = this._internals.form;
      if (!form || this.disabled) return;
      if (this.type === "submit") form.requestSubmit();
      if (this.type === "reset") form.reset();
    });

    // Icon start slot
    const iconStartWrapper = document.createElement("span");
    iconStartWrapper.className = "slot-icon-start";
    const iconStartSlot = document.createElement("slot");
    iconStartSlot.name = "icon-start";
    iconStartWrapper.appendChild(iconStartSlot);

    // Content wrapper (holds slots, hidden during status)
    const contentWrapper = document.createElement("span");
    contentWrapper.className = "content-wrapper";

    contentWrapper.appendChild(iconStartWrapper);

    // Default text slot
    const textWrapper = document.createElement("span");
    textWrapper.className = "slot-text";
    const textSlot = document.createElement("slot");
    textWrapper.appendChild(textSlot);
    contentWrapper.appendChild(textWrapper);

    // Icon end slot
    const iconEndWrapper = document.createElement("span");
    iconEndWrapper.className = "slot-icon-end";
    const iconEndSlot = document.createElement("slot");
    iconEndSlot.name = "icon-end";
    iconEndWrapper.appendChild(iconEndSlot);
    contentWrapper.appendChild(iconEndWrapper);

    button.appendChild(contentWrapper);

    // Status icon container
    const statusIcon = document.createElement("span");
    statusIcon.className = "status-icon";
    statusIcon.setAttribute("aria-hidden", "true");
    button.appendChild(statusIcon);

    shadow.appendChild(button);

    this._button = button;
    this._contentWrapper = contentWrapper;
    this._statusIcon = statusIcon;
  }

  connectedCallback(): void {
    this._syncDisabled();
    this._syncStatus();
    this._syncAria();
  }

  attributeChangedCallback(name: string, _oldValue: string | null, _newValue: string | null): void {
    if (name === "disabled") {
      this._syncDisabled();
    }
    if (name === "status") {
      this._syncStatus();
    }
    if (name.startsWith("aria-")) {
      this._syncAria();
    }
  }

  // ── Property accessors ──────────────────────────────────────────────────

  get action(): ButtonAction {
    return (this.getAttribute("action") as ButtonAction) ?? "primary";
  }

  set action(value: ButtonAction) {
    this.setAttribute("action", value);
  }

  get emphasis(): ButtonEmphasis {
    return (this.getAttribute("emphasis") as ButtonEmphasis) ?? "bold";
  }

  set emphasis(value: ButtonEmphasis) {
    this.setAttribute("emphasis", value);
  }

  get size(): ButtonSize {
    return (this.getAttribute("size") as ButtonSize) ?? "m";
  }

  set size(value: ButtonSize) {
    this.setAttribute("size", value);
  }

  get shape(): ButtonShape {
    return (this.getAttribute("shape") as ButtonShape) ?? "basic";
  }

  set shape(value: ButtonShape) {
    this.setAttribute("shape", value);
  }

  get icon(): ButtonIcon {
    return (this.getAttribute("icon") as ButtonIcon) ?? "text-only";
  }

  set icon(value: ButtonIcon) {
    this.setAttribute("icon", value);
  }

  get status(): ButtonStatus {
    return (this.getAttribute("status") as ButtonStatus) ?? "none";
  }

  set status(value: ButtonStatus) {
    this.setAttribute("status", value);
  }

  get disabled(): boolean {
    return this.hasAttribute("disabled");
  }

  set disabled(value: boolean) {
    if (value) {
      this.setAttribute("disabled", "");
    } else {
      this.removeAttribute("disabled");
    }
  }

  get type(): ButtonType {
    const value = this.getAttribute("type");
    return value === "submit" || value === "reset" ? value : "button";
  }

  set type(value: ButtonType) {
    this.setAttribute("type", value);
  }

  get form(): HTMLFormElement | null {
    return this._internals.form;
  }

  // ── Private ─────────────────────────────────────────────────────────────

  private _syncDisabled(): void {
    this._button.disabled = this.disabled;
  }

  private _syncAria(): void {
    // ID references on the host cannot cross into the button's shadow root.
    const label = this._referencedText("aria-labelledby") || this.getAttribute("aria-label");
    if (label) this._button.setAttribute("aria-label", label);
    else this._button.removeAttribute("aria-label");

    const description = this._referencedText("aria-describedby");
    if (description) this._button.setAttribute("aria-description", description);
    else this._button.removeAttribute("aria-description");
  }

  private _referencedText(attribute: string): string {
    const ids = this.getAttribute(attribute);
    if (!ids) return "";
    const root = this.getRootNode();
    if (!("getElementById" in root)) return "";
    const idRoot = root as Document | ShadowRoot;
    return ids
      .split(/\s+/)
      .map((id) => idRoot.getElementById(id)?.textContent?.trim() ?? "")
      .filter(Boolean)
      .join(" ");
  }

  private _syncStatus(): void {
    const status = this.status;
    // Preserve user-provided label, use aria-busy for loading
    switch (status) {
      case "error": {
        this._statusIcon.innerHTML = "";
        const icon = document.createElement("ui-icon") as HTMLElement;
        icon.setAttribute("name", "error");
        icon.setAttribute("filled", "");
        this._statusIcon.appendChild(icon);
        this._button.removeAttribute("aria-busy");
        break;
      }
      case "success": {
        this._statusIcon.innerHTML = "";
        const icon = document.createElement("ui-icon") as HTMLElement;
        icon.setAttribute("name", "check_circle");
        icon.setAttribute("filled", "");
        this._statusIcon.appendChild(icon);
        this._button.removeAttribute("aria-busy");
        break;
      }
      case "loading": {
        this._statusIcon.innerHTML = "";
        const icon = document.createElement("ui-icon") as HTMLElement;
        icon.setAttribute("name", "progress_activity");
        this._statusIcon.appendChild(icon);
        this._button.setAttribute("aria-busy", "true");
        break;
      }
      default:
        this._statusIcon.innerHTML = "";
        this._button.removeAttribute("aria-busy");
        break;
    }
  }
}

defineCustomElement("ui-button", UiButton);

declare global {
  interface HTMLElementTagNameMap {
    "ui-button": UiButton;
  }
}
