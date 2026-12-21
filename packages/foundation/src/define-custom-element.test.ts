import { describe, expect, it } from "vitest";
import { defineCustomElement } from "./define-custom-element.js";

describe("defineCustomElement", () => {
  it("registers a new tag", () => {
    class First extends HTMLElement {}
    defineCustomElement("test-define-first", First);
    expect(customElements.get("test-define-first")).toBe(First);
  });

  it("keeps the first class when the tag is defined again", () => {
    class Original extends HTMLElement {}
    class Duplicate extends HTMLElement {}
    defineCustomElement("test-define-twice", Original);
    expect(() => defineCustomElement("test-define-twice", Duplicate)).not.toThrow();
    expect(customElements.get("test-define-twice")).toBe(Original);
  });
});
