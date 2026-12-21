import { defineCustomElement } from "../define-custom-element.js";
import { DISABLED_MINIMAL, ICON_ACTION, ICON_CODEPOINTS, ICON_REVERSED, resolveIcon } from "@maneki/foundation";

// ─── Type-safe property unions ───────────────────────────────────────────────

export type IconSize = "xxs" | "xs" | "s" | "m" | "l";
export type IconState =
  | "enabled"
  | "enabled-inverse"
  | "hover"
  | "hover-inverse"
  | "active"
  | "active-inverse"
  | "focus"
  | "focus-inverse"
  | "disabled"
  | "disabled-inverse";
// ─── Styles ──────────────────────────────────────────────────────────────────

export const STYLES = /* css */ `
  @font-face {
    font-family: "Material Symbols Outlined";
    font-style: normal;
    src: local("Material Symbols Outlined");
    font-display: swap;
  }

  *,
  *::before,
  *::after {
    box-sizing: border-box;
  }

  :host {
    display: inline-flex;
  }

  /* ── Base icon ─────────────────────────────────────────────────────────────── */

  .icon {
    font-family: "Material Symbols Outlined";
    font-weight: normal;
    font-style: normal;
    font-variation-settings: 'FILL' 0;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    line-height: 1;
    letter-spacing: normal;
    text-transform: none;
    white-space: nowrap;
    word-wrap: normal;
    direction: ltr;
    -webkit-font-smoothing: antialiased;
    -moz-osx-font-smoothing: grayscale;
    text-rendering: optimizeLegibility;
    font-feature-settings: 'liga';
    color: var(--ui-icon-color, currentColor);
  }

  /* Custom icon: inherit size from host, reset font styles */
  .icon.has-custom {
    font-family: inherit;
    font-variation-settings: normal;
  }

  .icon.has-custom > * {
    width: 100%;
    height: 100%;
    fill: currentColor;
    color: currentColor;
  }

  /* ── Filled variant ────────────────────────────────────────────────────────── */

  :host([filled]) .icon {
    font-variation-settings: 'FILL' 1;
  }

  /* ── Size: s (default) ─────────────────────────────────────────────────────── */

  :host .icon,
  :host([size="s"]) .icon {
    font-size: var(--ui-icon-size, 16px);
    width: var(--ui-icon-size, 16px);
    height: var(--ui-icon-size, 16px);
  }

  /* ── Size: xxs ─────────────────────────────────────────────────────────────── */

  :host([size="xxs"]) .icon {
    font-size: var(--ui-icon-size, 12px);
    width: var(--ui-icon-size, 12px);
    height: var(--ui-icon-size, 12px);
  }

  /* ── Size: xs ──────────────────────────────────────────────────────────────── */

  :host([size="xs"]) .icon {
    font-size: var(--ui-icon-size, 14px);
    width: var(--ui-icon-size, 14px);
    height: var(--ui-icon-size, 14px);
  }

  /* ── Size: m ───────────────────────────────────────────────────────────────── */

  :host([size="m"]) .icon {
    font-size: var(--ui-icon-size, 20px);
    width: var(--ui-icon-size, 20px);
    height: var(--ui-icon-size, 20px);
  }

  /* ── Size: l ───────────────────────────────────────────────────────────────── */

  :host([size="l"]) .icon {
    font-size: var(--ui-icon-size, 24px);
    width: var(--ui-icon-size, 24px);
    height: var(--ui-icon-size, 24px);
  }

  /* ── State: enabled (default) ──────────────────────────────────────────────── */

  :host .icon,
  :host([state="enabled"]) .icon {
    color: var(--ui-icon-color, currentColor);
    background: var(--ui-icon-bg, none);
  }

  /* ── State: enabled-inverse ────────────────────────────────────────────────── */

  :host([state="enabled-inverse"]) .icon {
    color: var(--ui-icon-color, ${ICON_REVERSED});
    background: var(--ui-icon-bg, none);
  }

  /* ── State: hover ──────────────────────────────────────────────────────────── */

  :host([state="hover"]) .icon {
    color: var(--ui-icon-color, ${ICON_ACTION});
    background: var(--ui-icon-bg, none);
  }

  /* ── State: hover-inverse ──────────────────────────────────────────────────── */

  :host([state="hover-inverse"]) .icon {
    color: var(--ui-icon-color, ${ICON_REVERSED});
    background: var(--ui-icon-bg, rgba(255, 255, 255, 0.1));
  }

  /* ── State: active ─────────────────────────────────────────────────────────── */

  :host([state="active"]) .icon {
    color: var(--ui-icon-color, ${ICON_ACTION});
    background: var(--ui-icon-bg, none);
  }

  /* ── State: active-inverse ─────────────────────────────────────────────────── */

  :host([state="active-inverse"]) .icon {
    color: var(--ui-icon-color, ${ICON_REVERSED});
    background: var(--ui-icon-bg, rgba(255, 255, 255, 0.2));
  }

  /* ── State: focus ──────────────────────────────────────────────────────────── */

  :host([state="focus"]) .icon {
    color: var(--ui-icon-color, ${ICON_ACTION});
    background: var(--ui-icon-bg, none);
  }

  /* ── State: focus-inverse ──────────────────────────────────────────────────── */

  :host([state="focus-inverse"]) .icon {
    color: var(--ui-icon-color, ${ICON_REVERSED});
    background: var(--ui-icon-bg, none);
  }

  /* ── State: disabled ───────────────────────────────────────────────────────── */

  :host([state="disabled"]) .icon {
    color: var(--ui-icon-color, ${DISABLED_MINIMAL});
    background: var(--ui-icon-bg, none);
  }

  /* ── State: disabled-inverse ───────────────────────────────────────────────── */

  :host([state="disabled-inverse"]) .icon {
    color: var(--ui-icon-color, rgba(255, 255, 255, 0.3));
    background: var(--ui-icon-bg, none);
  }
`;

