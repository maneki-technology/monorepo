import { test, expect, type Page } from "@playwright/test";

/**
 * The lightbox shows the 1600px display file where it is enough, and loads the
 * original only when the photo is zoomed. Photos and files here are made up in the
 * page, so the test doesn't depend on what the gallery holds.
 */

const HOST = "https://img.test";
const MARK = { x: 0.37, y: 0.61 };

type Fixture = { path: string; type: string; base64: string };

/**
 * Draws a light photo with one dark dot at MARK, then makes the files the upload
 * pipeline would: the original, and 1600px and 800px versions resized from it the way
 * lib/image-encode.ts does (draw the decoded image, EXIF rotation applied, onto a
 * smaller canvas). With `rotated`, the original is a JPEG whose pixels are stored
 * sideways and an EXIF Orientation tag of 6 turns it upright, like a phone portrait.
 */
async function makeFixtures(page: Page, stem: string, rotated: boolean): Promise<Fixture[]> {
  return page.evaluate(
    async ({ stem, rotated, mark }) => {
      const toBase64 = async (blob: Blob) => {
        const bytes = new Uint8Array(await blob.arrayBuffer());
        let s = "";
        for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
        return btoa(s);
      };
      // Upright size of the photo: 3600x2400 landscape, or 2400x3600 portrait.
      const [w, h] = rotated ? [2400, 3600] : [3600, 2400];
      const canvas = document.createElement("canvas");
      canvas.width = rotated ? h : w;
      canvas.height = rotated ? w : h;
      const ctx = canvas.getContext("2d")!;
      if (rotated) {
        // Orientation 6 shows the stored pixels turned 90° clockwise, so store them turned back.
        ctx.translate(0, canvas.height);
        ctx.rotate(-Math.PI / 2);
      }
      ctx.fillStyle = "#ddd";
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = "#000";
      ctx.beginPath();
      ctx.arc(mark.x * w, mark.y * h, w * 0.01, 0, Math.PI * 2);
      ctx.fill();

      let original: Blob;
      if (rotated) {
        const jpeg = new Uint8Array(
          await (await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.9)))!.arrayBuffer(),
        );
        // APP1 Exif segment, big-endian TIFF, one IFD entry: Orientation (0x0112) = 6.
        const app1 = [
          0xff, 0xe1, 0x00, 0x22, 0x45, 0x78, 0x69, 0x66, 0x00, 0x00, 0x4d, 0x4d, 0x00, 0x2a, 0x00, 0x00, 0x00, 0x08,
          0x00, 0x01, 0x01, 0x12, 0x00, 0x03, 0x00, 0x00, 0x00, 0x01, 0x00, 0x06, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
        ];
        original = new Blob([jpeg.subarray(0, 2), new Uint8Array(app1), jpeg.subarray(2)], { type: "image/jpeg" });
      } else {
        original = (await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/png")))!;
      }

      const img = new Image();
      img.src = URL.createObjectURL(original);
      await img.decode();
      const resized = async (maxWidth: number) => {
        const scale = maxWidth / img.naturalWidth;
        const c = document.createElement("canvas");
        c.width = maxWidth;
        c.height = Math.round(img.naturalHeight * scale);
        const cx = c.getContext("2d")!;
        cx.imageSmoothingQuality = "high";
        cx.drawImage(img, 0, 0, c.width, c.height);
        return (await new Promise<Blob | null>((r) => c.toBlob(r, "image/webp", 0.85)))!;
      };
      const ext = rotated ? "jpg" : "png";
      return [
        { path: `/photos/${stem}.${ext}`, type: original.type, base64: await toBase64(original) },
        { path: `/thumb/${stem}-t4-w1600.webp`, type: "image/webp", base64: await toBase64(await resized(1600)) },
        { path: `/thumb/${stem}-t4-w800.webp`, type: "image/webp", base64: await toBase64(await resized(800)) },
        { path: `/thumb/${stem}-t3-w800.webp`, type: "image/webp", base64: await toBase64(await resized(800)) },
      ];
    },
    { stem, rotated, mark: MARK },
  );
}

function photo(id: number, stem: string, { rotated = false, display = true } = {}) {
  const [width, height] = rotated ? [2400, 3600] : [3600, 2400];
  return {
    id,
    url: `${HOST}/photos/${stem}.${rotated ? "jpg" : "png"}`,
    thumbnailUrl: `${HOST}/thumb/${stem}-${display ? "t4" : "t3"}-w800.webp`,
    title: stem,
    caption: "",
    albumId: null,
    category: "",
    tags: [],
    location: "",
    latitude: null,
    longitude: null,
    width,
    height,
    thumbhash: "",
    exif: {},
    sortOrder: id,
    featured: false,
  };
}

