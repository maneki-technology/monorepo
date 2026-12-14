import { expect, test, type Locator, type Page } from "@playwright/test";

const photo = (id: number, title: string, width: number, height: number) => ({
  id,
  r2_key: `photo-${id}.svg`,
  url: `/e2e-photos/${width}x${height}.svg`,
  title,
  caption: "A caption",
  album_id: null,
  category: "street",
  width,
  height,
  thumbhash: "",
  thumbnail_url: "",
  exif_json: JSON.stringify({
    Make: "RICOH IMAGING COMPANY, LTD.",
    Model: "RICOH GR IV",
    FocalLength: "18.3 mm",
    FNumber: 2.8,
    ExposureTime: "1/250",
    ISO: 200,
    DateTimeOriginal: "2026:12:10 16:41:30",
  }),
  location: "",
  latitude: null,
  longitude: null,
  sort_order: id,
  featured: 0,
  status: "published",
  created_at: "2026-12-01T00:00:00Z",
});

const PHOTOS = [photo(1, "Tall photo", 2400, 3600), photo(2, "Wide photo", 3600, 2400)];

async function mockAdminApi(page: Page) {
  await page.route("**/e2e-photos/*.svg", (route) => {
    const [w, h] = new URL(route.request().url()).pathname.match(/(\d+)x(\d+)/)!.slice(1);
    return route.fulfill({
      contentType: "image/svg+xml",
      body: `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="100%" height="100%" fill="#c2785c"/></svg>`,
    });
  });
  await page.route("**/api/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    const json = (body: unknown) => route.fulfill({ contentType: "application/json", body: JSON.stringify(body) });
    if (path === "/api/ui-state/admin") return json({ state: { galleryTab: "photos" } });
    if (path === "/api/photos") return json({ photos: PHOTOS });
    if (path === "/api/albums") return json({ albums: [] });
    if (path === "/api/tags") return json({ tags: [{ id: 1, name: "street", slug: "street" }] });
    return json({});
  });
}

async function openFromCard(page: Page, title: string, action: "Preview" | "Edit") {
  const card = page.locator("ui-card", { has: page.locator(`ui-image[alt="${title}"]`) });
  await card.locator(".photo-card-img").hover();
  await card
    .locator(".photo-card-overlay ui-button")
    .nth(action === "Preview" ? 0 : 1)
    .click();
}

function openModal(page: Page): Locator {
  return page.locator("gallery-photo-modal ui-modal[open]");
}

// The edit form nests map-picker's own ui-modal, so read the outer dialog directly.
function dialogBox(modal: Locator) {
  return modal.evaluate((el) => {
    const r = el.shadowRoot!.querySelector(".dialog")!.getBoundingClientRect();
    return { x: r.x, y: r.y, width: r.width, height: r.height };
  });
}

async function expectInsideViewport(page: Page, box: { x: number; y: number; width: number; height: number } | null) {
  const vp = page.viewportSize()!;
  expect(box).not.toBeNull();
  expect(box!.x).toBeGreaterThanOrEqual(0);
  expect(box!.y).toBeGreaterThanOrEqual(0);
  expect(box!.x + box!.width).toBeLessThanOrEqual(vp.width + 0.5);
  expect(box!.y + box!.height).toBeLessThanOrEqual(vp.height + 0.5);
}

async function photoBox(modal: Locator) {
  const img = modal.locator(".photo-detail-preview ui-image img");
  await expect(img).toBeVisible();
  await expect.poll(() => img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0)).toBe(true);
  return img.boundingBox();
}

