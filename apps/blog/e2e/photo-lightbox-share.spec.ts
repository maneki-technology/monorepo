import { test, expect, type Page } from "@playwright/test";

async function openFirstPhoto(page: Page) {
  await page.goto("/photography");
  await page.waitForLoadState("networkidle");
  await page.locator("photo-grid .grid-item").first().click();
  await expect(page.locator("photo-lightbox")).toHaveAttribute("open", "");
  await expect(page).toHaveURL(/\/photography\/\d+$/);
  return new URL(page.url()).pathname;
}

test.describe("share button in the lightbox", () => {
  test("on a desktop it copies the photo's own link", async ({ page, context, baseURL }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    const path = await openFirstPhoto(page);

    const share = page.locator("photo-lightbox .share-btn");
    await expect(share).toBeVisible();
    await share.click();
    await expect(page.locator("photo-lightbox .share-note")).toHaveText("Link copied");
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(`${baseURL}${path}`);
    await expect(page.locator("photo-lightbox .share-note")).toHaveText("", { timeout: 4000 });
  });

  test("on a touch screen it opens the share sheet with the title and link", async ({ page, baseURL }) => {
    await page.addInitScript(() => {
      const realMatchMedia = window.matchMedia.bind(window);
      window.matchMedia = (q: string) =>
        q === "(pointer: coarse)" ? ({ ...realMatchMedia(q), matches: true } as MediaQueryList) : realMatchMedia(q);
      Object.defineProperty(navigator, "share", {
        value: (data: ShareData) => {
          (window as unknown as { __shared: ShareData }).__shared = data;
          return Promise.resolve();
        },
      });
    });
    const path = await openFirstPhoto(page);
    const title = (await page.locator("photo-lightbox .caption").textContent())?.trim();

    await page.locator("photo-lightbox .share-btn").click();
    await expect
      .poll(() => page.evaluate(() => (window as unknown as { __shared?: ShareData }).__shared))
      .toEqual({ title: title || (await page.title()), url: `${baseURL}${path}` });
    await expect(page.locator("photo-lightbox .share-note")).toHaveText("");
  });

  test("cancelling the share sheet copies nothing and shows nothing", async ({ page }) => {
    await page.addInitScript(() => {
      const realMatchMedia = window.matchMedia.bind(window);
      window.matchMedia = (q: string) =>
        q === "(pointer: coarse)" ? ({ ...realMatchMedia(q), matches: true } as MediaQueryList) : realMatchMedia(q);
      Object.defineProperty(navigator, "share", {
        value: () => Promise.reject(new DOMException("Share canceled", "AbortError")),
      });
    });
    await openFirstPhoto(page);
    await page.locator("photo-lightbox .share-btn").click();
    await page.waitForTimeout(300);
    await expect(page.locator("photo-lightbox .share-note")).toHaveText("");
    await expect(page.locator("photo-lightbox")).toHaveAttribute("open", "");
  });

  test("sits left of the info button with the same gap as info to close", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await openFirstPhoto(page);
    const share = (await page.locator("photo-lightbox .share-btn").boundingBox())!;
    const info = (await page.locator("photo-lightbox .info-btn").boundingBox())!;
    const counter = (await page.locator("photo-lightbox .counter").boundingBox())!;
    const close = (await page.locator("photo-lightbox .close-btn").boundingBox())!;
    expect(share.x + share.width).toBeLessThan(info.x);
    expect(Math.abs(share.y - info.y)).toBeLessThan(1);
    expect(Math.abs(info.x - (share.x + share.width) - (close.x - (info.x + info.width)))).toBeLessThan(1);
    expect(counter.x + counter.width).toBeLessThan(share.x);
  });

  test("on the map it shares the gallery link of the photo", async ({ page, context, baseURL }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.goto("/map");
    await page.waitForLoadState("networkidle");
    await page.evaluate(() =>
      document
        .getElementById("photo-world-map")!
        .dispatchEvent(new CustomEvent("photo-select", { detail: { index: 0 } })),
    );
    await expect(page.locator("photo-lightbox")).toHaveAttribute("open", "");
    const share = page.locator("photo-lightbox .share-btn");
    await expect(share).toBeVisible();
    await share.click();
    await expect(page.locator("photo-lightbox .share-note")).toHaveText("Link copied");
    const copied = await page.evaluate(() => navigator.clipboard.readText());
    expect(copied).toMatch(new RegExp(`^${baseURL}/photography/\\d+$`));
    await expect(page).toHaveURL(/\/map\?photo=\d+$/);
  });
});
