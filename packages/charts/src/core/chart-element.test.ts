import { afterEach, describe, expect, it, vi } from "vitest";
import { ChartElement } from "./chart-element.js";
import type { ChartOptions } from "./types.js";

class TestChart extends ChartElement<ChartOptions> {
  protected _options: ChartOptions = {};
  syncs = 0;
  renders = 0;

  static get observedAttributes(): string[] {
    return ["title"];
  }

  constructor() {
    super(":host { display: block; }", 400, 300);
  }

  protected _syncFromAttributes(): void {
    this.syncs++;
    this._options = { ...this._options, title: this.getAttribute("title") ?? this._options.title };
  }

  protected _render(): void {
    this.renders++;
    while (this._svg.firstChild) this._svg.removeChild(this._svg.firstChild);
    this._renderAccessibility("Test Chart");
  }
}
customElements.define("test-chart-element", TestChart);

const nextFrame = () => new Promise((resolve) => requestAnimationFrame(resolve));

afterEach(() => {
  document.body.innerHTML = "";
  vi.restoreAllMocks();
});

describe("ChartElement", () => {
  it("builds the shadow root with styles, an SVG of the given viewBox and a tooltip", () => {
    const el = new TestChart();
    const root = el.shadowRoot!;
    expect(root.querySelector("style")?.textContent).toContain(":host");
    expect(root.querySelector("svg")?.getAttribute("viewBox")).toBe("0 0 400 300");
    expect(root.querySelector(".chart-tooltip")).not.toBeNull();
  });

  it("sets role=img on connect unless the page set a role", () => {
    const plain = document.body.appendChild(new TestChart());
    expect(plain.getAttribute("role")).toBe("img");
    const custom = new TestChart();
    custom.setAttribute("role", "figure");
    document.body.appendChild(custom);
    expect(custom.getAttribute("role")).toBe("figure");
  });

  it("batches several changes into one render per frame", async () => {
    const el = document.body.appendChild(new TestChart());
    el.options = { title: "A" };
    el.options = { title: "B" };
    el.setAttribute("title", "C");
    await nextFrame();
    expect(el.renders).toBe(1);
    expect(el.options.title).toBe("C");
  });

  it("ignores attribute changes that keep the same value", () => {
    const el = document.body.appendChild(new TestChart());
    el.setAttribute("title", "Same");
    const syncs = el.syncs;
    el.setAttribute("title", "Same");
    expect(el.syncs).toBe(syncs);
  });

  it("renders the accessible title, description and host aria-label", async () => {
    const el = document.body.appendChild(new TestChart());
    el.options = { title: "Revenue", description: "Monthly revenue" };
    await nextFrame();
    const svg = el.shadowRoot!.querySelector("svg")!;
    expect(svg.querySelector("title")?.textContent).toBe("Revenue");
    expect(svg.querySelector("desc")?.textContent).toBe("Monthly revenue");
    expect(el.getAttribute("aria-label")).toBe("Revenue");
  });

  it("falls back to the chart's default title and keeps a page-set aria-label", async () => {
    const el = new TestChart();
    el.setAttribute("aria-label", "Custom label");
    document.body.appendChild(el);
    await nextFrame();
    expect(el.shadowRoot!.querySelector("svg title")?.textContent).toBe("Test Chart");
    expect(el.getAttribute("aria-label")).toBe("Custom label");
  });
});