for (const viewport of [
  { name: "phone portrait", width: 390, height: 844 },
  { name: "phone landscape", width: 844, height: 390 },
]) {
  test.describe(`admin photo modal on a ${viewport.name}`, () => {
    test.use({ viewport: { width: viewport.width, height: viewport.height } });

    test.beforeEach(async ({ page }) => {
      await mockAdminApi(page);
      await page.goto("/admin/gallery.html");
    });

    for (const title of ["Tall photo", "Wide photo"]) {
      test(`preview shows the whole ${title.toLowerCase()} inside the screen`, async ({ page }) => {
        await openFromCard(page, title, "Preview");
        const modal = openModal(page);
        await expectInsideViewport(page, await dialogBox(modal));
        const box = await photoBox(modal);
        await expectInsideViewport(page, box);
        expect(box!.height).toBeLessThanOrEqual(viewport.height / 2 + 1);
        expect(box!.height).toBeGreaterThanOrEqual(100);
        const camera = modal.getByText("Camera Info");
        await camera.scrollIntoViewIfNeeded();
        await expect(camera).toBeInViewport();
      });

      test(`edit shows the ${title.toLowerCase()} and keeps Save on screen`, async ({ page }) => {
        await openFromCard(page, title, "Edit");
        const modal = openModal(page);
        await expectInsideViewport(page, await dialogBox(modal));
        await expectInsideViewport(page, await photoBox(modal));
        const save = modal.locator('ui-button[action="primary"]', { hasText: "Save" });
        await expectInsideViewport(page, await save.boundingBox());

        const tags = modal.locator(".tag-section");
        await tags.scrollIntoViewIfNeeded();
        await expect(tags).toBeInViewport();
        await expectInsideViewport(page, await save.boundingBox());
      });
    }
  });
}

for (const viewport of [
  { name: "tablet landscape", width: 1194, height: 711 },
  { name: "short laptop", width: 1280, height: 720 },
]) {
  test.describe(`admin photo modal on a ${viewport.name}`, () => {
    test.use({ viewport: { width: viewport.width, height: viewport.height } });

    test.beforeEach(async ({ page }) => {
      await mockAdminApi(page);
      await page.goto("/admin/gallery.html");
    });

    test("preview of a tall photo fits the screen", async ({ page }) => {
      await openFromCard(page, "Tall photo", "Preview");
      const modal = openModal(page);
      await expectInsideViewport(page, await dialogBox(modal));
      await expectInsideViewport(page, await photoBox(modal));

      const exif = modal.locator(".detail-exif");
      await exif.scrollIntoViewIfNeeded();
      await expect(exif).toBeInViewport();
      await expect(exif.locator(".exif-row", { hasText: "Camera" }).locator(".exif-val")).toHaveText("Ricoh GR IV");
      await expect(exif.locator(".exif-row", { hasText: "Focal Length" }).locator(".exif-val")).toHaveText("18.3 mm");
      await expect(exif.locator(".exif-row", { hasText: "Date Taken" }).locator(".exif-val")).toHaveText(
        "10 Dec 2026, 16:41",
      );
    });

    test("edit of a tall photo keeps the photo and Save on screen", async ({ page }) => {
      await openFromCard(page, "Tall photo", "Edit");
      const modal = openModal(page);
      await expectInsideViewport(page, await dialogBox(modal));
      await expectInsideViewport(page, await photoBox(modal));
      const save = modal.locator('ui-button[action="primary"]', { hasText: "Save" });
      await expectInsideViewport(page, await save.boundingBox());

      const tags = modal.locator(".tag-section");
      await tags.scrollIntoViewIfNeeded();
      await expect(tags).toBeInViewport();
      await expectInsideViewport(page, await save.boundingBox());
    });
  });
}

test.describe("admin photo modal on desktop", () => {
  test.beforeEach(async ({ page }) => {
    await mockAdminApi(page);
    await page.goto("/admin/gallery.html");
  });

  test("keeps the 900px dialog with the photo beside the details", async ({ page }) => {
    await openFromCard(page, "Wide photo", "Edit");
    const modal = openModal(page);
    const dialog = await dialogBox(modal);
    expect(Math.round(dialog!.width)).toBe(900);
    const photo = await photoBox(modal);
    const fields = await modal.locator(".photo-detail-info").boundingBox();
    expect(Math.round(fields!.width)).toBe(340);
    expect(fields!.x).toBeGreaterThan(photo!.x + photo!.width);
  });
});
