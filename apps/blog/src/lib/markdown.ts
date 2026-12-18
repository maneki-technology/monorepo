/**
 * The one markdown-it setup for blog content, used by the build plugins (live
 * pages) and the admin previews, so a preview renders the same HTML as the site.
 *
 * Posts and projects get Shiki highlighting and heading anchors; standalone pages
 * (About, Resume) get neither. Links become <ui-link>, images <ui-image>.
 */

import MarkdownIt from "markdown-it";
import anchor from "markdown-it-anchor";
import { fromHighlighter } from "@shikijs/markdown-it";

export const SHIKI_THEMES = { light: "github-light", dark: "github-dark" } as const;

/** Keep in step with the dynamic imports in pages/editor/preview.ts. */
export const SHIKI_LANGS = [
  "typescript",
  "javascript",
  "html",
  "css",
  "json",
  "bash",
  "markdown",
  "yaml",
  "rust",
  "sql",
] as const;

export type MarkdownHighlighter = Parameters<typeof fromHighlighter>[0];

/** Heading id, e.g. "Why Hono?" → "why-hono". Changing it breaks existing #links. */
export function headingSlug(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^\w]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

/** Article renderer: pass a Shiki highlighter and anchors for posts/projects, nothing for pages. */
export function createMarkdown({
  highlighter,
  anchors = false,
}: { highlighter?: MarkdownHighlighter; anchors?: boolean } = {}): MarkdownIt {
  const md = new MarkdownIt({ html: true, linkify: true, typographer: true });
  if (highlighter) md.use(fromHighlighter(highlighter, { themes: SHIKI_THEMES, defaultColor: false }));
  if (anchors) md.use(anchor, { slugify: headingSlug, permalink: false });
  applyManekiRenderers(md);
  return md;
}

/** <a> → <ui-link> (external links open in a new tab), <img> → <ui-image>. */
export function applyManekiRenderers(md: MarkdownIt): void {
  const defaultLinkOpen =
    md.renderer.rules.link_open ||
    function (tokens, idx, options, _env, self) {
      return self.renderToken(tokens, idx, options);
    };

  md.renderer.rules.link_open = function (tokens, idx, options, env, self) {
    const token = tokens[idx];
    const href = token.attrGet("href") ?? "";
    const isExternal = /^https?:\/\//.test(href);
    token.tag = "ui-link";
    if (isExternal) {
      token.attrSet("external", "");
      token.attrSet("target", "_blank");
      token.attrSet("rel", "noopener");
    }
    return defaultLinkOpen(tokens, idx, options, env, self);
  };

  md.renderer.rules.link_close = function () {
    return "</ui-link>";
  };

  md.renderer.rules.image = function (tokens, idx) {
    const token = tokens[idx];
    const src = token.attrGet("src") ?? "";
    const alt = token.content ?? "";
    return `<ui-image src="${src}" alt="${alt}"></ui-image>`;
  };
}
