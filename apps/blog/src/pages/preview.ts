import type { Route } from "../router.js";

/**
 * Client route for /preview/<token>. The draft itself is only in the prerendered HTML,
 * so the route reuses that markup instead of loading draft data.
 */
export function findPreviewRoute(id: string): Route | undefined {
  const token = id.slice("preview/".length);
  const article = document.querySelector<HTMLElement>(`#content article[data-preview="${CSS.escape(token)}"]`);
  if (!article) return undefined;
  const html = article.outerHTML;
  const title = article.querySelector("h1")?.textContent ?? undefined;
  const description = document.querySelector('meta[name="description"]')?.getAttribute("content") ?? undefined;
  return {
    id,
    render: () => html,
    meta: { title: title && `[Draft] ${title}`, description },
    showProgress: true,
  };
}
