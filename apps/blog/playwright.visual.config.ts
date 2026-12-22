import { defineConfig } from "@playwright/test";

/**
 * Screenshot tests only (e2e/visual.spec.ts). Run on the seeded fixture database in
 * the same Playwright image as the baselines; see the blog-visual job in blog-test.yml.
 */
export default defineConfig({
  testDir: "./e2e",
  testMatch: "visual.spec.ts",
  outputDir: "./e2e/test-results",
  snapshotDir: "./e2e/snapshots",
  snapshotPathTemplate: "{snapshotDir}/{testFilePath}/{testName}/{arg}-{projectName}{ext}",
  timeout: 30_000,
  retries: 0,
  expect: {
    toHaveScreenshot: { maxDiffPixelRatio: 0.01 },
  },
  use: {
    baseURL: "http://localhost:5175",
    headless: true,
  },
  projects: [
    { name: "desktop", use: { browserName: "chromium", viewport: { width: 1280, height: 900 } } },
    {
      name: "mobile",
      use: { browserName: "chromium", viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
    },
  ],
  webServer: {
    command: "npx vite preview --port 5175",
    port: 5175,
    reuseExistingServer: true,
    timeout: 30_000,
  },
});
