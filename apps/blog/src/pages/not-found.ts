/**
 * 404 page, shared by the SPA router and the prerendered dist/404.html.
 */

export const NOT_FOUND_TITLE = "Page not found";
export const NOT_FOUND_TEXT = "This page doesn't exist, or it has moved.";

const LINKS: [href: string, label: string][] = [
  ["/", "Go to the home page"],
  ["/portfolio", "See the portfolio"],
  ["/photography", "Browse the photos"],
];

export function renderNotFound(): string {
  const links = LINKS.map(
    ([href, label]) =>
      `<a href="${href}" class="inline-link body-02 arrow-link"><span class="link-text">${label}</span> <span class="arrow-right">→</span></a>`,
  ).join("\n      ");
  return `
    <section class="mb-5">
      <h1 class="heading-02 mb-2">${NOT_FOUND_TITLE}</h1>
      <p class="body-01 text-secondary">${NOT_FOUND_TEXT}</p>
      <div class="row gap-2 mt-3">
      ${links}
      </div>
    </section>
  `;
}
