import { test, expect } from "@playwright/test";

// Regression: closing the lightbox on /photography used to jump the page back to the top.
test.describe("photo lightbox scroll position", () => {
  test("opening and closing the lightbox keeps the page where it was", async ({ page }) => {
    await page.goto("/photography");
    await page.waitForLoadState("networkidle");

    const tiles = page.locator("photo-grid .grid-item");
    await expect(tiles.first()).toBeVisible();

    // Scroll about halfway down the page, so a jump to the top is easy to tell apart.
    const maxScroll = await page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight);
    test.skip(maxScroll < 200, "not enough photos in this build to scroll the page");
    await page.evaluate((y) => window.scrollTo(0, y), Math.round(maxScroll / 2));

    // Click a tile well inside the viewport. Use mouse coordinates, not locator.click(), so
    // Playwright never scrolls the page itself to reach the tile.
    const openTile = async () => {
      const center = await page.evaluate(() => {
        const grid = document.querySelector("photo-grid");
        const items = Array.from(grid?.shadowRoot?.querySelectorAll<HTMLElement>(".grid-item") ?? []);
        const tile = items.find((el) => {
          const r = el.getBoundingClientRect();
          return r.top >= 50 && r.bottom <= window.innerHeight - 50 && r.height > 0;
        });
        if (!tile) return null;
        const r = tile.getBoundingClientRect();
        return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      });
      expect(center).not.toBeNull();
      await page.mouse.click(center!.x, center!.y);
      await expect(lightbox).toHaveAttribute("open", "");
    };

    const lightbox = page.locator("photo-lightbox");
    const before = await page.evaluate(() => window.scrollY);
    expect(before).toBeGreaterThan(100);

    await openTile();
    // The page behind the backdrop must not move while the lightbox is open either.
    expect(await page.evaluate(() => window.scrollY)).toBe(before);
    await page.locator("photo-lightbox .close-btn").click();
    await expect(lightbox).not.toHaveAttribute("open", "");
    expect(await page.evaluate(() => window.scrollY)).toBe(before);

    // Closing with Escape goes through the same path; check it too. Wait for the fade-out
    // first, or the click lands on the still-visible backdrop.
    await expect(lightbox).toBeHidden();
    await openTile();
    await page.keyboard.press("Escape");
    await expect(lightbox).not.toHaveAttribute("open", "");
    expect(await page.evaluate(() => window.scrollY)).toBe(before);
  });
});
