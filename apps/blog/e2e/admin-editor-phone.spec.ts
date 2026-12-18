import { expect, test, type Page } from "@playwright/test";

const BODY = "# Hello\n\nSome **markdown** that is long enough to wrap on a phone screen.\n\n".repeat(30);

const post = {
  slug: "2026-12-01-hello",
  title: "Hello world",
  created_at: "2026-12-01T00:00:00Z",
  tags: ["dev"],
  excerpt: "",
  body_md: BODY,
  status: "draft",
  updated_at: "2026-12-01T00:00:00Z",
  published_at: null,
  published_snapshot: null,
  deployed_at: null,
  preview_token: null,
};

async function mockEditorApi(page: Page) {
  await page.route("**/api/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    const json = (body: unknown) => route.fulfill({ contentType: "application/json", body: JSON.stringify(body) });
    if (path === "/api/ui-state/admin")
      return json({
        state: { openTabs: [post.slug], openProjectTabs: [], activeTab: post.slug, activeTabType: "post" },
      });
    if (path === "/api/posts") return json({ posts: [post] });
    if (path === "/api/projects") return json({ projects: [] });
    return json({});
  });
}

async function openEditor(page: Page) {
  await mockEditorApi(page);
  await page.goto("/admin/editor.html");
  await expect(page.locator("editor-page #admin-editor-main")).toBeVisible();
}

for (const viewport of [
  { width: 375, height: 667 },
  { width: 390, height: 844 },
  { width: 430, height: 932 },
]) {
  test.describe(`editor on a ${viewport.width}px phone`, () => {
    test.use({ viewport, hasTouch: true, isMobile: true });

    test("closed side panels stay off screen and the editor fills the width", async ({ page }) => {
      await openEditor(page);

      const offScreen = await page.evaluate(() => {
        const root = document.querySelector("editor-page")!.shadowRoot!;
        const panels = [
          root.querySelector("editor-brainstorm-panel")!.shadowRoot!.querySelector(".panel-host")!,
          root.querySelector("editor-review-panel")!.shadowRoot!.querySelector(".panel-host")!,
          root.querySelector("editor-gallery")!.shadowRoot!.querySelector("#admin-gallery")!,
        ];
        return panels.map((p) => {
          const r = p.shadowRoot!.querySelector(".container")!.getBoundingClientRect();
          return r.right <= 0 || r.left >= window.innerWidth;
        });
      });
      expect(offScreen).toEqual([true, true, true]);

      const textarea = await page.locator("editor-page #admin-content").boundingBox();
      expect(textarea!.width).toBeGreaterThanOrEqual(viewport.width - 1);
      await expect(page.locator("editor-page #admin-preview")).toBeHidden();
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(viewport.width);
    });

    test("toolbar wraps so Save and Publish are on screen", async ({ page }) => {
      await openEditor(page);
      for (const id of ["#admin-save-btn", "#admin-publish-btn", "#admin-preview-btn"]) {
        const box = await page.locator(`editor-page ${id}`).boundingBox();
        expect(box, id).not.toBeNull();
        expect(box!.x + box!.width, id).toBeLessThanOrEqual(viewport.width);
      }
    });

    test("menu button opens the post list and picking a post closes it", async ({ page }) => {
      await openEditor(page);
      const sidebar = page.locator("editor-page #admin-sidebar");
      await page.getByRole("button", { name: "Open navigation" }).tap();
      await expect(sidebar).toHaveAttribute("state", "expanded");
      await page.locator("editor-page editor-sidebar").getByText("Hello world").tap();
      await expect(sidebar).toHaveAttribute("state", "collapsed");
    });

    test("brainstorm panel opens full width and its close button is reachable", async ({ page }) => {
      await openEditor(page);
      await page.locator("editor-page #admin-brainstorm-btn").tap();
      const host = page.locator("editor-page editor-brainstorm-panel .panel-host");
      await expect(host).toHaveAttribute("open", "");
      const box = await host.boundingBox();
      expect(box!.x).toBeGreaterThanOrEqual(0);
      expect(box!.x + box!.width).toBeLessThanOrEqual(viewport.width + 0.5);
      await expect(page.locator("theme-toggle[fab]")).toBeHidden();
    });
  });
}
