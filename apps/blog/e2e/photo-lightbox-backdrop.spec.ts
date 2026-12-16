import { test, expect } from "@playwright/test";

// iOS Safari draws page content under its status bar and toolbars. The backdrop has to reach
// past the viewport so those strips darken with the fade instead of after it.
test("the lightbox backdrop reaches past every edge of the viewport", async ({ page }) => {
  await page.goto("/photography");
  await page.waitForLoadState("networkidle");
  await page.locator("photo-grid .grid-item").first().click();
  await expect(page.locator("photo-lightbox")).toHaveAttribute("open", "");

  const { rect, w, h } = await page.evaluate(() => {
    const r = document.querySelector("photo-lightbox")!.shadowRoot!.querySelector(".backdrop")!.getBoundingClientRect();
    return { rect: { top: r.top, left: r.left, bottom: r.bottom, right: r.right }, w: innerWidth, h: innerHeight };
  });
  expect(rect.top).toBeLessThan(-100);
  expect(rect.left).toBeLessThan(-100);
  expect(rect.bottom).toBeGreaterThan(h + 100);
  expect(rect.right).toBeGreaterThan(w + 100);
  // Nothing past the viewport becomes scrollable.
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(w);
});
