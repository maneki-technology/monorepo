import type MarkdownIt from "markdown-it";
import { createHighlighterCore } from "shiki/core";
import { createJavaScriptRegexEngine } from "shiki/engine/javascript";
import { createMarkdown, type MarkdownHighlighter } from "../../lib/markdown.js";
import { state } from "./state.js";

// ─── Markdown renderer (client-side, lazy Shiki for syntax highlighting) ─────

let mdReady: Promise<MarkdownIt> | null = null;

/** Same renderer as live posts and projects (lib/markdown.ts), with a browser Shiki build. */
export function getMd(): Promise<MarkdownIt> {
  if (mdReady) return mdReady;
  mdReady = (async () => {
    const highlighter = await createHighlighterCore({
      themes: [import("@shikijs/themes/github-light"), import("@shikijs/themes/github-dark")],
      langs: [
        import("@shikijs/langs/typescript"),
        import("@shikijs/langs/javascript"),
        import("@shikijs/langs/html"),
        import("@shikijs/langs/css"),
        import("@shikijs/langs/json"),
        import("@shikijs/langs/bash"),
        import("@shikijs/langs/markdown"),
        import("@shikijs/langs/yaml"),
        import("@shikijs/langs/rust"),
        import("@shikijs/langs/sql"),
      ],
      engine: createJavaScriptRegexEngine(),
    });
    return createMarkdown({ highlighter: highlighter as unknown as MarkdownHighlighter, anchors: true });
  })();
  return mdReady;
}

// Fallback sync md for initial render before Shiki loads
export const mdSync = createMarkdown({ anchors: true });

// Wrap <pre> code blocks in <ui-scrollbar> for horizontal scroll
export function wrapCodeBlocks(container: HTMLElement): void {
  container.querySelectorAll("pre").forEach((pre) => {
    if (pre.parentElement?.tagName === "UI-SCROLLBAR") return;
    const wrapper = document.createElement("ui-scrollbar");
    wrapper.setAttribute("orientation", "horizontal");
    wrapper.setAttribute("emphasis", "minimal");
    pre.parentNode!.insertBefore(wrapper, pre);
    wrapper.appendChild(pre);
  });
}

// ─── Render ──────────────────────────────────────────────────────────────────

let previewDebounceTimer: ReturnType<typeof setTimeout> | null = null;
let _previewRoot: ParentNode | null = null;

export function triggerPreview(): void {
  if (previewDebounceTimer) clearTimeout(previewDebounceTimer);
  previewDebounceTimer = setTimeout(() => renderPreview(_previewRoot!), 150);
}

export function renderPreview(root: ParentNode, previewEl?: HTMLElement | null): void {
  _previewRoot = root;
  const ep = (root as ShadowRoot).host as {
    postTitle?: string;
    postDate?: string;
    postTags?: string[];
    postContent?: string;
    projectTitle?: string;
    projectTech?: string[];
  };
  const isProject = state.activeTabType === "project";
  const title = isProject ? (ep?.projectTitle ?? "") : (ep?.postTitle ?? "");
  const date = isProject ? "" : (ep?.postDate ?? "");
  const tags: string = isProject ? (ep?.projectTech?.join(", ") ?? "") : (ep?.postTags?.join(", ") ?? "");
  const content: string = ep?.postContent ?? "";
  const preview = previewEl ?? (root.querySelector("#admin-preview") as HTMLElement | null);
  if (!preview) return;

  const tagBadges = tags
    .split(",")
    .map((t) => t.trim())
    .filter(Boolean)
    .map((t) => `<ui-badge size="s" emphasis="subtle">${t}</ui-badge>`)
    .join("");
  const formattedDate = date
    ? new Date(date).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" })
    : "";

  // Render with sync md first, then upgrade with Shiki when ready
  const html = mdSync.render(content);
  preview.innerHTML = `
    <article>
      <h1 class="heading-02">${title || "Untitled"}</h1>
      ${formattedDate ? `<div class="post-meta mt-1">${formattedDate}</div>` : ""}
      ${tagBadges ? `<div class="tags mt-2">${tagBadges}</div>` : ""}
      <div class="post-content mt-4">${html}</div>
    </article>
  `;

  // Re-render with Shiki highlighting (async)
  getMd().then((mdShiki) => {
    const highlighted = mdShiki.render(content);
    if (highlighted !== html) {
      preview.innerHTML = `
        <article>
          <h1 class="heading-02">${title || "Untitled"}</h1>
          ${formattedDate ? `<div class="post-meta mt-1">${formattedDate}</div>` : ""}
          ${tagBadges ? `<div class="tags mt-2">${tagBadges}</div>` : ""}
          <div class="post-content mt-4">${highlighted}</div>
        </article>
      `;
    }
    wrapCodeBlocks(preview);
  });
}