/** Serves the made-up files and records which ones the page asked for. */
async function serve(page: Page, fixtures: Fixture[]): Promise<string[]> {
  const requested: string[] = [];
  const files = new Map(fixtures.map((f) => [`${HOST}${f.path}`, f]));
  await page.route(`${HOST}/**`, (route) => {
    const url = route.request().url();
    requested.push(url);
    const file = files.get(url);
    if (!file) return route.fulfill({ status: 404 });
    return route.fulfill({ status: 200, contentType: file.type, body: Buffer.from(file.base64, "base64") });
  });
  return requested;
}

async function openLightbox(page: Page, photos: ReturnType<typeof photo>[]) {
  await page.locator("photo-lightbox").evaluate((el, list) => {
    (el as HTMLElement & { open(i: number, p: unknown[], o?: { instant?: boolean }): void }).open(0, list, {
      instant: true,
    });
  }, photos);
  const lightbox = page.locator("photo-lightbox");
  await expect(lightbox).toHaveAttribute("open", "");
  await expect(page.locator("photo-lightbox img.full")).toHaveClass(/loaded/);
  return lightbox;
}

const currentSrc = (page: Page, layer: string) =>
  page.locator(`photo-lightbox img.${layer}`).evaluate((el) => (el as HTMLImageElement).currentSrc);

