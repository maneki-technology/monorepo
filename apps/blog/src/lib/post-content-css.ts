/**
 * Article styles (`.post-content`) for live posts, projects and pages, and for the
 * admin previews, so a preview looks like the published page. index.html gets them
 * at build time (plugins/post-content-css.ts); admin components add
 * POST_CONTENT_SHADOW_CSS to their shadow-root styles.
 */

const DARK = '[data-theme="heroui-dark"]';
const SHADOW_DARK = `:host-context(${DARK})`;

const accent = (light: string, dark: string) => `${light} {
  --blog-accent: #c2785c;
  --blog-accent-subtle: #c2785c1a;
  --blog-accent-text: #a75b3f;
}

${dark} {
  --blog-accent: #d4956e;
  --blog-accent-subtle: #d4956e1a;
  --blog-accent-text: #d4956e;
}`;

const ARTICLE = `.post-content h2 {
  font-size: var(--fd-type-heading-03-font-size);
  line-height: var(--fd-type-heading-03-line-height);
  font-weight: var(--fd-type-heading-03-font-weight);
  margin: var(--fd-space-6) 0 var(--fd-space-2);
}
.post-content h3 {
  font-size: var(--fd-type-heading-04-font-size);
  line-height: var(--fd-type-heading-04-line-height);
  font-weight: var(--fd-type-heading-04-font-weight);
  margin: var(--fd-space-4) 0 var(--fd-space-1-5);
}
.post-content h4 {
  font-size: var(--fd-type-heading-05-font-size);
  line-height: var(--fd-type-heading-05-line-height);
  font-weight: var(--fd-type-heading-05-font-weight);
  margin: var(--fd-space-3) 0 var(--fd-space-1);
}
.post-content p {
  font-size: var(--fd-type-body-01-font-size);
  line-height: var(--fd-type-body-01-line-height);
  margin: 0 0 var(--fd-space-2);
}
.post-content ul,
.post-content ol {
  font-size: var(--fd-type-body-01-font-size);
  line-height: var(--fd-type-body-01-line-height);
  margin: 0 0 var(--fd-space-2);
  padding-left: var(--fd-space-3);
}
.post-content li {
  margin-bottom: var(--fd-space-0-5);
}
.post-content a,
.post-content ui-link {
  color: var(--blog-accent-text);
  --ui-link-color: var(--blog-accent-text);
  --ui-link-hover-color: var(--fd-text-primary, #18181b);
  --ui-link-active-color: var(--fd-text-primary, #18181b);
  --ui-link-visited-color: var(--blog-accent-text);
}
.post-content a,
.post-content ui-link::part(link) {
  text-decoration: underline;
  text-decoration-color: color-mix(in srgb, var(--blog-accent) 70%, transparent);
  text-decoration-thickness: 1px;
  text-underline-offset: 3px;
  text-decoration-skip-ink: auto;
  transition:
    color 150ms ease,
    text-decoration-color 150ms ease;
}
.post-content a:hover,
.post-content ui-link:hover::part(link) {
  text-decoration-color: currentColor;
}
.post-content pre {
  border: 1px solid var(--fd-border-minimal, #e4e4e7);
  border-radius: var(--fd-radius-sm);
  padding: var(--fd-space-2);
  overflow-x: auto;
  margin: 0 0 var(--fd-space-2);
  font-family: "Roboto Mono", monospace;
  font-size: var(--fd-type-code-01-font-size);
  line-height: var(--fd-type-code-01-line-height);
}`;

const CODE_AND_MEDIA = `.post-content code {
  font-family: "Roboto Mono", monospace;
  font-size: var(--fd-type-code-02-font-size);
  background: var(--fd-surface-secondary, #f4f4f5);
  padding: 2px 6px;
  border-radius: var(--fd-radius-sm);
}

.post-content pre code {
  background: none;
  padding: 0;
  border-radius: 0;
}

.post-content blockquote {
  border-left: 3px solid var(--fd-border-moderate, #a1a1aa);
  padding-left: var(--fd-space-2);
  margin: 0 0 var(--fd-space-2);
  color: var(--fd-text-secondary, #52525b);
  font-style: italic;
}

.post-content img {
  max-width: 100%;
  border-radius: var(--fd-radius-sm);
  margin: 0 0 var(--fd-space-2);
}`;

/** Shiki dual theme: light colours by default, dark under the dark theme. */
const shiki = (dark: string) => `.shiki {
  background-color: var(--shiki-light-bg);
  color: var(--shiki-light);
}
.shiki span {
  color: var(--shiki-light);
}
${dark} .shiki {
  background-color: var(--shiki-dark-bg);
  color: var(--shiki-dark, #e4e4e7);
}
${dark} .shiki span {
  color: var(--shiki-dark, #e4e4e7);
}`;

/** Same order as the original index.html rules, so the cascade is unchanged. */
const article = (dark: string) => `${ARTICLE}\n${shiki(dark)}\n${CODE_AND_MEDIA}`;

/** Blog accent colours on :root, for the whole public site. */
export const BLOG_ACCENT_CSS = accent(":root", DARK);

/** For index.html, where the theme attribute is on <html>. */
export const POST_CONTENT_CSS = article(DARK);

/** For a shadow root: accent colours on :host, dark theme read through :host-context. */
export const POST_CONTENT_SHADOW_CSS = `${accent(":host", SHADOW_DARK)}\n\n${article(SHADOW_DARK)}`;
