import { test, expect } from "@playwright/test";

test.describe("photography tag filters", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("stay on one scrollable row on phones", async ({ page }) => {
    await page.goto("/photography");
    const filters = page.locator("#photo-filters");
    const tags = filters.locator("ui-tag");
    await expect(tags.first()).toBeVisible();

    const tops = await tags.evaluateAll((els) => els.map((el) => Math.round(el.getBoundingClientRect().top)));
    expect(new Set(tops).size).toBe(1);

    const { scrollWidth, clientWidth } = await filters.evaluate((el) => ({
      scrollWidth: el.scrollWidth,
      clientWidth: el.clientWidth,
    }));
    test.skip(scrollWidth <= clientWidth, "all tags fit on one screen");
    expect(scrollWidth).toBeGreaterThan(clientWidth);
  });

  test("scroll a tag from the URL into view", async ({ page }) => {
    await page.goto("/photography");
    const tags = page.locator("#photo-filters ui-tag");
    await expect(tags.first()).toBeVisible();
    const last = await tags.last().getAttribute("data-tag");
    test.skip(!last || last === "all", "no tags to filter by");

    await page.goto(`/photography?tag=${encodeURIComponent(last!)}`);
    const tag = page.locator(`#photo-filters ui-tag[data-tag="${last}"]`);
    await expect(tag).toHaveAttribute("state", "selected");
    await expect(tag).toBeInViewport({ ratio: 1 });
  });

  test("group the tag options in a labelled listbox", async ({ page }) => {
    await page.goto("/photography");
    const filters = page.locator("#photo-filters");
    await expect(filters).toHaveAttribute("role", "listbox");
    await expect(filters).toHaveAttribute("aria-multiselectable", "true");
    await expect(filters).toHaveAccessibleName("Filter photos by tag");
    await expect(filters.locator("ui-tag").first()).toHaveAttribute("role", "option");
  });
});
