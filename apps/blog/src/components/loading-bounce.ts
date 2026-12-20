/**
 * <loading-bounce> — Bouncy favicon loading indicator.
 * Lit component — works in both admin Lit pages and public pages.
 */

import { LitElement, html, unsafeCSS } from "lit";
import { customElement } from "lit/decorators.js";
import cssText from "./loading-bounce.css?inline";

@customElement("loading-bounce")
export class LoadingBounce extends LitElement {
  static styles = unsafeCSS(cssText);

  protected render(): unknown {
    return html`<img class="icon" src="/favicon.png" alt="Loading" />`;
  }
}
