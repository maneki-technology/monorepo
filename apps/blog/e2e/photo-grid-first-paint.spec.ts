import { expect, test } from "@playwright/test";

const firstTileImage = () => {
  const tile = document.querySelector("photo-grid")?.shadowRoot?.querySelector(".grid-item ui-image");
  return tile?.shadowRoot?.querySelector("img") ?? null;
};

test("a phone paints the first photo from the HTML, then hands over to the grid tile", async ({ page, request }) => {
  const html = await (await request.get("/photography")).text();
  test.skip(!html.includes("photo-grid-first"), "no photos in this build");

  // The second photo is below the fold on one column, so it is only preloaded on wider screens.
  const preloads = [...html.matchAll(/<link rel="preload" href="https:[^>]*as="image"[^>]*>/g)].map((m) => m[0]);
  expect(preloads.length).toBeGreaterThan(0);
  expect(preloads[0]).not.toContain("media=");
  if (preloads[1]) expect(preloads[1]).toContain('media="(min-width: 640px)"');

  await page.setViewportSize({ width: 412, height: 823 });
  await page.goto("/photography");
  await page.waitForLoadState("networkidle");

  // The prerendered photo is gone and the grid's own tile shows the same file, fully opaque.
  await expect(page.locator("photo-grid .photo-grid-first")).toHaveCount(0);
  const tile = await page.waitForFunction(firstTileImage);
  const state = await tile.evaluate((img) => {
    const el = img as HTMLImageElement;
    return { complete: el.complete, width: el.naturalWidth, opacity: getComputedStyle(el).opacity };
  });
  expect(state.complete).toBe(true);
  expect(state.width).toBeGreaterThan(0);
  expect(state.opacity).toBe("1");
});

test("a wide screen never shows the prerendered first photo", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/photography");
  const first = page.locator("photo-grid .photo-grid-first");
  if ((await first.count()) > 0) await expect(first).toBeHidden();
  await page.waitForFunction(firstTileImage);
  await expect(first).toHaveCount(0);
});
