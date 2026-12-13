import { expect, test } from "@playwright/test";

test("the header stays put when opening photography on a wide screen", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/blog");
  await page.waitForLoadState("networkidle");
  const before = {
    name: await page.locator(".site-name").boundingBox(),
    nav: await page.locator("nav").boundingBox(),
  };
  const mainBefore = await page.locator("main").boundingBox();

  await page.locator('nav a[data-route="photography"]').click();
  await expect(page.locator("body")).toHaveClass(/wide-layout/);
  // Wait past the 0.4s width transition.
  await page.waitForTimeout(600);

  expect(await page.locator(".site-name").boundingBox()).toEqual(before.name);
  expect(await page.locator("nav").boundingBox()).toEqual(before.nav);
  const mainAfter = await page.locator("main").boundingBox();
  expect(mainAfter!.width).toBeGreaterThan(mainBefore!.width + 400);
});
