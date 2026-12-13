import { test, expect } from "@playwright/test";

test.describe("404 page", () => {
  test("has a heading and links back into the site", async ({ page }) => {
    await page.goto("/no-such-page");
    await expect(page.getByRole("heading", { level: 1, name: "Page not found" })).toBeVisible();
    await expect(page).toHaveTitle(/^Page not found — /);

    const main = page.locator("#content");
    for (const href of ["/", "/portfolio", "/photography"]) {
      await expect(main.locator(`a[href="${href}"]`)).toBeVisible();
    }

    await main.locator('a[href="/portfolio"]').click();
    await expect(page).toHaveURL(/\/portfolio$/);
    await expect(page.getByRole("heading", { level: 1, name: "Portfolio" })).toBeVisible();
  });
});
