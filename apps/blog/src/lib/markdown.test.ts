import { describe, expect, it } from "vitest";
import { createMarkdown, headingSlug } from "./markdown.js";

describe("headingSlug", () => {
  it("keeps the existing anchor format", () => {
    expect(headingSlug("Why Hono? (and not Express)")).toBe("why-hono-and-not-express");
    expect(headingSlug("  Done!  ")).toBe("done");
  });
});

describe("createMarkdown", () => {
  it("turns links and images into design-system components", () => {
    const html = createMarkdown().render("[site](https://example.com) [home](/) ![a cat](/cat.webp)");
    expect(html).toContain(
      '<ui-link href="https://example.com" external="" target="_blank" rel="noopener">site</ui-link>',
    );
    expect(html).toContain('<ui-link href="/">home</ui-link>');
    expect(html).toContain('<ui-image src="/cat.webp" alt="a cat"></ui-image>');
  });

  it("adds heading ids only when asked (posts and projects, not pages)", () => {
    expect(createMarkdown({ anchors: true }).render("## Getting started")).toBe(
      '<h2 id="getting-started" tabindex="-1">Getting started</h2>\n',
    );
    expect(createMarkdown().render("## Getting started")).toBe("<h2>Getting started</h2>\n");
  });
});
