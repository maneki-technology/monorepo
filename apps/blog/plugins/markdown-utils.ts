/**
 * Build-time markdown renderers. The setup itself lives in src/lib/markdown.ts so
 * the admin previews share it; this file adds the Node Shiki highlighter.
 */

import type MarkdownIt from "markdown-it";
import { createHighlighter } from "shiki";
import { SHIKI_LANGS, SHIKI_THEMES, createMarkdown } from "../src/lib/markdown.js";

let articleMd: Promise<MarkdownIt> | null = null;

/** Posts and projects: Shiki highlighting + heading anchors. Created once per build. */
export function getArticleMarkdown(): Promise<MarkdownIt> {
  articleMd ??= createHighlighter({ themes: Object.values(SHIKI_THEMES), langs: [...SHIKI_LANGS] })
    .then((highlighter) => createMarkdown({ highlighter, anchors: true }))
    .catch((err) => {
      articleMd = null;
      throw err;
    });
  return articleMd;
}

/** Standalone pages (About, Resume): no highlighting, no anchors. */
export function getPageMarkdown(): MarkdownIt {
  return createMarkdown();
}
