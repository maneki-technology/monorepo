// Builds a Markdown table from `lhci upload --target=filesystem` output.
// Usage: node lighthouse-summary.mjs <reports-dir> <base-url>
import { existsSync, readFileSync } from "node:fs";
import { basename, join } from "node:path";

const [reportsDir, baseUrl] = process.argv.slice(2);
const base = baseUrl.replace(/\/$/, "");
const presets = ["mobile", "desktop"];

const score = (value) => {
  if (value == null) return "–";
  const n = Math.round(value * 100);
  return `${n >= 90 ? "🟢" : n >= 50 ? "🟠" : "🔴"} ${n}`;
};
const seconds = (value) => (value == null ? "–" : `${(value / 1000).toFixed(1)} s`);
const millis = (value) => (value == null ? "–" : `${Math.round(value)} ms`);
const cls = (value) => (value == null ? "–" : value.toFixed(3));

const lines = [
  "### Lighthouse (PR preview)",
  "",
  `Preview: ${base} · median run of each page`,
  "",
  "| Page | Device | Perf | A11y | Best practices | SEO | LCP | CLS | TBT |",
  "| --- | --- | --- | --- | --- | --- | --- | --- | --- |",
];

for (const preset of presets) {
  const manifestPath = join(reportsDir, preset, "manifest.json");
  if (!existsSync(manifestPath)) {
    lines.push(`| – | ${preset} | no results | | | | | | |`);
    continue;
  }
  const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
  for (const entry of manifest.filter((e) => e.isRepresentativeRun)) {
    const lhr = JSON.parse(readFileSync(join(reportsDir, preset, basename(entry.jsonPath)), "utf8"));
    const audit = (id) => lhr.audits[id]?.numericValue;
    const category = (id) => lhr.categories[id]?.score;
    const page = entry.url.startsWith(base) ? entry.url.slice(base.length) || "/" : entry.url;
    lines.push(
      `| \`${page}\` | ${preset} | ${score(category("performance"))} | ${score(category("accessibility"))} | ${score(category("best-practices"))} | ${score(category("seo"))} | ${seconds(audit("largest-contentful-paint"))} | ${cls(audit("cumulative-layout-shift"))} | ${millis(audit("total-blocking-time"))} |`,
    );
  }
}

lines.push(
  "",
  "Preview runs on `*.pages.dev`, so scores can differ from kien.maneki.tech. Thresholds only warn; full HTML reports are in the run's `lighthouse-reports` artifact.",
);
console.log(lines.join("\n"));
