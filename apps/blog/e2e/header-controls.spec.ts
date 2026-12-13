import { test, expect } from "@playwright/test";

const theme = (page: import("@playwright/test").Page) =>
  page.evaluate(() => document.documentElement.getAttribute("data-theme"));

test("follows the system theme until the reader picks one", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/blog");
  expect(await theme(page)).toBe("heroui-dark");

  await page.emulateMedia({ colorScheme: "light" });
  await expect.poll(() => theme(page)).toBe("heroui");

  await page.getByRole("button", { name: "Switch to dark mode" }).click();
  expect(await theme(page)).toBe("heroui-dark");

  // A saved choice wins over the system theme, also after a reload.
  await page.reload();
  expect(await theme(page)).toBe("heroui-dark");
  await page.emulateMedia({ colorScheme: "light" });
  expect(await theme(page)).toBe("heroui-dark");
  await expect(page.getByRole("button", { name: "Switch to light mode" })).toBeVisible();
});

test("contrast button says what it does", async ({ page }) => {
  await page.goto("/blog");
  await page.getByRole("button", { name: "Soften text contrast" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-muted", "");
  await page.getByRole("button", { name: "Restore full text contrast" }).click();
  await expect(page.locator("html")).not.toHaveAttribute("data-muted", "");
});

test("header links can be tapped just outside their text", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/blog");
  const box = await page.locator('nav a[data-route="about"]').boundingBox();
  expect(box).not.toBeNull();
  const hit = await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.closest("a")?.getAttribute("href"), {
    x: box!.x + box!.width / 2,
    y: box!.y - 6,
  });
  expect(hit).toBe("/about");
});
