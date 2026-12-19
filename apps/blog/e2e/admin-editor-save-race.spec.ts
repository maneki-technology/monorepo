import { expect, test, type Page, type Route } from "@playwright/test";

function project(slug: string, title: string, sortOrder: number) {
  return {
    slug,
    title,
    description: "",
    body_md: `# ${title}\n`,
    tech: [],
    url: null,
    repo: null,
    image: null,
    pinned: 0,
    sort_order: sortOrder,
    status: "published",
    updated_at: "2026-12-01T00:00:00Z",
    published_at: "2026-12-01T00:00:00Z",
    published_snapshot: null,
    deployed_at: null,
  };
}

const projects = [project("alpha", "Alpha", 0), project("beta", "Beta", 1), project("gamma", "Gamma", 2)];

/** Mocks the editor API and holds the first project save until `release()` is called. */
async function mockEditorApi(page: Page) {
  let release: () => void = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  let saveStarted: () => void = () => {};
  const started = new Promise<void>((resolve) => (saveStarted = resolve));

  await page.route("**/api/**", async (route: Route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    const json = (body: unknown) => route.fulfill({ contentType: "application/json", body: JSON.stringify(body) });
    if (path === "/api/ui-state/admin" && req.method() === "GET")
      return json({
        state: {
          openTabs: [],
          openProjectTabs: projects.map((p) => p.slug),
          activeTab: "alpha",
          activeTabType: "project",
        },
      });
    if (path === "/api/posts") return json({ posts: [] });
    if (path === "/api/projects") return json({ projects });
    if (path.startsWith("/api/projects/") && req.method() === "PUT") {
      const slug = path.split("/").pop()!;
      const body = req.postDataJSON() as Record<string, unknown>;
      saveStarted();
      await held;
      const base = projects.find((p) => p.slug === slug)!;
      return json({ ok: true, slug, project: { ...base, ...body, slug } });
    }
    return json({});
  });
  return { release, started };
}

async function slugsIn(page: Page, selector: string): Promise<string[]> {
  return page.evaluate((sel) => {
    const found: string[] = [];
    const walk = (root: Document | ShadowRoot) => {
      root.querySelectorAll(sel).forEach((el) => found.push(el.getAttribute("value") ?? ""));
      root.querySelectorAll("*").forEach((el) => el.shadowRoot && walk(el.shadowRoot));
    };
    walk(document);
    return found;
  }, selector);
}

test("switching projects while a save is in flight keeps each project once", async ({ page }) => {
  const { release, started } = await mockEditorApi(page);
  await page.goto("/admin/editor.html");
  const textarea = page.locator("editor-page #admin-content");
  await expect(textarea).toHaveValue("# Alpha\n");

  // Edit Alpha and wait for its auto-save to reach the (held) API
  await textarea.fill("# Alpha\n\nedited");
  await started;

  // Move to Gamma before the save answers
  await page.locator('editor-sidebar ui-side-panel-menu-item[value="project:gamma"]').click();
  await expect(textarea).toHaveValue("# Gamma\n");
  release();

  // The editor stays on Gamma, and every project is listed once
  await expect
    .poll(() => slugsIn(page, 'ui-side-panel-menu-item[value^="project:"]'))
    .toEqual(["project:alpha", "project:beta", "project:gamma"]);
  expect(await slugsIn(page, 'ui-tab-item[value^="project:"]')).toEqual([
    "project:alpha",
    "project:beta",
    "project:gamma",
  ]);
  await expect(textarea).toHaveValue("# Gamma\n");
});
