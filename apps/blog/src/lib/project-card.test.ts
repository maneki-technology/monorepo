import { describe, expect, it } from "vitest";
import { PROJECT_CARD_SIZES, projectCardMedia, projectInitials } from "./project-card";

describe("projectInitials", () => {
  it("takes the first letter of each capitalised word", () => {
    expect(projectInitials("Transaction Monitoring System")).toBe("TMS");
    expect(projectInitials("Auth Platform")).toBe("AP");
  });

  it("drops a possessive 's", () => {
    expect(projectInitials("Xendit's Regional Dashboard")).toBe("XRD");
    expect(projectInitials("Xendit’s Merchant Dashboard")).toBe("XMD");
  });

  it("skips lowercase filler words", () => {
    expect(projectInitials("Tools for Photographers")).toBe("TP");
  });

  it("stops at three letters", () => {
    expect(projectInitials("One Two Three Four")).toBe("OTT");
  });

  it("falls back to any word when none is capitalised", () => {
    expect(projectInitials("dct bot")).toBe("DB");
  });
});

describe("projectCardMedia", () => {
  it("renders the cover image when there is one", () => {
    const html = projectCardMedia({ title: "Auth Platform", image: "https://img.example/a.webp" });
    expect(html).toContain('<ui-image src="https://img.example/a.webp"');
    expect(html).not.toContain("is-empty");
  });

  it("renders a decorative placeholder with initials when there is no cover", () => {
    const html = projectCardMedia({ title: "Auth Platform", image: null });
    expect(html).toContain('class="project-card-media is-empty"');
    expect(html).toContain('aria-hidden="true"');
    expect(html).toContain(">AP</span>");
  });

  it("uses the resized cover with srcset when the build made one", () => {
    const html = projectCardMedia({
      title: "Auth Platform",
      image: "https://img.example/a.png",
      cover: {
        src: "/assets/projects/abc-w960.webp",
        srcset: "/assets/projects/abc-w480.webp 480w, /assets/projects/abc-w960.webp 960w",
      },
    });
    expect(html).toContain('src="/assets/projects/abc-w960.webp"');
    expect(html).toContain('srcset="/assets/projects/abc-w480.webp 480w, /assets/projects/abc-w960.webp 960w"');
    expect(html).toContain(`sizes="${PROJECT_CARD_SIZES}"`);
    expect(html).not.toContain("img.example");
  });

  it("adds the featured size class on the home page", () => {
    expect(projectCardMedia({ title: "Auth Platform", image: null }, true)).toContain("project-card-media--featured");
  });
});
