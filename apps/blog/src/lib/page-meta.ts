/** Page-level <head> values written into the prerendered HTML shell. */
export interface PageMeta {
  title: string;
  url: string;
  description?: string;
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
  page = setAttr(page, 'property="og:url"', "content", meta.url);
  page = setAttr(page, 'rel="canonical"', "href", meta.url);
  if (meta.description) {
    page = setAttr(page, 'property="og:description"', "content", meta.description);
    page = setAttr(page, 'name="description"', "content", meta.description);
  }
  return page;
}
