import { describe, expect, it } from "vitest";
import { boolAttr, numAttr, tryParseJSON } from "./attributes.js";

describe("tryParseJSON", () => {
  it("parses valid JSON", () => {
    expect(tryParseJSON<number[]>("[1,2]")).toEqual([1, 2]);
  });
  it("returns null for missing or invalid values", () => {
    expect(tryParseJSON(null)).toBeNull();
    expect(tryParseJSON("")).toBeNull();
    expect(tryParseJSON("{oops")).toBeNull();
  });
});

describe("boolAttr", () => {
  const el = document.createElement("div");
  it("uses the fallback when the attribute is absent", () => {
    expect(boolAttr(el, "show-grid", true)).toBe(true);
    expect(boolAttr(el, "show-grid", false)).toBe(false);
  });
  it('is false only for "false"', () => {
    el.setAttribute("show-grid", "false");
    expect(boolAttr(el, "show-grid", true)).toBe(false);
    el.setAttribute("show-grid", "");
    expect(boolAttr(el, "show-grid", false)).toBe(true);
  });
});

describe("numAttr", () => {
  const el = document.createElement("div");
  it("returns undefined when absent or not a number", () => {
    expect(numAttr(el, "label-rotation")).toBeUndefined();
    el.setAttribute("label-rotation", "abc");
    expect(numAttr(el, "label-rotation")).toBeUndefined();
  });
  it("parses numbers", () => {
    el.setAttribute("label-rotation", "25");
    expect(numAttr(el, "label-rotation")).toBe(25);
  });
});
