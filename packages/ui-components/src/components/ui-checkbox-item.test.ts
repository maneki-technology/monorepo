import { describe, it, expect, beforeEach } from "vitest";
import "./ui-checkbox-item.js";

describe("ui-checkbox-item", () => {
  let el: HTMLElementTagNameMap["ui-checkbox-item"];

  beforeEach(() => {
    document.body.innerHTML = "";
    el = document.createElement("ui-checkbox-item");
    document.body.appendChild(el);
  });

  // ── Registration ─────────────────────────────────────────────────────────

  it("registers as a custom element", () => {
    expect(customElements.get("ui-checkbox-item")).toBeDefined();
  });

  // ── Default attributes ───────────────────────────────────────────────────

  it("defaults size to 'm'", () => {
    expect(el.size).toBe("m");
  });

  it("defaults labelPosition to 'none'", () => {
    expect(el.labelPosition).toBe("none");
  });

  it("defaults checked to false", () => {
    expect(el.checked).toBe(false);
  });

  it("defaults indeterminate to false", () => {
    expect(el.indeterminate).toBe(false);
  });

  it("defaults disabled to false", () => {
    expect(el.disabled).toBe(false);
  });

  it("defaults error to false", () => {
    expect(el.error).toBe(false);
  });

  // ── Size attribute ──────────────────────────────────────────────────────

  it("reflects size='s' to attribute", () => {
    el.size = "s";
    expect(el.getAttribute("size")).toBe("s");
  });

  it("reflects size='m' to attribute", () => {
    el.size = "m";
    expect(el.getAttribute("size")).toBe("m");
  });

  it("reflects size='l' to attribute", () => {
    el.size = "l";
    expect(el.getAttribute("size")).toBe("l");
  });

  // ── Label-position attribute ──────────────────────────────────────────────

  it("reflects labelPosition='none' to attribute", () => {
    el.labelPosition = "none";
    expect(el.getAttribute("label-position")).toBe("none");
  });

  it("reflects labelPosition='right' to attribute", () => {
    el.labelPosition = "right";
    expect(el.getAttribute("label-position")).toBe("right");
  });

  it("reflects labelPosition='left' to attribute", () => {
    el.labelPosition = "left";
    expect(el.getAttribute("label-position")).toBe("left");
  });

  // ── Boolean attributes ──────────────────────────────────────────────────

  it("sets checked attribute when property is true", () => {
    el.checked = true;
    expect(el.hasAttribute("checked")).toBe(true);
  });

  it("removes checked attribute when property is false", () => {
    el.checked = true;
    el.checked = false;
    expect(el.hasAttribute("checked")).toBe(false);
  });

  it("sets indeterminate attribute when property is true", () => {
    el.indeterminate = true;
    expect(el.hasAttribute("indeterminate")).toBe(true);
  });

  it("removes indeterminate attribute when property is false", () => {
    el.indeterminate = true;
    el.indeterminate = false;
    expect(el.hasAttribute("indeterminate")).toBe(false);
  });

  it("sets disabled attribute when property is true", () => {
    el.disabled = true;
    expect(el.hasAttribute("disabled")).toBe(true);
  });

  it("removes disabled attribute when property is false", () => {
    el.disabled = true;
    el.disabled = false;
    expect(el.hasAttribute("disabled")).toBe(false);
  });

  it("sets error attribute when property is true", () => {
    el.error = true;
    expect(el.hasAttribute("error")).toBe(true);
  });

  it("removes error attribute when property is false", () => {
    el.error = true;
    el.error = false;
    expect(el.hasAttribute("error")).toBe(false);
  });

  // ── Shadow DOM structure ───────────────────────────────────────────────

  it("has .base element in shadow DOM", () => {
    const shadow = el.shadowRoot!;
    expect(shadow.querySelector(".base")).toBeTruthy();
  });

  it("has .outer element in shadow DOM", () => {
    const shadow = el.shadowRoot!;
    expect(shadow.querySelector(".outer")).toBeTruthy();
  });

  it("has .checkbox element in shadow DOM", () => {
    const shadow = el.shadowRoot!;
    expect(shadow.querySelector(".checkbox")).toBeTruthy();
  });

  it("has .label element in shadow DOM", () => {
    const shadow = el.shadowRoot!;
    expect(shadow.querySelector(".label")).toBeTruthy();
  });

  it("has named label slot in shadow DOM", () => {
    const shadow = el.shadowRoot!;
    const slots = shadow.querySelectorAll("slot");
    const labelSlot = Array.from(slots).find((s) => s.name === "label");
    expect(labelSlot).toBeTruthy();
  });

  it("has .check-icon element in shadow DOM", () => {
    const shadow = el.shadowRoot!;
    expect(shadow.querySelector(".check-icon")).toBeTruthy();
  });

  it("has .indeterminate-icon element in shadow DOM", () => {
    const shadow = el.shadowRoot!;
    expect(shadow.querySelector(".indeterminate-icon")).toBeTruthy();
  });

  // ── Accessibility ──────────────────────────────────────────────────────

  it("sets role='checkbox' on connected", () => {
    expect(el.getAttribute("role")).toBe("checkbox");
  });

  it("sets tabindex='0' on connected", () => {
    expect(el.getAttribute("tabindex")).toBe("0");
  });

  it("sets aria-checked='false' by default", () => {
    expect(el.getAttribute("aria-checked")).toBe("false");
  });

  it("sets aria-checked='true' when checked", () => {
    el.checked = true;
    expect(el.getAttribute("aria-checked")).toBe("true");
  });

  it("sets aria-checked='mixed' when indeterminate", () => {
    el.indeterminate = true;
    expect(el.getAttribute("aria-checked")).toBe("mixed");
  });

  // ── Toggle behavior ────────────────────────────────────────────────────

  it("toggles checked on click", () => {
    el.click();
    expect(el.checked).toBe(true);
    el.click();
    expect(el.checked).toBe(false);
  });

  it("does not toggle when disabled", () => {
    el.disabled = true;
    el.click();
    expect(el.checked).toBe(false);
  });

  it("clears indeterminate and sets checked on click", () => {
    el.indeterminate = true;
    el.click();
    expect(el.indeterminate).toBe(false);
    expect(el.checked).toBe(true);
  });

  // ── Change event ───────────────────────────────────────────────────────

  it("dispatches change event on toggle", () => {
    let fired = false;
    el.addEventListener("change", () => {
      fired = true;
    });
    el.click();
    expect(fired).toBe(true);
  });

  it("change event bubbles and is composed", () => {
    let event: Event | null = null;
    el.addEventListener("change", (e) => {
      event = e;
    });
    el.click();
    expect(event).toBeTruthy();
    expect(event!.bubbles).toBe(true);
    expect(event!.composed).toBe(true);
  });

  // ── Keyboard interaction ───────────────────────────────────────────────

  it("toggles on Space key", () => {
    el.dispatchEvent(new KeyboardEvent("keydown", { key: " " }));
    expect(el.checked).toBe(true);
  });

  it("toggles on Enter key", () => {
    el.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter" }));
    expect(el.checked).toBe(true);
  });

  it("does not toggle on other keys", () => {
    el.dispatchEvent(new KeyboardEvent("keydown", { key: "a" }));
    expect(el.checked).toBe(false);
  });

  // ── Property accessors ────────────────────────────────────────────────

  it("exposes all typed property accessors", () => {
    const component = el as unknown as {
      size: string;
      labelPosition: string;
      checked: boolean;
      indeterminate: boolean;
      disabled: boolean;
      error: boolean;
    };

    component.size = "l";
    expect(component.size).toBe("l");

    component.labelPosition = "right";
    expect(component.labelPosition).toBe("right");

    component.checked = true;
    expect(component.checked).toBe(true);

    component.indeterminate = true;
    expect(component.indeterminate).toBe(true);

    component.disabled = true;
    expect(component.disabled).toBe(true);

    component.error = true;
    expect(component.error).toBe(true);
  });
});
