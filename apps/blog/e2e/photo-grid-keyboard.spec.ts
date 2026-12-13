import { test, expect } from "@playwright/test";

test.describe("photo grid keyboard", () => {
  test("Enter and Space open a photo, closing returns focus to its tile", async ({ page }) => {
    await page.goto("/photography");
    const tiles = page.locator("photo-grid .grid-item");
    const lightbox = page.locator("photo-lightbox");
    const tile = tiles.first();
    await expect(tile).toBeVisible();

    await tile.focus();
    await expect(tile).toBeFocused();
    await expect(tile).toHaveCSS("outline-style", "solid");

    await page.keyboard.press("Enter");
    await expect(lightbox).toHaveAttribute("open", "");
    await page.keyboard.press("Escape");
    await expect(lightbox).not.toHaveAttribute("open", "");
    await expect(tile).toBeFocused();

    await page.keyboard.press("Space");
    await expect(lightbox).toHaveAttribute("open", "");
  });
});
