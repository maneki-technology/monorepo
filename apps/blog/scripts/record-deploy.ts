/**
 * Record a finished blog deploy. Runs in CI after the Cloudflare Pages deploy —
 * the only step that writes to Turso, so the build itself stays read-only.
 *
 * Sets the deployment's final status, and the status of deploys still waiting that
 * this build covers (src/api/deployments.ts). On success it also stamps deployed_at
 * on every post/project page and draft preview in dist/, and releases the R2 files
 * re-uploads replaced before this build started (src/api/r2-trash.ts).
 *
 * Run: DEPLOY_ID=gh-xxx BUILD_STARTED_AT="2026-01-01 00:00:00" tsx scripts/record-deploy.ts success|failure
 * DEPLOY_ID comes from the admin dispatch; pushes to main fall back to the run id.
 * BUILD_STARTED_AT is UTC; without it nothing is released and no other deploy changes.
 */

import { existsSync, readdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { getDb } from "../plugins/db.js";
import { finishDeployStatements } from "../src/api/deployments.js";

const status = process.argv[2];
if (status !== "success" && status !== "failure") throw new Error("usage: record-deploy.ts success|failure");

const runId = process.env.GITHUB_RUN_ID;
const deployId = process.env.DEPLOY_ID || (runId && `gh-run-${runId}`);
if (!deployId) throw new Error("DEPLOY_ID or GITHUB_RUN_ID must be set");

const dist = resolve(dirname(fileURLToPath(import.meta.url)), "../dist");
const slugsIn = (dir: string): string[] =>
  existsSync(resolve(dist, dir))
    ? readdirSync(resolve(dist, dir))
        .filter((f) => f.endsWith(".html"))
        .map((f) => f.slice(0, -5))
    : [];
const stamp = (table: string, slugs: string[], column = "slug") => ({
  sql: `UPDATE ${table} SET deployed_at = datetime('now') WHERE ${column} IN (${slugs.map(() => "?").join(",")})`,
  args: slugs,
});

const buildStartedAt = process.env.BUILD_STARTED_AT || "";
// The minute covers clock drift between the runner and the database.
const releaseTrash = {
  sql: "UPDATE r2_trash SET released_at = datetime('now') WHERE released_at IS NULL AND queued_at < datetime(?, '-1 minute')",
  args: [buildStartedAt],
};

const postSlugs = slugsIn("post");
const previewTokens = slugsIn("preview");
const projectSlugs = slugsIn("project");

await getDb().batch(
  [
    ...finishDeployStatements(deployId, status, buildStartedAt),
    ...(status === "success" && postSlugs.length ? [stamp("posts", postSlugs)] : []),
    ...(status === "success" && previewTokens.length ? [stamp("posts", previewTokens, "preview_token")] : []),
    ...(status === "success" && projectSlugs.length ? [stamp("projects", projectSlugs)] : []),
    ...(status === "success" && buildStartedAt ? [releaseTrash] : []),
  ],
  "write",
);

console.log(
  `Deployment ${deployId}: ${status}, stamped ${postSlugs.length} posts + ${previewTokens.length} drafts + ${projectSlugs.length} projects.`,
);
