/** Page-level <head> values written into the prerendered HTML shell. */
export interface PageMeta {
  title: string;
  /** Omit for pages without an address of their own (404): og:url and canonical are removed. */
  url?: string;
  description?: string;
  robots?: string;
}

const escapeText = (v: string) => v.replace(/&/g, "&amp;").replace(/</g, "&lt;");
const escapeAttr = (v: string) => escapeText(v).replace(/"/g, "&quot;");

/** Replaces the content (or href) of one attribute, whatever whitespace sits between the attributes. */
function setAttr(html: string, selector: string, attr: string, value: string): string {
  const pattern = new RegExp(`(${selector}\\s+${attr}=")[^"]*(")`);
  return html.replace(pattern, (_m, start: string, end: string) => `${start}${escapeAttr(value)}${end}`);
}

export function applyPageMeta(html: string, meta: PageMeta): string {
  let page = html.replace(/<title>[\s\S]*?<\/title>/, () => `<title>${escapeText(meta.title)}</title>`);
  page = setAttr(page, 'property="og:title"', "content", meta.title);
  if (meta.url) {
    page = setAttr(page, 'property="og:url"', "content", meta.url);
    page = setAttr(page, 'rel="canonical"', "href", meta.url);
  } else {
    page = page.replace(/\s*<meta\s+property="og:url"[^>]*>/, "").replace(/\s*<link\s+rel="canonical"[^>]*>/, "");
  }
  if (meta.robots) page = setAttr(page, 'name="robots"', "content", meta.robots);
  if (meta.description) {
    page = setAttr(page, 'property="og:description"', "content", meta.description);
    page = setAttr(page, 'name="description"', "content", meta.description);
  }
  return page;
}
