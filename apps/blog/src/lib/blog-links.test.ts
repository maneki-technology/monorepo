import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { withoutBlogLinks } from "./blog-links";

const shell = readFileSync(resolve(__dirname, "../../index.html"), "utf-8");

describe("withoutBlogLinks", () => {
  it("finds every link in the real shell", () => {
    expect(shell).toContain('data-route="blog"');
    expect(shell.match(/href="\/feed\.xml"/g)).toHaveLength(2);
  });

  it("removes the Blog nav link and both RSS links", () => {
    const out = withoutBlogLinks(shell);
    expect(out).not.toContain('data-route="blog"');
    expect(out).not.toContain("/feed.xml");
  });

  it("keeps the other nav and footer links", () => {
    const out = withoutBlogLinks(shell);
    for (const route of ["portfolio", "resume", "about"]) {
      expect(out).toContain(`data-route="${route}"`);
    }
    expect(out).toContain("https://github.com/kiennt23");
    expect(out).toContain("https://linkedin.com/in/kiennt23");
  });

  it("does not leave blank lines behind", () => {
    const out = withoutBlogLinks(
      '<nav>\n  <a href="/blog" data-route="blog">Blog</a>\n  <a href="/about">About</a>\n</nav>',
    );
    expect(out).toBe('<nav>\n  <a href="/about">About</a>\n</nav>');
  });

  it("leaves a shell without these links unchanged", () => {
    const html = '<nav><a href="/about" data-route="about">About</a></nav>';
    expect(withoutBlogLinks(html)).toBe(html);
  });
});
