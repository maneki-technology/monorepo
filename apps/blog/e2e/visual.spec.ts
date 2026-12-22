import { expect, test, type Page } from "@playwright/test";

/**
 * Full-page screenshots of the public pages, on the seeded fixture content.
 * Baselines live in e2e/snapshots and are regenerated through the update-snapshots
 * workflow (add the update-snapshots label to the PR).
 */

const pages: [name: string, path: string][] = [
  ["home", "/"],
  ["blog", "/blog"],
  ["post", "/post/2026-12-01-first-post"],
  ["portfolio", "/portfolio"],
  ["project", "/project/example-dashboard"],
  ["photography", "/photography"],
  ["map", "/map"],
  ["about", "/about"],
  ["resume", "/resume"],
  ["not-found", "/no-such-page"],
];

test.beforeEach(async ({ page }) => {
  // Same "random" sequence on every load: the home polaroids and map marks stay put
  await page.addInitScript(() => {
    let a = 0x2f6b2d;
    Math.random = () => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  });
});

/**
 * Waits until fonts and every image on the page, shadow roots included, have loaded.
 * Lazy images are switched to eager first: below the fold they would never load, and
 * a full-page shot would catch them half way.
 */
async function settle(page: Page): Promise<void> {
  await page.waitForLoadState("networkidle");
  await page.evaluate(async () => {
    await document.fonts.ready;
    const images: HTMLImageElement[] = [];
    const collect = (root: Document | ShadowRoot) => {
      images.push(...Array.from(root.querySelectorAll("img")));
      root.querySelectorAll("*").forEach((el) => el.shadowRoot && collect(el.shadowRoot));
    };
    collect(document);
    for (const img of images) img.loading = "eager";
    const loaded = (img: HTMLImageElement) =>
      img.complete
        ? null
        : new Promise((resolve) => {
            img.addEventListener("load", resolve, { once: true });
            img.addEventListener("error", resolve, { once: true });
          });
    await Promise.all(images.map(loaded));
  });
}

for (const [name, path] of pages) {
  test(`visual: ${name}`, async ({ page }) => {
    await page.goto(path);
    await settle(page);
    await expect(page).toHaveScreenshot(`${name}.png`, { fullPage: true, animations: "disabled" });
  });
}

test("visual: lightbox", async ({ page }) => {
  await page.goto("/photography");
  await settle(page);
  await page.locator("photo-grid .grid-item").first().click();
  await expect(page).toHaveURL(/\/photography\/\d+$/);
  await settle(page);
  await expect(page).toHaveScreenshot("lightbox.png", { animations: "disabled" });
});