// ─── Component ───────────────────────────────────────────────────────────────

const sheet = new CSSStyleSheet();
sheet.replaceSync(STYLES);

export class UiIcon extends HTMLElement {
  static readonly observedAttributes = ["name", "size", "state", "filled", "label"];

  #iconEl: HTMLSpanElement;

  constructor() {
    super();
    const shadow = this.attachShadow({ mode: "open" });

    shadow.adoptedStyleSheets = [sheet];

    // .icon
    const iconEl = document.createElement("span");
    iconEl.className = "icon";
    this.#iconEl = iconEl;

    shadow.appendChild(iconEl);
  }

  connectedCallback(): void {
    if (!this.hasAttribute("role")) {
      this.setAttribute("role", "presentation");
      this.setAttribute("aria-hidden", "true");
    }
  }

  attributeChangedCallback(attrName: string, _oldValue: string | null, newValue: string | null): void {
    if (attrName === "name") {
      this.#updateIcon();
    } else if (attrName === "label") {
      this.#updateAccessibility(newValue);
    }
    // size, state, filled are handled via :host([attr]) CSS selectors
  }

  #updateIcon(): void {
    const name = this.getAttribute("name") ?? "";

    // Check custom icon registry first
    const custom = resolveIcon(name);
    if (custom) {
      // Custom icon: replace font icon with the custom element
      custom.setAttribute("part", "icon");
      custom.classList.add("custom-icon");
      this.#iconEl.textContent = "";
      this.#iconEl.replaceChildren(custom);
      this.#iconEl.classList.add("has-custom");
      return;
    }

    // Material Symbols fallback: codepoint lookup, then ligature
    this.#iconEl.classList.remove("has-custom");
    const codepoint = ICON_CODEPOINTS[name];
    this.#iconEl.textContent = codepoint ?? name;
  }

  #updateAccessibility(label: string | null): void {
    if (label) {
      this.setAttribute("role", "img");
      this.setAttribute("aria-label", label);
      this.removeAttribute("aria-hidden");
    } else {
      this.setAttribute("role", "presentation");
      this.removeAttribute("aria-label");
      this.setAttribute("aria-hidden", "true");
    }
  }

  // ── Property accessors ──────────────────────────────────────────────────

  get name(): string {
    return this.getAttribute("name") ?? "";
  }

  set name(value: string) {
    this.setAttribute("name", value);
  }

  get size(): IconSize {
    return (this.getAttribute("size") as IconSize) ?? "s";
  }

  set size(value: IconSize) {
    this.setAttribute("size", value);
  }

  get state(): IconState {
    return (this.getAttribute("state") as IconState) ?? "enabled";
  }

  set state(value: IconState) {
    this.setAttribute("state", value);
  }

  get filled(): boolean {
    return this.hasAttribute("filled");
  }

  set filled(value: boolean) {
    if (value) {
      this.setAttribute("filled", "");
    } else {
      this.removeAttribute("filled");
    }
  }

  get label(): string {
    return this.getAttribute("label") ?? "";
  }

  set label(value: string) {
    if (value) {
      this.setAttribute("label", value);
    } else {
      this.removeAttribute("label");
    }
  }
}

defineCustomElement("ui-icon", UiIcon);

declare global {
  interface HTMLElementTagNameMap {
    "ui-icon": UiIcon;
  }
}
