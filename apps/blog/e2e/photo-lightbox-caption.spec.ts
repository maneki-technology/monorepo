import { test, expect, type Page } from "@playwright/test";

test.use({ hasTouch: true });

async function openFirstPhoto(page: Page) {
  await page.goto("/photography");
  await page.waitForLoadState("networkidle");
  const tiles = page.locator("photo-grid .grid-item");
  await expect(tiles.first()).toBeVisible();
  await tiles.first().click();
  const lightbox = page.locator("photo-lightbox");
  await expect(lightbox).toHaveAttribute("open", "");
  await expect.poll(() => lightbox.evaluate((el) => getComputedStyle(el).opacity)).toBe("1");
  return lightbox;
}

// iPad Safari's 100vh includes the space under its toolbars, so the visible lightbox is shorter than 100vh.
// Lifting the lightbox's bottom edge reproduces that in Chromium.
for (const viewport of [
  { width: 1180, height: 820 },
  { width: 820, height: 1180 },
]) {
  test(`title stays below the photo on a ${viewport.width}x${viewport.height} tablet`, async ({ page }) => {
    await page.setViewportSize(viewport);
    const lightbox = await openFirstPhoto(page);
    const hasCaption = await lightbox.evaluate((el) =>
      el.shadowRoot!.querySelector(".container")!.classList.contains("has-caption"),
    );
    test.skip(!hasCaption, "first photo has no title");

    await lightbox.evaluate((el) => (el.style.bottom = "80px"));
    const photo = (await page.locator("photo-lightbox img.full").boundingBox())!;
    const caption = (await page.locator("photo-lightbox .caption").boundingBox())!;
    expect(photo.y + photo.height).toBeLessThanOrEqual(caption.y);
  });
}
