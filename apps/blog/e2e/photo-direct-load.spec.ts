import { test, expect, type Page } from "@playwright/test";

/** Path of the first photo's own page, read from the address the lightbox sets. */
async function firstPhotoPath(page: Page): Promise<string> {
  await page.goto("/photography");
  await page.waitForLoadState("networkidle");
  await page.locator("photo-grid .grid-item").first().click();
  await expect(page).toHaveURL(/\/photography\/\d+$/);
  return new URL(page.url()).pathname;
}

/** Records how the lightbox looks in the very moment it opens, before any transition has run. */
async function watchOpening(page: Page): Promise<void> {
  await page.addInitScript(() => {
    new MutationObserver((records) => {
      for (const r of records) {
        const el = r.target as HTMLElement;
        if (el.localName === "photo-lightbox" && el.hasAttribute("open") && !("openedWith" in window)) {
          Object.assign(window, { openedWith: getComputedStyle(el).opacity });
        }
      }
    }).observe(document, { subtree: true, attributes: true, attributeFilter: ["open"] });
  });
}
const openedWith = (page: Page) => page.evaluate(() => (window as unknown as { openedWith?: string }).openedWith);

test.describe("loading a photo's page directly", () => {
  test("the page arrives with the photo first, above the gallery", async ({ page, request }) => {
    const path = await firstPhotoPath(page);
    const html = await (await request.get(path)).text();
    const content = html.slice(html.indexOf('id="content"'));
    expect(content.indexOf('id="photo-cover"')).toBeGreaterThan(0);
    expect(content.indexOf('id="photo-cover"')).toBeLessThan(content.indexOf("<h1"));
    expect(html).toMatch(/<photo-lightbox[^>]*data-direct/);

    const gallery = await (await request.get("/photography")).text();
    expect(gallery).not.toContain('id="photo-cover"');
    expect(gallery).not.toMatch(/<photo-lightbox[^>]*data-direct/);
  });

  test("the lightbox is already open, with no fade and no page transition", async ({ page }) => {
    const path = await firstPhotoPath(page);
    await watchOpening(page);
    await page.goto(path);
    const lightbox = page.locator("photo-lightbox");
    await expect(lightbox).toHaveAttribute("open", "");
    expect(await openedWith(page)).toBe("1");
    expect(await page.locator("#content").evaluate((el) => getComputedStyle(el).animationName)).toBe("none");

    await expect(page.locator("#photo-cover")).toHaveCount(0);
    await expect(lightbox).not.toHaveAttribute("instant", "");
  });

  test("reloading on a photo comes back the same way", async ({ page }) => {
    const path = await firstPhotoPath(page);
    await watchOpening(page);
    await page.reload();
    await expect(page).toHaveURL(new RegExp(`${path}$`));
    await expect(page.locator("photo-lightbox")).toHaveAttribute("open", "");
    expect(await openedWith(page)).toBe("1");
    await expect(page.locator("#photo-cover")).toHaveCount(0);
  });

  test("photos opened from the grid still fade in", async ({ page }) => {
    await watchOpening(page);
    await page.goto("/photography");
    await page.waitForLoadState("networkidle");
    await page.locator("photo-grid .grid-item").first().click();
    await expect(page.locator("photo-lightbox")).toHaveAttribute("open", "");
    expect(await openedWith(page)).toBe("0");
  });

  test("without scripts the cover stays out of the way", async ({ browser, page }) => {
    const path = await firstPhotoPath(page);
    const context = await browser.newContext({ javaScriptEnabled: false });
    const noJs = await context.newPage();
    await noJs.goto(path);
    await expect(noJs.locator("#photo-cover")).toBeHidden();
    await expect(noJs.locator("h1")).toBeVisible();
    await context.close();
  });
});
