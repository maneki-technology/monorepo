/**
 * A PR's own copy of the blog database (Turso branching), so its preview can migrate freely.
 *
 *   tsx scripts/preview-db.ts ensure <pr>  creates blog-pr-<pr> from production if missing,
 *                                          mints a 2-week token and writes url/token to $GITHUB_OUTPUT
 *   tsx scripts/preview-db.ts delete <pr>  deletes blog-pr-<pr> (no-op if gone)
 *   tsx scripts/preview-db.ts sweep [open-pr...]  deletes every blog-pr-<n> whose PR is not listed as open
 *
 * Env: TURSO_API_TOKEN (Platform API), TURSO_URL (production), TURSO_ORG (only if the token sees several orgs).
 */

import { appendFileSync } from "node:fs";
import { createClient } from "@libsql/client";

interface Database {
  Name: string;
  Hostname: string;
  group?: string;
}

const API = "https://api.turso.tech/v1";
const [command, ...prs] = process.argv.slice(2);
const pr = prs[0];
const usage = command === "sweep" ? prs.every((n) => /^\d+$/.test(n)) : prs.length === 1 && /^\d+$/.test(pr);
if (!["ensure", "delete", "sweep"].includes(command) || !usage) {
  throw new Error("usage: preview-db.ts ensure|delete <pr-number> | sweep [open-pr-number...]");
}
const apiToken = process.env.TURSO_API_TOKEN;
if (!apiToken) throw new Error("TURSO_API_TOKEN must be set");
const name = `blog-pr-${pr}`;

async function api<T>(path: string, method = "GET", body?: unknown, allow: number[] = []): Promise<T | null> {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: { Authorization: `Bearer ${apiToken}`, "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (allow.includes(res.status)) return null;
  if (!res.ok) throw new Error(`Turso API ${method} ${path}: ${res.status} ${await res.text()}`);
  return (await res.json()) as T;
}

async function orgSlug(): Promise<string> {
  if (process.env.TURSO_ORG) return process.env.TURSO_ORG;
  const orgs = (await api<{ slug: string }[]>("/organizations"))!;
  if (orgs.length !== 1) throw new Error(`Token sees ${orgs.length} organizations; set TURSO_ORG`);
  return orgs[0].slug;
}

async function waitUntilReachable(url: string, authToken: string): Promise<void> {
  const db = createClient({ url, authToken });
  for (let attempt = 1; ; attempt++) {
    try {
      await db.execute("SELECT 1");
      return;
    } catch (err) {
      if (attempt === 30) throw err;
      await new Promise((r) => setTimeout(r, 2000));
    }
  }
}

const org = await orgSlug();

if (command === "sweep") {
  const open = new Set(prs);
  const { databases } = (await api<{ databases: Database[] }>(`/organizations/${org}/databases`))!;
  const stale = databases.map((d) => /^blog-pr-(\d+)$/.exec(d.Name)).filter((m) => m && !open.has(m[1]));
  for (const m of stale) {
    await api(`/organizations/${org}/databases/${m![0]}`, "DELETE", undefined, [404]);
    console.log(`Deleted ${m![0]}.`);
  }
  console.log(`Swept ${stale.length} copies of closed PRs; ${open.size} PRs open.`);
  process.exit(0);
}

if (command === "delete") {
  const gone = await api(`/organizations/${org}/databases/${name}`, "DELETE", undefined, [404]);
  console.log(gone === null ? `${name} already gone.` : `Deleted ${name}.`);
  process.exit(0);
}

const prodUrl = process.env.TURSO_URL;
if (!prodUrl) throw new Error("TURSO_URL must be set");
const prodHost = new URL(prodUrl).hostname;
const { databases } = (await api<{ databases: Database[] }>(`/organizations/${org}/databases`))!;
const prod = databases.find((d) => d.Hostname === prodHost);
if (!prod) throw new Error(`No database in ${org} has hostname ${prodHost}`);
if (prod.Name === name) throw new Error(`Production database is named ${name}; refusing to use it as a copy`);

let copy = databases.find((d) => d.Name === name);
if (!copy) {
  const created = await api<{ database: Database }>(`/organizations/${org}/databases`, "POST", {
    name,
    group: prod.group,
    seed: { type: "database", name: prod.Name },
  });
  copy = created!.database;
  console.log(`Created ${name} from ${prod.Name}.`);
} else {
  console.log(`Reusing ${name}.`);
}

const { jwt } = (await api<{ jwt: string }>(
  `/organizations/${org}/databases/${name}/auth/tokens?expiration=2w&authorization=full-access`,
  "POST",
))!;
console.log(`::add-mask::${jwt}`);

const url = `libsql://${copy.Hostname}`;
await waitUntilReachable(url, jwt);

const output = process.env.GITHUB_OUTPUT;
if (output) appendFileSync(output, `url=${url}\ntoken=${jwt}\n`);
console.log(`${name} ready at ${url}.`);
