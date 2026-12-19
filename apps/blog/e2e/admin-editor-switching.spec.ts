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

// Alpha is published with a snapshot matching its content, so it starts "live" and an edit makes it "edited"
const alphaSnapshot = JSON.stringify({ title: "Alpha", body_md: "# Alpha\n", description: "", tech: "[]" });
const projects = [
  { ...project("alpha", "Alpha", 0), published_snapshot: alphaSnapshot },
  project("beta", "Beta", 1),
  project("gamma", "Gamma", 2),
];

/** Mocks the editor API. With `holdSaves`, project saves wait until `release()` is called. */
async function mockEditorApi(page: Page, { holdSaves = false } = {}) {
  let release: () => void = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  let saveStarted: () => void = () => {};
  const started = new Promise<void>((resolve) => (saveStarted = resolve));
  const saves: { slug: string; body: Record<string, unknown> }[] = [];

  await page.route("**/api/**", async (route: Route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    const json = (body: unknown) => route.fulfill({ contentType: "application/json", body: JSON.stringify(body) });
    if (path === "/api/ui-state/admin" && req.method() === "GET")
      return json({ state: { activeTab: "alpha", activeTabType: "project" } });
    if (path === "/api/posts") return json({ posts: [] });
    if (path === "/api/projects") return json({ projects });
    if (path.startsWith("/api/projects/") && req.method() === "PUT") {
      const slug = path.split("/").pop()!;
      const body = req.postDataJSON() as Record<string, unknown>;
      saves.push({ slug, body });
      saveStarted();
      if (holdSaves) await held;
      const base = projects.find((p) => p.slug === slug)!;
      return json({ ok: true, slug, project: { ...base, ...body, slug } });
    }
    return json({});
  });
  return { release, started, saves };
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

const sidebarItem = (page: Page, slug: string) =>
  page.locator(`editor-sidebar ui-side-panel-menu-item[value="project:${slug}"]`);

test("the editor has no tab bar", async ({ page }) => {
  await mockEditorApi(page);
  await page.goto("/admin/editor.html");
  await expect(page.locator("editor-page #admin-content")).toHaveValue("# Alpha\n");
  expect(await slugsIn(page, "ui-tab-item")).toEqual([]);
});

test("edits are saved before another project opens, and the status shows what is live", async ({ page }) => {
  const { saves } = await mockEditorApi(page);
  await page.goto("/admin/editor.html");
  const textarea = page.locator("editor-page #admin-content");
  await expect(textarea).toHaveValue("# Alpha\n");

  const alphaStatus = sidebarItem(page, "alpha").locator("ui-badge[data-status]");
  const saveNote = page.locator("editor-page .admin-save-note");
  await expect(alphaStatus).toHaveAttribute("data-status", "live");
  await expect(page.locator("editor-page #admin-publish-btn")).toHaveAttribute("aria-label", "Already live");

  await textarea.fill("# Alpha\n\nedited");
  await expect(saveNote).toHaveText("Unsaved");

  // Switch before the 2 s auto-save would run
  await sidebarItem(page, "beta").click();
  await expect(textarea).toHaveValue("# Beta\n");
  expect(saves).toHaveLength(1);
  expect(saves[0]).toMatchObject({ slug: "alpha", body: { body_md: "# Alpha\n\nedited" } });
  await expect(saveNote).toHaveCount(0);
  // Saved but not published again
  await expect(alphaStatus).toHaveAttribute("data-status", "edited");
  await expect(alphaStatus).toHaveText("Unpublished edits");
});

test("switching projects while a save is in flight keeps each project once", async ({ page }) => {
  const { release, started } = await mockEditorApi(page, { holdSaves: true });
  await page.goto("/admin/editor.html");
  const textarea = page.locator("editor-page #admin-content");
  await expect(textarea).toHaveValue("# Alpha\n");

  // Edit Alpha and wait for its auto-save to reach the (held) API
  await textarea.fill("# Alpha\n\nedited");
  await started;

  // Move to Gamma before the save answers
  await sidebarItem(page, "gamma").click();
  await expect(textarea).toHaveValue("# Gamma\n");
  release();

  // The editor stays on Gamma, and every project is listed once
  await expect
    .poll(() => slugsIn(page, 'ui-side-panel-menu-item[value^="project:"]'))
    .toEqual(["project:alpha", "project:beta", "project:gamma"]);
  await expect(textarea).toHaveValue("# Gamma\n");
});
