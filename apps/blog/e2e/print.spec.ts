import { test, expect } from "@playwright/test";

test.describe("printing", () => {
  test("prints the page content alone, with every section visible", async ({ page }) => {
    await page.goto("/resume");
    await page.emulateMedia({ media: "print" });

    await expect(page.locator("header")).toBeHidden();
    await expect(page.locator("footer")).toBeHidden();
    await expect(page.locator("#reading-progress")).toBeHidden();

    // Sections below the fold were never scrolled into view, so they are still waiting to reveal
    const faded = await page
      .locator("#content .reveal")
      .evaluateAll((els) => els.filter((el) => getComputedStyle(el).opacity !== "1").length);
    expect(faded).toBe(0);
  });

  test("prints in the light theme at full contrast, then restores the reader's choice", async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem("blog-theme", "dark");
      localStorage.setItem("blog-muted", "true");
    });
    await page.goto("/resume");
    const root = page.locator("html");
    const isMuted = () => page.evaluate(() => document.documentElement.hasAttribute("data-muted"));
    await expect(root).toHaveAttribute("data-theme", "heroui-dark");
    expect(await isMuted()).toBe(true);

    await page.evaluate(() => window.dispatchEvent(new Event("beforeprint")));
    await expect(root).toHaveAttribute("data-theme", "heroui");
    expect(await isMuted()).toBe(false);

    await page.evaluate(() => window.dispatchEvent(new Event("afterprint")));
    await expect(root).toHaveAttribute("data-theme", "heroui-dark");
    expect(await isMuted()).toBe(true);
    expect(await page.evaluate(() => localStorage.getItem("blog-theme"))).toBe("dark");
  });
});
