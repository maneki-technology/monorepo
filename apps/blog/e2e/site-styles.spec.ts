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

/** The first article h2 has the heading-03 size and weight and the space-6 top margin. */
async function expectArticleHeading(page: Page) {
  const h2 = page.locator(".post-content h2").first();
  await expect(h2).toBeVisible();
  const style = await h2.evaluate((el) => {
    const s = getComputedStyle(el);
    return { fontSize: s.fontSize, fontWeight: s.fontWeight, marginTop: s.marginTop };
  });
  // The browser's default h2 is also 24px, so weight and margin are what tell the article styles apart
  expect(style.fontSize).toBe(await resolved(page, "font-size", "var(--fd-type-heading-03-font-size)"));
  expect(style.fontWeight).toBe(await resolved(page, "font-weight", "var(--fd-type-heading-03-font-weight)"));
  expect(style.marginTop).toBe(await resolved(page, "margin-top", "var(--fd-space-6)"));
  expect(parseFloat(style.marginTop)).toBeGreaterThan(0);
}

test("post headings, spacing and inline code use the article styles", async ({ page }) => {
  await page.goto("/post/2026-12-01-first-post");
  await expectArticleHeading(page);

  const code = page.locator(".post-content pre code").first();
  await expect(code).toBeVisible();
  expect(await code.evaluate((el) => getComputedStyle(el).fontFamily)).toContain("Roboto Mono");
});

test("project pages use the article styles", async ({ page }) => {
  await page.goto("/portfolio");
  const href = await page.locator('#content a[href^="/project/"]').first().getAttribute("href");
  await page.goto(href!);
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
