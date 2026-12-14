import { test, expect, type Page } from "@playwright/test";

const SITE_URL = "https://kien.maneki.tech";
const meta = (html: string, selector: string) => new RegExp(`${selector}\\s+content="([^"]*)"`).exec(html)?.[1];

/** Path of the first photo's own page, read from the address the lightbox sets. */
async function firstPhotoPath(page: Page): Promise<string> {
  await page.goto("/photography");
  await page.waitForLoadState("networkidle");
  await page.locator("photo-grid .grid-item").first().click();
  await expect(page.locator("photo-lightbox")).toHaveAttribute("open", "");
  await expect(page).toHaveURL(/\/photography\/\d+$/);
  return new URL(page.url()).pathname;
}

test.describe("a page for each photo", () => {
  test("the prerendered page carries the photo's own link preview", async ({ page, request }) => {
    const path = await firstPhotoPath(page);
    const title = (await page.locator("photo-lightbox .caption").textContent())?.trim() || "Photo";

    const html = await (await request.get(path)).text();
    expect(html).toContain(`<title>${title} — Kien Nguyen</title>`);
    expect(meta(html, 'property="og:title"')).toBe(`${title} — Kien Nguyen`);
    expect(meta(html, 'property="og:url"')).toBe(`${SITE_URL}${path}`);
    expect(html).toContain(`rel="canonical" href="${SITE_URL}${path}"`);
    expect(meta(html, 'property="og:image"')).toMatch(/^https:\/\//);
    expect(Number(meta(html, 'property="og:image:width"'))).toBeGreaterThan(0);
    expect(meta(html, 'name="twitter:card"')).toBe("summary_large_image");
    const description = meta(html, 'property="og:description"');
    expect(description).toBeTruthy();
    expect(description).not.toBe("Photos from travels and daily life.");
    expect(html).toContain('<body class="wide-layout"');
  });

  test("the gallery page itself keeps the plain preview", async ({ request }) => {
    const html = await (await request.get("/photography")).text();
    expect(html).not.toContain('property="og:image"');
    expect(meta(html, 'name="twitter:card"')).toBe("summary");
  });

  test("opening a photo's page shows it in the lightbox, and Back shows the gallery", async ({ page }) => {
    const path = await firstPhotoPath(page);
    const title = await page.title();

    await page.goto(path);
    await page.waitForLoadState("networkidle");
    const lightbox = page.locator("photo-lightbox");
    await expect(lightbox).toHaveAttribute("open", "");
    await expect(page).toHaveURL(new RegExp(`${path}$`));
    await expect(page).toHaveTitle(title);
    await expect(page.locator('nav a[data-route="photography"]')).toHaveClass(/active/);

    await page.goBack();
    await expect(lightbox).not.toHaveAttribute("open", "");
    await expect(page).toHaveURL(/\/photography$/);
    await expect(page).toHaveTitle("Photography — Kien Nguyen");
    await expect(page.locator("photo-grid .grid-item").first()).toBeVisible();
  });

  test("moving to the next photo changes the address and the tab title", async ({ page }) => {
    const path = await firstPhotoPath(page);
    await page.keyboard.press("ArrowRight");
    await expect(page).not.toHaveURL(new RegExp(`${path}$`));
    await expect(page).toHaveURL(/\/photography\/\d+$/);
    const caption = (await page.locator("photo-lightbox .caption").textContent())?.trim() || "Photo";
    await expect(page).toHaveTitle(`${caption} — Kien Nguyen`);
  });

  test("an older ?photo= link still opens the photo, at its new address", async ({ page }) => {
    const path = await firstPhotoPath(page);
    const id = path.split("/").pop();

    await page.goto(`/photography?photo=${id}`);
    await page.waitForLoadState("networkidle");
    await expect(page.locator("photo-lightbox")).toHaveAttribute("open", "");
    await expect(page).toHaveURL(new RegExp(`${path}$`));
  });

  test("a photo that doesn't exist shows the not-found page", async ({ page }) => {
    await page.goto("/photography/999999999");
    await expect(page.locator("main#content")).toContainText(/not found/i);
    await expect(page.locator("photo-lightbox")).toHaveCount(0);
  });
});
