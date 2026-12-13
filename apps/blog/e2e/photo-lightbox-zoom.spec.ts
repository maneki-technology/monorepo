import { test, expect, type Page, type CDPSession } from "@playwright/test";

test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });

async function openFirstPhoto(page: Page) {
  await page.goto("/photography");
  await page.waitForLoadState("networkidle");
  const tiles = page.locator("photo-grid .grid-item");
  await expect(tiles.first()).toBeVisible();
  await tiles.first().click();
  const lightbox = page.locator("photo-lightbox");
  await expect(lightbox).toHaveAttribute("open", "");
  await expect.poll(() => lightbox.evaluate((el) => getComputedStyle(el).opacity)).toBe("1");
  return lightbox;
}

type Point = { x: number; y: number };

/** Moves one or two fingers from `from` to `to` in small steps. */
async function touchMove(cdp: CDPSession, from: Point[], to: Point[]) {
  const at = (t: number) => from.map((p, i) => ({ id: i, x: p.x + (to[i].x - p.x) * t, y: p.y + (to[i].y - p.y) * t }));
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: at(0) });
  for (let i = 1; i <= 10; i++) {
    await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: at(i / 10) });
  }
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
}

const zoomScale = (page: Page) =>
  page.locator("photo-lightbox .image-wrapper").evaluate((el) => Number(el.style.getPropertyValue("--zs") || 1));

test.describe("photo lightbox zoom", () => {
  test.beforeEach(({ browserName }) => {
    test.skip(browserName !== "chromium", "touch is driven through the Chromium protocol");
  });

  test("pinching out zooms in, pinching back in returns to the whole photo", async ({ page }) => {
    const lightbox = await openFirstPhoto(page);
    const cdp = await page.context().newCDPSession(page);
    const c = { x: 195, y: 422 };
    await touchMove(
      cdp,
      [
        { x: c.x - 40, y: c.y },
        { x: c.x + 40, y: c.y },
      ],
      [
        { x: c.x - 120, y: c.y },
        { x: c.x + 120, y: c.y },
      ],
    );
    await expect(lightbox).toHaveAttribute("zoomed", "");
    expect(await zoomScale(page)).toBeGreaterThan(2);
    await expect(lightbox).toHaveAttribute("open", "");

    await touchMove(
      cdp,
      [
        { x: c.x - 120, y: c.y },
        { x: c.x + 120, y: c.y },
      ],
      [
        { x: c.x - 20, y: c.y },
        { x: c.x + 20, y: c.y },
      ],
    );
    await expect(lightbox).not.toHaveAttribute("zoomed", "");
    expect(await zoomScale(page)).toBe(1);
  });

  test("double tap zooms in and out without toggling the buttons", async ({ page }) => {
    const lightbox = await openFirstPhoto(page);
    await page.touchscreen.tap(195, 422);
    await page.touchscreen.tap(195, 422);
    await expect(lightbox).toHaveAttribute("zoomed", "");
    expect(await zoomScale(page)).toBeCloseTo(2.5);
    await page.waitForTimeout(500);
    await expect(lightbox).not.toHaveAttribute("controls-hidden", "");

    await page.touchscreen.tap(195, 422);
    await page.touchscreen.tap(195, 422);
    await expect(lightbox).not.toHaveAttribute("zoomed", "");
  });

  test("a swipe while zoomed moves the photo instead of changing it", async ({ page }) => {
    const lightbox = await openFirstPhoto(page);
    const counter = page.locator("photo-lightbox .counter");
    const before = await counter.textContent();
    await page.touchscreen.tap(195, 422);
    await page.touchscreen.tap(195, 422);
    await expect(lightbox).toHaveAttribute("zoomed", "");
    const cdp = await page.context().newCDPSession(page);
    await touchMove(cdp, [{ x: 300, y: 422 }], [{ x: 100, y: 422 }]);
    await page.waitForTimeout(500);
    await expect(counter).toHaveText(before!);
    await expect(lightbox).toHaveAttribute("zoomed", "");
    await expect(lightbox).toHaveAttribute("open", "");
  });
});
