import { test, expect } from "@playwright/test";

test.describe("photo lightbox and browser history", () => {
  test("Back closes the lightbox and stays on the page, Forward opens it again", async ({ page }) => {
    await page.goto("/photography");
    await page.waitForLoadState("networkidle");
    const tiles = page.locator("photo-grid .grid-item");
    await expect(tiles.first()).toBeVisible();

    const lightbox = page.locator("photo-lightbox");
    await tiles.first().click();
    await expect(lightbox).toHaveAttribute("open", "");
    await expect(page).toHaveURL(/\/photography\/\d+$/);

    await page.goBack();
    await expect(lightbox).not.toHaveAttribute("open", "");
    await expect(page).toHaveURL(/\/photography$/);
    await expect(tiles.first()).toBeVisible();

    await page.goForward();
    await expect(lightbox).toHaveAttribute("open", "");
    await expect(page).toHaveURL(/\/photography\/\d+$/);
  });

  test("closing with the button leaves no extra history entry", async ({ page }) => {
    await page.goto("/");
    await page.goto("/photography");
    await page.waitForLoadState("networkidle");
    const tiles = page.locator("photo-grid .grid-item");
    await expect(tiles.first()).toBeVisible();

    const lightbox = page.locator("photo-lightbox");
    await tiles.first().click();
    await expect(lightbox).toHaveAttribute("open", "");
    await page.locator("photo-lightbox .close-btn").click();
    await expect(lightbox).not.toHaveAttribute("open", "");
    await expect(page).toHaveURL(/\/photography$/);

    // One Back now leaves /photography instead of reopening the photo.
    await page.goBack();
    await expect(page).not.toHaveURL(/\/photography/);
  });

  test("a deep link opens the photo and Back shows the grid", async ({ page }) => {
    await page.goto("/photography");
    await page.waitForLoadState("networkidle");
    await page.locator("photo-grid .grid-item").first().click();
    const lightbox = page.locator("photo-lightbox");
    await expect(lightbox).toHaveAttribute("open", "");
    const deepLink = page.url();

    await page.goto(deepLink);
    await page.waitForLoadState("networkidle");
    await expect(lightbox).toHaveAttribute("open", "");
    await page.goBack();
    await expect(lightbox).not.toHaveAttribute("open", "");
    await expect(page).toHaveURL(/\/photography$/);
  });
});
