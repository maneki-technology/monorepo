import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { injectPostContentCss, postContentCssPlugin } from "./post-content-css.js";
import { BLOG_ACCENT_CSS, POST_CONTENT_CSS, POST_CONTENT_SHADOW_CSS } from "../src/lib/post-content-css.js";

describe("post-content CSS", () => {
  it("fills both placeholders in index.html", () => {
    const html = readFileSync(resolve(import.meta.dirname, "../index.html"), "utf-8");
    const out = injectPostContentCss(html);
    expect(out).not.toContain("inject:");
    expect(out).toContain(BLOG_ACCENT_CSS);
    expect(out).toContain(POST_CONTENT_CSS);
    // Accent colours come before the article rules that use them.
    expect(out.indexOf(BLOG_ACCENT_CSS)).toBeLessThan(out.indexOf(POST_CONTENT_CSS));
  });

  it("runs before Vite minifies the inline styles", () => {
    expect(postContentCssPlugin().transformIndexHtml).toMatchObject({ order: "pre" });
  });

  it("leaves pages without placeholders alone", () => {
    expect(injectPostContentCss("<html><style>a{}</style></html>")).toBe("<html><style>a{}</style></html>");
  });

  it("scopes the shadow-root copy to :host", () => {
    expect(POST_CONTENT_SHADOW_CSS).toContain(":host {\n  --blog-accent: #c2785c;");
    expect(POST_CONTENT_SHADOW_CSS).toContain(':host-context([data-theme="heroui-dark"]) .shiki {');
    expect(POST_CONTENT_SHADOW_CSS).not.toContain(":root");
    expect(POST_CONTENT_CSS).toContain('[data-theme="heroui-dark"] .shiki {');
  });
});
