import { expect, test } from "@playwright/test";

type Sample = { headerHeight: number; nameSize: number; linkSize: number; columns: number };

test("opening photography on a wide screen animates the header without jumps", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/blog");
  await page.waitForLoadState("networkidle");
  const mainBefore = await page.locator("main").boundingBox();

  // Sample the header and the photo grid on every frame through the navigation.
  await page.evaluate(() => {
    const samples: Sample[] = [];
    (window as unknown as { __samples: Sample[] }).__samples = samples;
    const tick = () => {
      const grid = document.querySelector("photo-grid");
      samples.push({
        headerHeight: document.querySelector("header")!.getBoundingClientRect().height,
        nameSize: parseFloat(getComputedStyle(document.querySelector(".site-name")!).fontSize),
        linkSize: parseFloat(getComputedStyle(document.querySelector("nav a")!).fontSize),
        columns: grid?.shadowRoot?.querySelectorAll(".grid-column").length ?? 0,
      });
      if (samples.length < 120) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });

  await page.locator('nav a[data-route="photography"]').click();
  await expect(page.locator("body")).toHaveClass(/wide-layout/);
  await page.waitForFunction(() => (window as unknown as { __samples: Sample[] }).__samples.length >= 120);
  const samples = await page.evaluate(() => (window as unknown as { __samples: Sample[] }).__samples);

  // The wide header and the larger signature are kept.
  const last = samples[samples.length - 1];
  expect(last.nameSize).toBe(50);
  expect(last.linkSize).toBe(16);
  const header = await page.locator("header").boundingBox();
  expect(header!.width).toBeGreaterThan(mainBefore!.width + 400);

  // The signature and the menu links grow gradually instead of snapping to their new size.
  expect(samples.some((s) => s.nameSize > 32 && s.nameSize < 50)).toBe(true);
  expect(samples.some((s) => s.linkSize > 14 && s.linkSize < 16)).toBe(true);

  // The content below the header does not move up or down.
  const heights = samples.map((s) => s.headerHeight);
  expect(Math.max(...heights) - Math.min(...heights), `header heights ${[...new Set(heights)]}`).toBeLessThanOrEqual(1);

  // The photo grid is laid out once, at its final width.
  const columnCounts = new Set(samples.map((s) => s.columns).filter((c) => c > 0));
  expect(columnCounts.size, `column counts ${[...columnCounts]}`).toBe(1);
});

test("the menu slides to the wide layout when coming from the home page", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  const start = await page.locator("nav").evaluate((el) => el.getBoundingClientRect().right);

  await page.evaluate(() => {
    const rights: number[] = [];
    (window as unknown as { __rights: number[] }).__rights = rights;
    const tick = () => {
      rights.push(document.querySelector("nav")!.getBoundingClientRect().right);
      if (rights.length < 90) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  await page.locator('nav a[data-route="photography"]').click();
  await page.waitForFunction(() => (window as unknown as { __rights: number[] }).__rights.length >= 90);
  const rights = await page.evaluate(() => (window as unknown as { __rights: number[] }).__rights);
  const end = rights[rights.length - 1];

  expect(end - start).toBeGreaterThan(200);
  // Several frames show the menu partway, so it slides rather than jumps.
  const partway = rights.filter((r) => r > start + 20 && r < end - 20);
  expect(partway.length, `menu right edges ${[...new Set(rights.map(Math.round))]}`).toBeGreaterThanOrEqual(5);
});
