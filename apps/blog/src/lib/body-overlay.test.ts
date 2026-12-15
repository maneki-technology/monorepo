// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from "vitest";
import { moveOverlayToBody } from "./body-overlay";

function setup(): { content: HTMLElement; overlay: HTMLElement } {
  document.body.innerHTML = `<main id="content"><p>page</p><div id="overlay"></div></main>`;
  return {
    content: document.getElementById("content")!,
    overlay: document.getElementById("overlay")!,
  };
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

afterEach(() => {
  document.body.innerHTML = "";
});

describe("moveOverlayToBody", () => {
  it("moves the overlay out of the content to the end of body", () => {
    const { content, overlay } = setup();
    moveOverlayToBody(overlay, content);
    expect(overlay.parentElement).toBe(document.body);
    expect(content.contains(overlay)).toBe(false);
  });

  it("keeps the overlay while the page stays", async () => {
    const { content, overlay } = setup();
    moveOverlayToBody(overlay, content);
    content.appendChild(document.createElement("span"));
    await flush();
    expect(overlay.isConnected).toBe(true);
  });

  it("removes the overlay when the content is replaced", async () => {
    const { content, overlay } = setup();
    moveOverlayToBody(overlay, content);
    content.innerHTML = "<p>next page</p>";
    await flush();
    expect(overlay.isConnected).toBe(false);
  });

  it("removes only the overlay of the page that was replaced", async () => {
    const { content, overlay } = setup();
    moveOverlayToBody(overlay, content);
    content.innerHTML = `<div id="next"></div>`;
    const next = document.getElementById("next")!;
    moveOverlayToBody(next, content);
    await flush();
    expect(overlay.isConnected).toBe(false);
    expect(next.parentElement).toBe(document.body);
  });
});
