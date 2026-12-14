import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { applyPageMeta } from "./page-meta.js";

const shell = readFileSync(resolve(__dirname, "../../index.html"), "utf-8");
const content = (html: string, selector: string) => new RegExp(`${selector}\\s+content="([^"]*)"`).exec(html)?.[1];

describe("applyPageMeta", () => {
  const page = applyPageMeta(shell, {
    title: "Auth Platform — Kien Nguyen",
    url: "https://kien.maneki.tech/project/auth-platform",
    description: "Fine-grained authorization on OpenFGA.",
  });

  it("sets og:description even though the shell wraps that tag over several lines", () => {
    expect(content(page, 'property="og:description"')).toBe("Fine-grained authorization on OpenFGA.");
  });

  it("sets title, description, og:title, og:url and canonical", () => {
    expect(page).toContain("<title>Auth Platform — Kien Nguyen</title>");
    expect(content(page, 'name="description"')).toBe("Fine-grained authorization on OpenFGA.");
    expect(content(page, 'property="og:title"')).toBe("Auth Platform — Kien Nguyen");
    expect(content(page, 'property="og:url"')).toBe("https://kien.maneki.tech/project/auth-platform");
    expect(page).toContain('rel="canonical" href="https://kien.maneki.tech/project/auth-platform"');
  });

  it("escapes quotes and ampersands and keeps $ sequences literal", () => {
    const out = applyPageMeta(shell, { title: "Q&A", url: "https://x/", description: 'Ask "may X?" for $& $1' });
    expect(content(out, 'property="og:description"')).toBe("Ask &quot;may X?&quot; for $&amp; $1");
    expect(out).toContain("<title>Q&amp;A</title>");
  });

  it("leaves the default descriptions when the page has none", () => {
    const out = applyPageMeta(shell, { title: "T", url: "https://x/" });
    expect(content(out, 'property="og:description"')).toBe(content(shell, 'property="og:description"'));
  });

  it("drops og:url and canonical when the page has no address, and sets robots", () => {
    const out = applyPageMeta(shell, { title: "Page not found", robots: "noindex" });
    expect(out).not.toContain('property="og:url"');
    expect(out).not.toContain('rel="canonical"');
    expect(content(out, 'name="robots"')).toBe("noindex");
  });

  it("adds og:image tags and a large twitter card when the page has a picture", () => {
    const out = applyPageMeta(shell, {
      title: "Sunset",
      url: "https://x/photography/22",
      image: { url: "https://img.example/a.jpg?w=1&h=2", width: 2048, height: 1365, alt: 'Sunset "Da Lat"' },
    });
    expect(content(out, 'property="og:image"')).toBe("https://img.example/a.jpg?w=1&amp;h=2");
    expect(content(out, 'property="og:image:width"')).toBe("2048");
    expect(content(out, 'property="og:image:height"')).toBe("1365");
    expect(content(out, 'property="og:image:alt"')).toBe("Sunset &quot;Da Lat&quot;");
    expect(content(out, 'name="twitter:card"')).toBe("summary_large_image");
    // Early in <head>, before the inline styles, beside the other og: tags.
    expect(out.indexOf('property="og:image"')).toBeLessThan(out.indexOf("<style"));
  });

  it("keeps the small twitter card and no og:image when the page has no picture", () => {
    const out = applyPageMeta(shell, { title: "T", url: "https://x/" });
    expect(out).not.toContain('property="og:image"');
    expect(content(out, 'name="twitter:card"')).toBe("summary");
  });
});
