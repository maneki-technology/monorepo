import { test, expect } from "@playwright/test";

const htmlBackground = (page: import("@playwright/test").Page) =>
  page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor);

// iOS Safari fills the strips behind its status bar and toolbars with the page background,
// so <html> has to turn black with the lightbox, not after it.
test.describe("photo lightbox page tint", () => {
  test("the page background fades to black with the lightbox and back on close", async ({ page }) => {
    await page.goto("/photography");
    await page.waitForLoadState("networkidle");
    const before = await htmlBackground(page);
    expect(before).not.toBe("rgb(0, 0, 0)");

    const lightbox = page.locator("photo-lightbox");
    await page.locator("photo-grid .grid-item").first().click();
    await expect(lightbox).toHaveAttribute("open", "");

    // Same transition as the backdrop fade, so both move together.
    expect(await page.evaluate(() => getComputedStyle(document.documentElement).transition)).toContain(
      "background-color 0.25s",
    );
    await expect.poll(() => htmlBackground(page)).toBe("rgb(0, 0, 0)");

    await page.keyboard.press("Escape");
    await expect(lightbox).not.toHaveAttribute("open", "");
    await expect.poll(() => htmlBackground(page)).toBe(before);
    // The inline styles are cleaned up once the fade-out is over.
    await expect
      .poll(() => page.evaluate(() => document.documentElement.getAttribute("style") ?? ""))
      .not.toMatch(/background|transition/);
  });

  test("a page loaded on a photo starts black, with no fade", async ({ page }) => {
    await page.goto("/photography");
    await page.waitForLoadState("networkidle");
    await page.locator("photo-grid .grid-item").first().click();
    await expect(page).toHaveURL(/\/photography\/\d+$/);
    const path = new URL(page.url()).pathname;

    await page.goto(path);
    await expect(page.locator("photo-lightbox")).toHaveAttribute("open", "");
    expect(await htmlBackground(page)).toBe("rgb(0, 0, 0)");
  });
});
