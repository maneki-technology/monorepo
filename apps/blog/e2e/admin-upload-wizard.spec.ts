import { expect, test, type Page, type Route } from "@playwright/test";

// 16x16 terracotta PNG.
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAIAAACQkWg2AAAACXBIWXMAAAPoAAAD6AG1e1JrAAAAGUlEQVQokWM4VBFDEmIY1VAxGkqHhmvSAAA9gpYQ7K1YzAAAAABJRU5ErkJggg==",
  "base64",
);

type SaveReply = { status: number; body: unknown };

async function mockAdminApi(page: Page, saveReply: SaveReply) {
  const saved: unknown[] = [];
  const deleted: string[] = [];
  await page.route("**/api/**", (route: Route) => {
    const req = route.request();
    const url = new URL(req.url());
    const json = (body: unknown, status = 200) =>
      route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
    if (url.pathname === "/api/images" && req.method() === "POST") {
      const key = `${url.searchParams.get("prefix")}/e2e.webp`;
      return json({ ok: true, name: key, url: `/api/images/${key}`, r2_key: key }, 201);
    }
    if (url.pathname.startsWith("/api/images/") && req.method() === "DELETE") {
      deleted.push(url.pathname);
      return json({ ok: true });
    }
    if (url.pathname === "/api/photos" && req.method() === "POST") {
      saved.push(req.postDataJSON());
      return json(saveReply.body, saveReply.status);
    }
    if (url.pathname === "/api/ui-state/admin") return json({ state: { galleryTab: "photos" } });
    if (url.pathname === "/api/photos") return json({ photos: [] });
    if (url.pathname === "/api/albums") return json({ albums: [] });
    if (url.pathname === "/api/tags") return json({ tags: [] });
    return json({});
  });
  return { saved, deleted };
}

async function uploadThroughWizard(page: Page, files: Array<{ name: string; mimeType: string; buffer: Buffer }>) {
  await page.goto("/admin/gallery.html");
  await page.locator(".toolbar ui-button", { hasText: "Upload" }).click();
  const wizard = page.locator("gallery-upload-wizard");
  await wizard.locator("ui-dropzone input[type=file]").setInputFiles(files);
  const footer = wizard.locator('[slot="footer-end"]');
  for (let i = 0; i < 3; i++) await footer.locator("ui-button", { hasText: "Next" }).click();
  await footer.locator("ui-button", { hasText: "Upload" }).click();
  return wizard;
}

test("shows the server's reason when saving the photo fails", async ({ page }) => {
  const { saved, deleted } = await mockAdminApi(page, { status: 500, body: { error: "database is locked" } });
  const wizard = await uploadThroughWizard(page, [{ name: "sunset.png", mimeType: "image/png", buffer: PNG }]);

  await expect(wizard.locator("ui-alert[status=error]")).toContainText("0/1 uploaded. 1 failed.");
  await expect(wizard.locator(".summary-file-error")).toHaveText("Saving the photo failed: database is locked");
  await expect(wizard.locator(".summary-file ui-icon")).toHaveAttribute("name", "error");
  expect(saved).toHaveLength(1);
  // The mock stores everything as e2e.webp; a lone thumbnail has no siblings.
  expect(deleted.sort()).toEqual(["/api/images/photos/e2e.webp", "/api/images/thumb/e2e.webp"]);
});

test("marks a non-image file as skipped, not uploaded", async ({ page }) => {
  await mockAdminApi(page, { status: 201, body: { ok: true } });
  const wizard = await uploadThroughWizard(page, [
    { name: "sunset.png", mimeType: "image/png", buffer: PNG },
    { name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("hello") },
  ]);

  await expect(wizard.locator("ui-alert[status=warning]")).toContainText("1/2 uploaded. 1 skipped (not an image).");
  const icons = wizard.locator(".summary-file ui-icon");
  await expect(icons.nth(0)).toHaveAttribute("name", "check_circle");
  await expect(icons.nth(1)).toHaveAttribute("name", "remove");
});
