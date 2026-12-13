import { describe, expect, it } from "vitest";
import { analyticsSnippet } from "./analytics";

interface FakeScript {
  async: boolean;
  src: string;
  attrs: Record<string, string>;
  setAttribute(name: string, value: string): void;
}

function run(hostname: string, webdriver = false) {
  const appended: FakeScript[] = [];
  const win: { dataLayer?: unknown[]; gtag?: (...args: unknown[]) => void } = {};
  const doc = {
    createElement: (): FakeScript => ({
      async: false,
      src: "",
      attrs: {},
      setAttribute(name, value) {
        this.attrs[name] = value;
      },
    }),
    head: { appendChild: (s: FakeScript) => appended.push(s) },
  };
  const body = analyticsSnippet()
    .replace(/^<script>/, "")
    .replace(/<\/script>$/, "");
  new Function("window", "location", "navigator", "document", body)(win, { hostname }, { webdriver }, doc);
  return { win, appended };
}

describe("analyticsSnippet", () => {
  it("loads GA and Ahrefs on the production host", () => {
    const { win, appended } = run("kien.maneki.tech");
    expect(appended.map((s) => s.src)).toEqual([
      "https://www.googletagmanager.com/gtag/js?id=G-TFK84DSH0B",
      "https://analytics.ahrefs.com/analytics.js",
    ]);
    expect(appended.every((s) => s.async)).toBe(true);
    expect(appended[1].attrs["data-key"]).toBe("rIT8Ie5siYYFl5VWI52zlw");
    expect(win.dataLayer).toHaveLength(2);
    // gtag.js only accepts Arguments objects, not arrays.
    expect(Object.prototype.toString.call(win.dataLayer?.[1])).toBe("[object Arguments]");
    expect(Array.from(win.dataLayer?.[1] as ArrayLike<unknown>)).toEqual(["config", "G-TFK84DSH0B"]);
  });

  it.each(["fix-x.maneki-blog.pages.dev", "maneki-blog.pages.dev", "localhost", "127.0.0.1"])(
    "loads nothing on %s",
    (host) => {
      const { win, appended } = run(host);
      expect(appended).toEqual([]);
      expect(win.gtag).toBeUndefined();
    },
  );

  it("loads nothing in automated browsers", () => {
    const { win, appended } = run("kien.maneki.tech", true);
    expect(appended).toEqual([]);
    expect(win.gtag).toBeUndefined();
  });
});
