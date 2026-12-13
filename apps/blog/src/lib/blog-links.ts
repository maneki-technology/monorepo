const BLOG_LINK_PATTERNS = [
  /[ \t]*<a\b[^>]*\bdata-route="blog"[^>]*>[\s\S]*?<\/a>[ \t]*\r?\n?/g,
  /[ \t]*<ui-link\b[^>]*\bhref="\/feed\.xml"[^>]*>[\s\S]*?<\/ui-link>[ \t]*\r?\n?/g,
  /[ \t]*<link\b[^>]*\brel="alternate"[^>]*\bhref="\/feed\.xml"[^>]*>[ \t]*\r?\n?/g,
];

/** Removes the Blog nav link and the RSS links from a page shell. */
export function withoutBlogLinks(html: string): string {
  return BLOG_LINK_PATTERNS.reduce((out, pattern) => out.replace(pattern, ""), html);
}
