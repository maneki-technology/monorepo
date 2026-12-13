import { test, expect, type Page } from "@playwright/test";

async function openWithInfo(page: Page) {
  await page.goto("/photography");
  await page.waitForLoadState("networkidle");
  const tiles = page.locator("photo-grid .grid-item");
  await expect(tiles.first()).toBeVisible();
  await tiles.first().click();
  const lightbox = page.locator("photo-lightbox");
  await expect(lightbox).toHaveAttribute("open", "");
  await expect.poll(() => lightbox.evaluate((el) => getComputedStyle(el).opacity)).toBe("1");
  await page.keyboard.press("i");
  const panel = page.locator("photo-lightbox .exif-panel");
  await expect(panel).toHaveClass(/\bopen\b/);
  // Let the slide-in finish before measuring or tapping.
  await expect
    .poll(() => panel.evaluate((el) => getComputedStyle(el).transform))
    .toMatch(/^(none|matrix\(1, 0, 0, 1, 0, 0\))$/);
  return { lightbox, panel };
}

test.describe("photo lightbox info panel", () => {
  test("Escape closes the info panel before the lightbox", async ({ page }) => {
    const { lightbox, panel } = await openWithInfo(page);
    await page.keyboard.press("Escape");
    await expect(panel).not.toHaveClass(/\bopen\b/);
    await expect(lightbox).toHaveAttribute("open", "");
    await page.keyboard.press("Escape");
    await expect(lightbox).not.toHaveAttribute("open", "");
  });

  test("tapping the photo closes the info panel", async ({ page }) => {
    const { lightbox, panel } = await openWithInfo(page);
    const box = await page.locator("photo-lightbox img.full").boundingBox();
    await page.mouse.click(box!.x + box!.width / 2, box!.y + 20);
    await expect(panel).not.toHaveClass(/\bopen\b/);
    await expect(lightbox).toHaveAttribute("open", "");
    await expect(lightbox).not.toHaveAttribute("controls-hidden", "");
  });

  test("dragging the phone sheet down closes it", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const { lightbox, panel } = await openWithInfo(page);
    const box = (await panel.boundingBox())!;
    const handle = { x: box.x + box.width / 2, y: box.y + 12 };
    await page.mouse.move(handle.x, handle.y);
    await page.mouse.down();
    await page.mouse.move(handle.x, handle.y + 150, { steps: 8 });
    await page.mouse.up();
    await expect(panel).not.toHaveClass(/\bopen\b/);
    await expect(lightbox).toHaveAttribute("open", "");
  });

  test("a short drag on the phone sheet springs back", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const { panel } = await openWithInfo(page);
    const box = (await panel.boundingBox())!;
    const handle = { x: box.x + box.width / 2, y: box.y + 12 };
    await page.mouse.move(handle.x, handle.y);
    await page.mouse.down();
    await page.mouse.move(handle.x, handle.y + 30, { steps: 10 });
    await page.waitForTimeout(600);
    await page.mouse.up();
    await expect(panel).toHaveClass(/\bopen\b/);
  });
});

test.describe("photo lightbox info sheet on a touch screen", () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });

  async function open(page: Page) {
    await page.goto("/photography");
    await page.waitForLoadState("networkidle");
    const tiles = page.locator("photo-grid .grid-item");
    await expect(tiles.first()).toBeVisible();
    await tiles.first().click();
    const lightbox = page.locator("photo-lightbox");
    await expect(lightbox).toHaveAttribute("open", "");
    await expect.poll(() => lightbox.evaluate((el) => getComputedStyle(el).opacity)).toBe("1");
    return { lightbox, panel: page.locator("photo-lightbox .exif-panel") };
  }

  async function swipe(page: Page, x: number, fromY: number, toY: number) {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y: fromY }] });
    for (let i = 1; i <= 8; i++) {
      const y = fromY + ((toY - fromY) * i) / 8;
      await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x, y }] });
    }
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  }

  test("swiping up on the photo opens the info sheet", async ({ page, browserName }) => {
    test.skip(browserName !== "chromium", "touch is driven through the Chromium protocol");
    const { lightbox, panel } = await open(page);
    await swipe(page, 195, 500, 250);
    await expect(panel).toHaveClass(/\bopen\b/);
    await expect(lightbox).toHaveAttribute("open", "");
  });

  test("a swipe up from the bottom edge leaves the sheet closed", async ({ page, browserName }) => {
    test.skip(browserName !== "chromium", "touch is driven through the Chromium protocol");
    const { lightbox, panel } = await open(page);
    await swipe(page, 195, 834, 584);
    await page.waitForTimeout(400);
    await expect(panel).not.toHaveClass(/\bopen\b/);
    await expect(lightbox).toHaveAttribute("open", "");
  });
});
