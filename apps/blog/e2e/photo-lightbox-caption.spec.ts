import { test, expect, type Page } from "@playwright/test";

test.use({ hasTouch: true });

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

// iPad Safari's 100vh includes the space under its toolbars, so the visible lightbox is shorter than 100vh.
// Lifting the lightbox's bottom edge reproduces that in Chromium.
for (const viewport of [
  { width: 1180, height: 820 },
  { width: 820, height: 1180 },
]) {
  test(`title stays below the photo on a ${viewport.width}x${viewport.height} tablet`, async ({ page }) => {
    await page.setViewportSize(viewport);
    const lightbox = await openFirstPhoto(page);
    const hasCaption = await lightbox.evaluate((el) =>
      el.shadowRoot!.querySelector(".container")!.classList.contains("has-caption"),
    );
    test.skip(!hasCaption, "first photo has no title");

    await lightbox.evaluate((el) => (el.style.bottom = "80px"));
    const caption = page.locator("photo-lightbox .caption");
    // Both layers must follow the new size: the full photo and the preview under it.
    for (const layer of ["img.full", "img.preview"]) {
      const photo = page.locator(`photo-lightbox ${layer}`);
      await expect
        .poll(async () => {
          const p = (await photo.boundingBox())!;
          const c = (await caption.boundingBox())!;
          return p.y + p.height <= c.y;
        })
        .toBe(true);
    }
  });
}

// The photo fits between the top and the title band edge to edge in one direction, without cropping, centered.
for (const viewport of [
  { width: 390, height: 844 },
  { width: 1180, height: 820 },
  { width: 1440, height: 900 },
]) {
  test(`photo fits the ${viewport.width}x${viewport.height} screen without margins`, async ({ page }) => {
    await page.setViewportSize(viewport);
    const lightbox = await openFirstPhoto(page);
    const space = await lightbox.evaluate((el) => {
      const box = el.shadowRoot!.querySelector(".container")!;
      const style = getComputedStyle(box);
      return {
        width: box.clientWidth - parseFloat(style.paddingRight),
        height: box.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom),
        top: box.getBoundingClientRect().top + parseFloat(style.paddingTop),
      };
    });
    const photo = (await page.locator("photo-lightbox img.full").boundingBox())!;
    expect(photo.width).toBeLessThanOrEqual(space.width + 1);
    expect(photo.height).toBeLessThanOrEqual(space.height + 1);
    expect(Math.max(space.width - photo.width, space.height - photo.height)).toBeGreaterThan(0);
    expect(Math.min(space.width - photo.width, space.height - photo.height)).toBeLessThanOrEqual(1);
    // As much room above the photo as below it.
    const above = photo.y - space.top;
    const below = space.top + space.height - (photo.y + photo.height);
    expect(Math.abs(above - below)).toBeLessThanOrEqual(1);
  });
}

// Going to the next photo: the old title must not come back during the slide,
// and the new one must not show before the new photo does.
test("title changes once when going to the next photo", async ({ page }) => {
  await page.setViewportSize({ width: 1180, height: 820 });
  const lightbox = await openFirstPhoto(page);
  const frames = await lightbox.evaluate(async (el) => {
    const root = el.shadowRoot!;
    const caption = root.querySelector<HTMLElement>(".caption")!;
    const wrapper = root.querySelector<HTMLElement>(".image-wrapper")!;
    const before = caption.textContent;
    const log: { text: string | null; shown: boolean; photo: boolean }[] = [];
    root.querySelector<HTMLElement>(".nav-next")!.click();
    const start = performance.now();
    await new Promise<void>((done) => {
      const sample = () => {
        log.push({
          text: caption.textContent,
          shown: Number(getComputedStyle(caption).opacity) > 0,
          photo: wrapper.style.visibility !== "hidden",
        });
        if (performance.now() - start < 1200) requestAnimationFrame(sample);
        else done();
      };
      requestAnimationFrame(sample);
    });
    return { before, log };
  });
  const after = frames.log.at(-1)!.text;
  test.skip(!frames.before || !after || frames.before === after, "the two photos share a title");

  expect(frames.log.filter((f) => f.shown && f.text === frames.before)).toEqual([]);
  expect(frames.log.filter((f) => f.shown && !f.photo)).toEqual([]);
  expect(frames.log.at(-1)!.shown).toBe(true);
});

// When the photo is as tall as it can be, the space above it matches the gap between it and the title.
for (const viewport of [
  { width: 1180, height: 820 },
  { width: 1440, height: 900 },
]) {
  test(`space above the photo matches the title gap on ${viewport.width}x${viewport.height}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await openFirstPhoto(page);
    const caption = page.locator("photo-lightbox .caption");
    test.skip(!(await caption.isVisible()), "first photo has no title");

    const photo = (await page.locator("photo-lightbox img.full").boundingBox())!;
    const title = (await caption.boundingBox())!;
    test.skip(photo.width >= viewport.width - 1, "photo is limited by width, not height");
    expect(Math.abs(photo.y - (title.y - (photo.y + photo.height)))).toBeLessThanOrEqual(1);
  });
}

// Opening the info panel moves the photo aside; the title must move with it, not jump ahead.
test("title moves with the photo when the info panel opens", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const lightbox = await openFirstPhoto(page);
  const caption = page.locator("photo-lightbox .caption");
  test.skip(!(await caption.isVisible()), "first photo has no title");

  const frames = await lightbox.evaluate(async (el) => {
    const root = el.shadowRoot!;
    const photo = root.querySelector<HTMLElement>("img.full")!;
    const title = root.querySelector<HTMLElement>(".caption")!;
    const centre = (r: DOMRect) => (r.left + r.right) / 2;
    const log: { photo: number; title: number }[] = [];
    root.querySelector<HTMLElement>(".info-btn")!.click();
    const start = performance.now();
    await new Promise<void>((done) => {
      const sample = () => {
        log.push({ photo: centre(photo.getBoundingClientRect()), title: centre(title.getBoundingClientRect()) });
        if (performance.now() - start < 500) requestAnimationFrame(sample);
        else done();
      };
      requestAnimationFrame(sample);
    });
    return log;
  });

  // The photo really moved, and the title stayed under it on every frame.
  expect(frames[0].photo - frames.at(-1)!.photo).toBeGreaterThan(100);
  expect(frames.filter((f) => Math.abs(f.photo - f.title) > 2)).toEqual([]);
});
