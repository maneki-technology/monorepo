import { expect, test, type Page } from "@playwright/test";

/**
 * Checks the styles the browser actually applies on the built site, so CSS that is
 * missing, overridden or no longer matching fails here whatever the cause.
 */

/** Computed value of `property` for a throwaway element styled with `value` (resolves var() and color-mix). */
async function resolved(page: Page, property: string, value: string): Promise<string> {
  return page.evaluate(
    ([prop, val]) => {
      const probe = document.createElement("div");
      probe.style.setProperty(prop, val);
      document.body.append(probe);
      const out = getComputedStyle(probe).getPropertyValue(prop);
      probe.remove();
      return out;
    },
    [property, value],
  );
}

const rootVar = (page: Page, name: string) =>
  page.evaluate((n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim(), name);

const setTheme = (page: Page, theme: string | null) =>
  page.evaluate((t) => {
    if (t) document.documentElement.setAttribute("data-theme", t);
    else document.documentElement.removeAttribute("data-theme");
  }, theme);

test("accent colours are defined for light and dark themes", async ({ page }) => {
  await page.goto("/");
  await setTheme(page, null);
  const light = await rootVar(page, "--blog-accent");
  expect(light, "--blog-accent on :root").not.toBe("");

  await setTheme(page, "heroui-dark");
  const dark = await rootVar(page, "--blog-accent");
  expect(dark, "--blog-accent in the dark theme").not.toBe("");
  expect(dark).not.toBe(light);
});

/** Design tokens each article heading level must resolve to. */
const HEADING_TOKENS = {
  H2: { size: "--fd-type-heading-03-font-size", weight: "--fd-type-heading-03-font-weight", margin: "--fd-space-6" },
  H3: { size: "--fd-type-heading-04-font-size", weight: "--fd-type-heading-04-font-weight", margin: "--fd-space-4" },
} as const;

/** The first article h2 or h3 has its level's size, weight and top margin, whichever level the content uses. */
async function expectArticleHeading(page: Page) {
  const heading = page.locator(".post-content :is(h2, h3)").first();
  await expect(heading).toBeVisible();
  const style = await heading.evaluate((el) => {
    const s = getComputedStyle(el);
    return { tag: el.tagName as "H2" | "H3", fontSize: s.fontSize, fontWeight: s.fontWeight, marginTop: s.marginTop };
  });
  const tokens = HEADING_TOKENS[style.tag];
  // Browser defaults can match one value, so all three together tell the article styles apart
  expect(style.fontSize).toBe(await resolved(page, "font-size", `var(${tokens.size})`));
  expect(style.fontWeight).toBe(await resolved(page, "font-weight", `var(${tokens.weight})`));
  expect(style.marginTop).toBe(await resolved(page, "margin-top", `var(${tokens.margin})`));
  expect(parseFloat(style.marginTop)).toBeGreaterThan(0);
}

/** Opens the first item `listPath` links to under `prefix`, or skips when the database has none. */
async function openFirst(page: Page, listPath: string, prefix: string) {
  await page.goto(listPath);
  const href = await page
    .locator(`#content a[href^="${prefix}"]`)
    .first()
    .getAttribute("href", { timeout: 2_000 })
    .catch(() => null);
  test.skip(!href, `no ${prefix} pages in this database`);
  await page.goto(href!);
}

test("post headings, spacing and inline code use the article styles", async ({ page }) => {
  await openFirst(page, "/blog", "/post/");
  await expectArticleHeading(page);

  const code = page.locator(".post-content pre code").first();
  if ((await code.count()) === 0) return;
  expect(await code.evaluate((el) => getComputedStyle(el).fontFamily)).toContain("Roboto Mono");
});

test("project pages use the article styles", async ({ page }) => {
  await openFirst(page, "/portfolio", "/project/");
  await expectArticleHeading(page);
});

test("project cards without a cover show accent initials on the pattern", async ({ page }) => {
  await page.goto("/portfolio");
  const media = page.locator(".project-card-media.is-empty").first();
  await expect(media).toBeVisible();

  const { color, textColor, backgroundImage } = await media.evaluate((el) => ({
    color: getComputedStyle(el.querySelector(".project-card-initials")!).color,
    textColor: getComputedStyle(document.body).color,
    backgroundImage: getComputedStyle(el).backgroundImage,
  }));
  // Without the accent variable the initials fall back to the text colour
  expect(color).not.toBe(textColor);
  expect(color).toBe(await resolved(page, "color", "color-mix(in srgb, var(--blog-accent) 70%, transparent)"));
  expect(backgroundImage).toContain("radial-gradient");
});
