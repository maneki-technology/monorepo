// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from "vitest";
import { fitTextareaToContent } from "./textarea-fit";

function makeTextarea(contentHeight: () => number): HTMLTextAreaElement {
  const ta = document.createElement("textarea");
  Object.defineProperty(ta, "clientWidth", { configurable: true, get: () => 300 });
  Object.defineProperty(ta, "clientHeight", { configurable: true, get: () => 100 });
  Object.defineProperty(ta, "offsetHeight", { configurable: true, get: () => 102 });
  Object.defineProperty(ta, "scrollHeight", { configurable: true, get: contentHeight });
  return ta;
}

afterEach(() => {
  document.body.innerHTML = "";
});

describe("fitTextareaToContent", () => {
  it("does nothing when field-sizing is supported", () => {
    const ta = makeTextarea(() => 500);
    document.body.appendChild(ta);
    fitTextareaToContent(ta, true);
    expect(ta.style.height).toBe("");
  });

  it("sets the height to the content height plus borders", () => {
    const ta = makeTextarea(() => 500);
    document.body.appendChild(ta);
    fitTextareaToContent(ta, false);
    expect(ta.style.height).toBe("502px");
  });

  it("refits on input and on a value set from code", () => {
    let content = 400;
    const ta = makeTextarea(() => content);
    document.body.appendChild(ta);
    fitTextareaToContent(ta, false);

    content = 800;
    ta.dispatchEvent(new Event("input"));
    expect(ta.style.height).toBe("802px");

    content = 1200;
    ta.value = "new text";
    expect(ta.value).toBe("new text");
    expect(ta.style.height).toBe("1202px");
  });

  it("puts back the scroll of a scrolled ancestor that the collapse clamped", () => {
    const wrap = document.createElement("div");
    let top = 250;
    Object.defineProperty(wrap, "scrollTop", {
      configurable: true,
      get: () => top,
      set: (v: number) => {
        top = v;
      },
    });
    const ta = makeTextarea(() => {
      top = 0; // reading the height after "auto" clamps the scroller
      return 900;
    });
    wrap.appendChild(ta);
    document.body.appendChild(wrap);
    fitTextareaToContent(ta, false);
    expect(top).toBe(250);
    expect(ta.style.height).toBe("902px");
  });

  it("skips a hidden textarea", () => {
    const ta = makeTextarea(() => 500);
    Object.defineProperty(ta, "clientWidth", { configurable: true, get: () => 0 });
    document.body.appendChild(ta);
    fitTextareaToContent(ta, false);
    expect(ta.style.height).toBe("");
  });
});
