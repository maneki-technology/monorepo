/**
 * Vite plugin that replaces the "inject:" placeholder comments in index.html's
 * <style> with the shared accent and article CSS, so the public site and the
 * admin previews use one copy (src/lib/post-content-css.ts). The CSS stays
 * inline, in the same place in the cascade, with no extra request.
 */

import { type Plugin } from "vite";
import { BLOG_ACCENT_CSS, POST_CONTENT_CSS } from "../src/lib/post-content-css.js";

const PLACEHOLDERS: Array<[RegExp, string]> = [
  [/\/\* inject:blog-accent\b[^*]*\*\//, BLOG_ACCENT_CSS],
  [/\/\* inject:post-content\b[^*]*\*\//, POST_CONTENT_CSS],
];

export function injectPostContentCss(html: string): string {
  return PLACEHOLDERS.reduce((out, [pattern, css]) => out.replace(pattern, () => css), html);
}

export function postContentCssPlugin(): Plugin {
  return {
    name: "post-content-css",
    // "pre": in a build, Vite minifies inline <style> before later hooks run, which strips the placeholder comments
    transformIndexHtml: { order: "pre", handler: injectPostContentCss },
  };
}
