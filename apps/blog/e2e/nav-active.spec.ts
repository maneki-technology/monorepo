import { test, expect } from "@playwright/test";

test.describe("menu highlight", () => {
  test("Portfolio stays highlighted on a project page", async ({ page }) => {
    await page.goto("/portfolio");
    const portfolio = page.locator('nav a[data-route="portfolio"]');
    await expect(portfolio).toHaveClass(/\bactive\b/);

    const project = page.locator('#content a[href^="/project/"]').first();
    const href = await project.getAttribute("href");
    await project.click();
    await expect(page).toHaveURL(new RegExp(`${href}$`));
    await expect(portfolio).toHaveClass(/\bactive\b/);
    await expect(page.locator("nav a.active")).toHaveCount(1);

    // Opening the project page directly highlights it too
    await page.goto(href!);
    await expect(portfolio).toHaveClass(/\bactive\b/);
    await expect(page.locator("nav a.active")).toHaveCount(1);
  });
});

test("featured project descriptions on the home page are not cut off", async ({ page }) => {
  await page.goto("/");
  const descriptions = page.locator(".featured-project-description");
  const count = await descriptions.count();
  for (let i = 0; i < count; i++) {
    const { scroll, client } = await descriptions
      .nth(i)
      .evaluate((el) => ({ scroll: el.scrollHeight, client: el.clientHeight }));
    expect(scroll, `description ${i + 1}`).toBeLessThanOrEqual(client + 1);
  }
});