/** Centre of the dark dot on screen, in CSS px, with only `layer` of the photo visible. */
async function dotCentre(page: Page, layer: "full" | "zoom") {
  const box = await page.locator("photo-lightbox").evaluate((el, layer) => {
    const root = el.shadowRoot!;
    root.querySelector<HTMLElement>("img.preview")!.style.visibility = "hidden";
    root.querySelector<HTMLElement>("img.full")!.style.visibility = layer === "full" ? "visible" : "hidden";
    root.querySelector<HTMLElement>("img.zoom")!.style.visibility = layer === "zoom" ? "visible" : "hidden";
    const r = root.querySelector("img.full")!.getBoundingClientRect();
    return { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
  }, layer);
  const shot = (await page.screenshot({ scale: "css" })).toString("base64");
  return page.evaluate(
    async ({ b64, box }) => {
      const bytes = Uint8Array.from(atob(b64), (ch) => ch.charCodeAt(0));
      const bitmap = await createImageBitmap(new Blob([bytes], { type: "image/png" }));
      const c = new OffscreenCanvas(bitmap.width, bitmap.height);
      const cx = c.getContext("2d")!;
      cx.drawImage(bitmap, 0, 0);
      const { data, width, height } = cx.getImageData(0, 0, c.width, c.height);
      // Only the photo's own area: the lightbox's backdrop and buttons are dark too.
      const [x0, x1] = [Math.max(Math.ceil(box.left) + 2, 0), Math.min(Math.floor(box.right) - 2, width)];
      const [y0, y1] = [Math.max(Math.ceil(box.top) + 2, 0), Math.min(Math.floor(box.bottom) - 2, height)];
      let sx = 0;
      let sy = 0;
      let sw = 0;
      for (let y = y0; y < y1; y++) {
        for (let x = x0; x < x1; x++) {
          // Weight by darkness against the #ddd background, so edge pixels count partly.
          const w = Math.max(0, 221 - data[(y * width + x) * 4]);
          sx += x * w;
          sy += y * w;
          sw += w;
        }
      }
      return sw ? { x: sx / sw, y: sy / sw } : null;
    },
    { b64: shot, box },
  );
}

async function doubleTapZoom(page: Page) {
  const box = (await page.locator("photo-lightbox img.full").boundingBox())!;
  // Zoom in on the dot, so it stays on screen at 2.5x.
  const x = box.x + box.width * MARK.x;
  const y = box.y + box.height * MARK.y;
  await page.touchscreen.tap(x, y);
  await page.touchscreen.tap(x, y);
  await expect(page.locator("photo-lightbox")).toHaveAttribute("zoomed", "");
}

test.describe("lightbox display size on a phone", () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 }, deviceScaleFactor: 3 });

  test.beforeEach(({ browserName }) => {
    test.skip(browserName !== "chromium", "phone emulation and touch run in Chromium");
  });

  test("shows the 1600px file, preloads neighbours at that size, and never an original", async ({ page }) => {
    await page.goto("/photography");
    const fixtures = [
      ...(await makeFixtures(page, "a", false)),
      ...(await makeFixtures(page, "b", false)),
      ...(await makeFixtures(page, "c", false)),
    ];
    const requested = await serve(page, fixtures);
    await openLightbox(page, [photo(9001, "a"), photo(9002, "b"), photo(9003, "c")]);

    expect(await currentSrc(page, "full")).toBe(`${HOST}/thumb/a-t4-w1600.webp`);
    await expect
      .poll(() => requested.filter((u) => u.endsWith("-w1600.webp")).sort())
      .toEqual([`${HOST}/thumb/a-t4-w1600.webp`, `${HOST}/thumb/b-t4-w1600.webp`, `${HOST}/thumb/c-t4-w1600.webp`]);
    await page.waitForTimeout(300);
    expect(requested.filter((u) => u.includes("/photos/"))).toEqual([]);
  });

  test("touching a grid tile warms the 1600px file, not the original", async ({ page }) => {
    await page.goto("/photography");
    const requested = await serve(page, await makeFixtures(page, "g", false));
    await page.evaluate(
      (list) => {
        const grid = document.createElement("photo-grid") as HTMLElement & { setPhotos(p: unknown[]): void };
        grid.id = "warm-test";
        document.body.append(grid);
        grid.setPhotos(list);
      },
      [photo(9001, "g")],
    );
    await page.locator("#warm-test .grid-item").first().dispatchEvent("pointerdown");
    await expect.poll(() => requested).toContain(`${HOST}/thumb/g-t4-w1600.webp`);
    await page.waitForTimeout(300);
    expect(requested.filter((u) => u.includes("/photos/"))).toEqual([]);
  });

  test("loads the original on zoom, and it lines up with the 1600px file", async ({ page }) => {
    await page.goto("/photography");
    const requested = await serve(page, await makeFixtures(page, "a", false));
    await openLightbox(page, [photo(9001, "a")]);
    expect(requested).not.toContain(`${HOST}/photos/a.png`);

    await doubleTapZoom(page);
    await expect(page.locator("photo-lightbox img.zoom")).toHaveClass(/loaded/);
    expect(requested).toContain(`${HOST}/photos/a.png`);
    // Let the zoom animation finish before comparing the layers.
    await page.waitForTimeout(400);

    const display = await dotCentre(page, "full");
    const original = await dotCentre(page, "zoom");
    expect(display).not.toBeNull();
    expect(original).not.toBeNull();
    expect(Math.abs(display!.x - original!.x)).toBeLessThan(0.5);
    expect(Math.abs(display!.y - original!.y)).toBeLessThan(0.5);
  });

  test("an EXIF-rotated portrait lines up when the original replaces the 1600px file", async ({ page }) => {
    await page.goto("/photography");
    await serve(page, await makeFixtures(page, "p", true));
    await openLightbox(page, [photo(9001, "p", { rotated: true })]);
    expect(await currentSrc(page, "full")).toBe(`${HOST}/thumb/p-t4-w1600.webp`);

    await doubleTapZoom(page);
    await expect(page.locator("photo-lightbox img.zoom")).toHaveClass(/loaded/);
    await page.waitForTimeout(400);
    const sizes = await page.locator("photo-lightbox img.zoom").evaluate((el) => {
      const img = el as HTMLImageElement;
      return [img.naturalWidth, img.naturalHeight];
    });
    expect(sizes).toEqual([2400, 3600]);

    const display = await dotCentre(page, "full");
    const original = await dotCentre(page, "zoom");
    expect(display).not.toBeNull();
    expect(original).not.toBeNull();
    expect(Math.abs(display!.x - original!.x)).toBeLessThan(0.5);
    expect(Math.abs(display!.y - original!.y)).toBeLessThan(0.5);
  });

  test("a photo without a 1600px file still shows its original", async ({ page }) => {
    await page.goto("/photography");
    const requested = await serve(page, await makeFixtures(page, "o", false));
    await openLightbox(page, [photo(9001, "o", { display: false })]);
    expect(await currentSrc(page, "full")).toBe(`${HOST}/photos/o.png`);
    await doubleTapZoom(page);
    await page.waitForTimeout(300);
    expect(await page.locator("photo-lightbox img.zoom").getAttribute("src")).toBeNull();
    expect(requested.filter((u) => u.endsWith("-w1600.webp"))).toEqual([]);
  });
});

test.describe("lightbox display size on a large screen", () => {
  test.use({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });

  test("picks the original straight away", async ({ page }) => {
    await page.goto("/photography");
    const requested = await serve(page, await makeFixtures(page, "a", false));
    await openLightbox(page, [photo(9001, "a")]);
    expect(await currentSrc(page, "full")).toBe(`${HOST}/photos/a.png`);
    expect(requested).not.toContain(`${HOST}/thumb/a-t4-w1600.webp`);
  });
});
