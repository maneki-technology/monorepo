import { defineCustomElement } from "../define-custom-element.js";

import { FONT_PRIMARY, SP_1, TEXT_PRIMARY, TYPE_BODY_01 } from "@maneki/foundation";
import type { PersonItemSize } from "./ui-person-item.js";
// ─── Styles ──────────────────────────────────────────────────────────────────

const STYLES = /* css */ `
  *,
  *::before,
  *::after {
    box-sizing: border-box;
  }

  :host {
    display: flex;
    flex-direction: column;
    width: 100%;
    font-family: ${FONT_PRIMARY};
  }

  .title {
    font-weight: 500;
    ${TYPE_BODY_01}
    color: ${TEXT_PRIMARY};
    padding-bottom: ${SP_1};
  }

  .title:empty {
    display: none;
  }

  .items {
    display: flex;
    flex-direction: column;
  }

  ::slotted(ui-person-item) {
    width: 100%;
  }
`;

// ─── Component ───────────────────────────────────────────────────────────────

const sheet = new CSSStyleSheet();
sheet.replaceSync(STYLES);

export class UiPersonGroup extends HTMLElement {
  #connectionController?: AbortController;

  static readonly observedAttributes = ["size", "title"];

  #titleEl!: HTMLElement;

  constructor() {
    super();
    const shadow = this.attachShadow({ mode: "open" });
    shadow.adoptedStyleSheets = [sheet];

    this.#titleEl = document.createElement("div");
    this.#titleEl.className = "title";

    const items = document.createElement("div");
    items.className = "items";
    const slot = document.createElement("slot");
    items.appendChild(slot);

    shadow.append(this.#titleEl, items);
  }

  connectedCallback(): void {
    this.#connectionController = new AbortController();
    const { signal } = this.#connectionController;
    this.shadowRoot!.querySelector("slot")!.addEventListener("slotchange", () => this._propagateSize(), { signal });
    this._propagateSize();
  }

  disconnectedCallback(): void {
    this.#connectionController?.abort();
  }

  attributeChangedCallback(name: string, _oldValue: string | null, newValue: string | null): void {
    switch (name) {
      case "title":
        this.#titleEl.textContent = newValue ?? "";
        break;
      case "size":
        this._propagateSize();
        break;
    }
  }

  // ── Property accessors ──────────────────────────────────────────────────

  get size(): PersonItemSize {
    return (this.getAttribute("size") as PersonItemSize) ?? "s";
  }
  set size(v: PersonItemSize) {
    this.setAttribute("size", v);
  }

  // ── Private ─────────────────────────────────────────────────────────────

  private _propagateSize(): void {
    const size = this.getAttribute("size");
    if (!size) return;
    const slot = this.shadowRoot!.querySelector("slot")!;
    for (const node of slot.assignedElements()) {
      if (node.tagName === "UI-PERSON-ITEM") {
        node.setAttribute("size", size);
      }
    }
  }
}

defineCustomElement("ui-person-group", UiPersonGroup);

declare global {
  interface HTMLElementTagNameMap {
    "ui-person-group": UiPersonGroup;
  }
}
