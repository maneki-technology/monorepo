import "@maneki/ui-components/components/ui-button.js";

/**
 * <mute-toggle> — softens text contrast across the site.
 * Vanilla Web Component — no Lit dependency.
 * Uses <ui-button> from the design system internally.
 * Toggles data-muted attribute on :root, persisted to localStorage.
 * Shows ◐ at full contrast, ◑ when softened.
 */
class MuteToggle extends HTMLElement {
  private _muted = false;
  private _btn?: HTMLElement;
  private _observer?: MutationObserver;

  connectedCallback() {
    this._muted = document.documentElement.hasAttribute("data-muted");

    const btn = document.createElement("ui-button");
    btn.setAttribute("action", "secondary");
    btn.setAttribute("emphasis", "minimal");
    btn.setAttribute("size", "s");
    btn.addEventListener("click", () => this._toggle());
    this._btn = btn;
    this._render();
    this.appendChild(btn);

    this._observer = new MutationObserver(() => {
      this._muted = document.documentElement.hasAttribute("data-muted");
      this._render();
    });
    this._observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-muted"] });
  }

  disconnectedCallback() {
    this._observer?.disconnect();
  }

  private _toggle() {
    this._muted = !this._muted;
    if (this._muted) document.documentElement.setAttribute("data-muted", "");
    else document.documentElement.removeAttribute("data-muted");
    try {
      if (this._muted) localStorage.setItem("blog-muted", "true");
      else localStorage.removeItem("blog-muted");
    } catch {
      // Storage can be blocked (private mode); the toggle still works for this page.
    }
    this._render();
  }

  private _render() {
    if (!this._btn) return;
    const label = this._muted ? "Restore full text contrast" : "Soften text contrast";
    this._btn.textContent = this._muted ? "\u25D1" : "\u25D0";
    this._btn.setAttribute("aria-label", label);
    this._btn.title = label;
  }
}

customElements.define("mute-toggle", MuteToggle);
