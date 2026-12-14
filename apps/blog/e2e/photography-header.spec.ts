import { expect, test } from "@playwright/test";

type Sample = { headerHeight: number; nameSize: number; linkSize: number; columns: number; sliding: number };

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
      const tiles = document.querySelector("photo-grid")?.shadowRoot;
      samples.push({
        columns: tiles?.querySelectorAll(".grid-column").length ?? 0,
        sliding: [...(tiles?.querySelectorAll(".grid-item") ?? [])].filter((t) => t.getAnimations().length > 0).length,
        headerHeight: document.querySelector("header")!.getBoundingClientRect().height,
        nameSize: parseFloat(getComputedStyle(document.querySelector(".site-name")!).fontSize),
        linkSize: parseFloat(getComputedStyle(document.querySelector("nav a")!).fontSize),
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

  // The grid is laid out once at its new width, and its tiles slide there from the narrow layout.
  const columnCounts = new Set(samples.map((s) => s.columns).filter((c) => c > 0));
  expect(columnCounts.size, `column counts ${[...columnCounts]}`).toBe(1);
  expect(Math.max(...samples.map((s) => s.sliding))).toBeGreaterThan(0);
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

for (const [from, to] of [
  ["blog", "photography"],
  ["photography", "portfolio"],
  ["home", "photography"],
  ["photography", "home"],
  ["home", "portfolio"],
  ["blog", "home"],
]) {
  test(`the menu stays at the same height from ${from} to ${to}`, async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(from === "home" ? "/" : `/${from}`);
    await page.waitForLoadState("networkidle");
    await page.evaluate(() => document.fonts.ready);

    await page.evaluate(() => {
      const rows: number[][] = [];
      (window as unknown as { __rows: number[][] }).__rows = rows;
      const centre = (el: Element | null) => {
        if (!el) return NaN;
        const r = el.getBoundingClientRect();
        return Math.round((r.top + r.height / 2) * 10) / 10;
      };
      const tick = () => {
        const clone = document.querySelector(".sig-clone");
        const name = document.querySelector<HTMLElement>(".site-name")!;
        const nameVisible = getComputedStyle(name).opacity !== "0" && name.style.visibility !== "hidden";
        rows.push([centre(document.querySelector("nav")), centre(clone ?? (nameVisible ? name : null))]);
        if (rows.length < 60) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
    await page.locator(to === "home" ? ".site-name" : `nav a[data-route="${to}"]`).click();
    await page.waitForFunction(() => (window as unknown as { __rows: number[][] }).__rows.length >= 60);
    const rows = await page.evaluate(() => (window as unknown as { __rows: number[][] }).__rows);

    const menu = rows.map((r) => r[0]);
    const signature = rows.map((r) => r[1]).filter((y) => !Number.isNaN(y));
    console.log(
      `${from} -> ${to}: menu centre ${[...new Set(menu)].join(", ")} | signature centre ${[...new Set(signature)].join(", ")}`,
    );
    expect(Math.max(...menu) - Math.min(...menu)).toBeLessThanOrEqual(1);
  });
}
