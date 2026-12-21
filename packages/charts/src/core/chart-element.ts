import type { ChartOptions } from "./types.js";

const SVG_NS = "http://www.w3.org/2000/svg";

/**
 * Shared shell of every chart element: shadow root with styles, an SVG of fixed
 * viewBox and a tooltip, `options` property, attribute sync and batched rendering.
 */
export abstract class ChartElement<TOptions extends ChartOptions> extends HTMLElement {
  protected abstract _options: TOptions;
  protected readonly _svg: SVGSVGElement;
  protected readonly _tooltip: HTMLDivElement;
  private _renderScheduled = false;

  constructor(styles: string, viewBoxWidth: number, viewBoxHeight: number) {
    super();
    const shadow = this.attachShadow({ mode: "open" });
    const style = document.createElement("style");
    style.textContent = styles;
    shadow.appendChild(style);
    this._svg = document.createElementNS(SVG_NS, "svg");
    this._svg.setAttribute("viewBox", `0 0 ${viewBoxWidth} ${viewBoxHeight}`);
    this._svg.setAttribute("preserveAspectRatio", "xMidYMid meet");
    shadow.appendChild(this._svg);
    this._tooltip = document.createElement("div");
    this._tooltip.className = "chart-tooltip";
    shadow.appendChild(this._tooltip);
  }

  get options(): TOptions {
    return this._options;
  }
  set options(value: TOptions) {
    this._options = value;
    this._scheduleRender();
  }

  attributeChangedCallback(_name: string, oldValue: string | null, newValue: string | null): void {
    if (oldValue === newValue) return;
    this._syncFromAttributes();
    this._scheduleRender();
  }

  connectedCallback(): void {
    if (!this.hasAttribute("role")) this.setAttribute("role", "img");
    this._syncFromAttributes();
    this._scheduleRender();
  }

  /** Reads the observed attributes into the chart's data and `_options`. */
  protected abstract _syncFromAttributes(): void;

  /** Redraws the SVG from the current data and options. */
  protected abstract _render(): void;

  /** Batches property and attribute changes into one render per frame. */
  protected _scheduleRender(): void {
    if (this._renderScheduled) return;
    this._renderScheduled = true;
    requestAnimationFrame(() => {
      this._renderScheduled = false;
      this._render();
    });
  }

  /** Adds `<title>` and `<desc>` to the SVG and an aria-label to the host if it has none. */
  protected _renderAccessibility(fallbackTitle: string): void {
    const { title, description } = this._options;
    const titleEl = document.createElementNS(SVG_NS, "title");
    titleEl.textContent = title ?? fallbackTitle;
    this._svg.appendChild(titleEl);
    if (description) {
      const desc = document.createElementNS(SVG_NS, "desc");
      desc.textContent = description;
      this._svg.appendChild(desc);
    }
    if (!this.hasAttribute("aria-label")) this.setAttribute("aria-label", title ?? fallbackTitle);
  }
}
