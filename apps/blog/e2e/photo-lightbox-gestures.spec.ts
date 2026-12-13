import { test, expect, type Page } from "@playwright/test";

async function openFirstPhoto(page: Page) {
  await page.goto("/photography");
  await page.waitForLoadState("networkidle");
  const tiles = page.locator("photo-grid .grid-item");
  await expect(tiles.first()).toBeVisible();
  await tiles.first().click();
  const lightbox = page.locator("photo-lightbox");
  await expect(lightbox).toHaveAttribute("open", "");
  // Wait for the fade-in: while it starts, a click can still land on the grid behind.
  await expect.poll(() => lightbox.evaluate((el) => getComputedStyle(el).opacity)).toBe("1");
  return lightbox;
}

async function drag(page: Page, from: { x: number; y: number }, to: { x: number; y: number }) {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 8 });
  await page.mouse.up();
}

test.describe("photo lightbox gestures", () => {
  test("swiping left shows the next photo", async ({ page }) => {
    const lightbox = await openFirstPhoto(page);
    const counter = page.locator("photo-lightbox .counter");
    await expect(counter).toHaveText(/^1 \//);
    const total = Number((await counter.textContent())?.split("/")[1]);
    test.skip(!(total > 1), "needs at least two photos");

    const vp = page.viewportSize()!;
    const mid = { x: vp.width / 2, y: vp.height / 2 };
    await drag(page, mid, { x: mid.x - vp.width * 0.4, y: mid.y });
    await expect(counter).toHaveText(/^2 \//);
    await expect(lightbox).toHaveAttribute("open", "");
  });

  test("the next photo is already showing while dragging", async ({ page }) => {
    const lightbox = await openFirstPhoto(page);
    const vp = page.viewportSize()!;
    const mid = { x: vp.width / 2, y: vp.height / 2 };
    await page.mouse.move(mid.x, mid.y);
    await page.mouse.down();
    await page.mouse.move(mid.x - vp.width * 0.3, mid.y, { steps: 6 });
    await expect(page.locator("photo-lightbox .close-btn")).toHaveCSS("opacity", "0");
    const peek = await page.evaluate(() => {
      const img = document.querySelector("photo-lightbox")?.shadowRoot?.querySelector<HTMLImageElement>(".peek-next");
      if (!img || img.hidden) return null;
      const r = img.getBoundingClientRect();
      return { left: r.left, hasImage: Boolean(img.getAttribute("src") || img.style.backgroundImage) };
    });
    await page.mouse.up();
    await expect(lightbox).not.toHaveAttribute("dragging", "");
    test.skip(peek === null, "needs at least two photos");
    expect(peek!.hasImage).toBe(true);
    expect(peek!.left).toBeLessThan(vp.width);
  });

  test("arrow keys and buttons change photo", async ({ page }) => {
    await openFirstPhoto(page);
    const counter = page.locator("photo-lightbox .counter");
    const total = Number((await counter.textContent())?.split("/")[1]);
    test.skip(!(total > 2), "needs at least three photos");

    await page.keyboard.press("ArrowRight");
    await expect(counter).toHaveText(/^2 \//);
    // Wake the arrows, which fade out when the mouse rests.
    await page.mouse.move(5, 5);
    await page.locator("photo-lightbox .nav-next").click();
    await expect(counter).toHaveText(/^3 \//);
    await page.keyboard.press("ArrowLeft");
    await expect(counter).toHaveText(/^2 \//);
  });

  test("swiping down closes the lightbox", async ({ page }) => {
    const lightbox = await openFirstPhoto(page);
    const vp = page.viewportSize()!;
    const mid = { x: vp.width / 2, y: vp.height / 2 };
    await drag(page, mid, { x: mid.x, y: mid.y + 250 });
    await expect(lightbox).not.toHaveAttribute("open", "");
  });

  test("clicking either half of the photo goes back or forward, clicking outside closes", async ({ page }) => {
    const lightbox = await openFirstPhoto(page);
    const counter = page.locator("photo-lightbox .counter");
    const total = Number((await counter.textContent())?.split("/")[1]);
    test.skip(!(total > 1), "needs at least two photos");

    const box = (await page.locator("photo-lightbox .image-wrapper").boundingBox())!;
    await page.mouse.click(box.x + box.width * 0.75, box.y + box.height / 2);
    await expect(counter).toHaveText(/^2 \//);
    await page.mouse.click(box.x + box.width * 0.25, box.y + box.height / 2);
    await expect(counter).toHaveText(/^1 \//);
    await expect(lightbox).not.toHaveAttribute("controls-hidden", "");

    // Find a point on the black area beside the photo.
    const outside = await page.evaluate(() => {
      const img = document.querySelector("photo-lightbox")?.shadowRoot?.querySelector("img.full");
      const r = img!.getBoundingClientRect();
      if (r.left > 20) return { x: r.left / 2, y: window.innerHeight / 2 + 120 };
      return { x: window.innerWidth / 2, y: (r.bottom + window.innerHeight) / 2 };
    });
    await page.mouse.click(outside.x, outside.y);
    await expect(lightbox).not.toHaveAttribute("open", "");
  });

  test("the arrows fade out when the mouse rests and come back when it moves", async ({ page }) => {
    const lightbox = await openFirstPhoto(page);
    const next = page.locator("photo-lightbox .nav-next");
    await page.mouse.move(5, 5);
    await expect(next).toHaveCSS("opacity", "0.7");
    await expect(lightbox).toHaveAttribute("idle", "", { timeout: 4000 });
    await expect(next).toHaveCSS("opacity", "0");
    await page.mouse.move(20, 20);
    await expect(lightbox).not.toHaveAttribute("idle", "");
    await expect(next).toHaveCSS("opacity", "0.7");
  });

  test.describe("on a touch screen", () => {
    test.use({ hasTouch: true });

    test("tapping the photo hides and shows the buttons", async ({ page }) => {
      const lightbox = await openFirstPhoto(page);
      const vp = page.viewportSize()!;
      await page.touchscreen.tap(vp.width / 2, vp.height / 2);
      await expect(lightbox).toHaveAttribute("controls-hidden", "");
      await page.touchscreen.tap(vp.width / 2, vp.height / 2);
      await expect(lightbox).not.toHaveAttribute("controls-hidden", "");
    });
  });
});
