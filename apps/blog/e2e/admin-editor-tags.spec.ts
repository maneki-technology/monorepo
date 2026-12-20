import { expect, test, type Page } from "@playwright/test";

const tech = ["React.js", "javascript", "node.js", "webpack", "micro-frontend", "module federation", "TypeScript"];

const project = {
  slug: "dashboard",
  title: "Merchant Dashboard",
  description: "",
  body_md: "# Dashboard\n",
  tech,
  url: null,
  repo: null,
  image: null,
  pinned: 1,
  sort_order: 0,
  status: "published",
  updated_at: "2026-12-01T00:00:00Z",
  published_at: "2026-12-01T00:00:00Z",
  published_snapshot: null,
  deployed_at: null,
};

async function openProject(page: Page) {
  await page.route("**/api/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    const json = (body: unknown) => route.fulfill({ contentType: "application/json", body: JSON.stringify(body) });
    if (path === "/api/ui-state/admin") return json({ state: { activeTab: project.slug, activeTabType: "project" } });
    if (path === "/api/posts") return json({ posts: [] });
    if (path === "/api/projects") return json({ projects: [project] });
    return json({});
  });
  await page.goto("/admin/editor.html");
  await expect(page.locator("#admin-project-tech-input ui-tag")).toHaveCount(tech.length);
}

for (const viewport of [
  { width: 375, height: 667 },
  { width: 1280, height: 900 },
]) {
  test(`tech tags stay inside the field at ${viewport.width}px`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await openProject(page);

    const field = (await page.locator("#admin-project-tech-input .input-container").boundingBox())!;
    const inside = (box: { x: number; y: number; width: number; height: number }) =>
      box.x >= field.x - 0.5 &&
      box.x + box.width <= field.x + field.width + 0.5 &&
      box.y >= field.y - 0.5 &&
      box.y + box.height <= field.y + field.height + 0.5;

    for (const tag of await page.locator("#admin-project-tech-input ui-tag").all()) {
      expect(inside((await tag.boundingBox())!), await tag.textContent()).toBe(true);
    }
    const textBox = (await page.locator("#admin-project-tech-input .native-input").boundingBox())!;
    expect(inside(textBox)).toBe(true);
    // Room left to type, even when the tags take whole lines
    expect(textBox.width).toBeGreaterThan(80);
  });
}
