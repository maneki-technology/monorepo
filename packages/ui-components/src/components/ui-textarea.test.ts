import { describe, it, expect, beforeEach, vi } from "vitest";
import "./ui-textarea.js";

describe("ui-textarea", () => {
  let el: HTMLElementTagNameMap["ui-textarea"];

  beforeEach(() => {
    document.body.innerHTML = "";
    el = document.createElement("ui-textarea");
    document.body.appendChild(el);
  });

  // ── Registration ─────────────────────────────────────────────────────────

  it("registers as a custom element", () => {
    expect(customElements.get("ui-textarea")).toBeDefined();
  });

  it("creates a shadow root", () => {
    expect(el.shadowRoot).toBeTruthy();
  });

  it("has correct tag name", () => {
    expect(el.tagName.toLowerCase()).toBe("ui-textarea");
  });

  // ── Default attributes ───────────────────────────────────────────────────

  it("defaults size to 'm'", () => {
    expect(el.size).toBe("m");
  });

  it("defaults status to 'none'", () => {
    expect(el.status).toBe("none");
  });

  it("defaults value to empty string", () => {
    expect(el.value).toBe("");
  });

  it("defaults placeholder to empty string", () => {
    expect(el.placeholder).toBe("");
  });

  it("defaults disabled to false", () => {
    expect(el.disabled).toBe(false);
  });

  it("defaults readonly to false", () => {
    expect(el.readonly).toBe(false);
  });

  it("defaults error to false", () => {
    expect(el.error).toBe(false);
  });

  it("defaults name to empty string", () => {
    expect(el.name).toBe("");
  });

  it("defaults rows to 4", () => {
    expect(el.rows).toBe(4);
  });

  it("defaults maxlength to null", () => {
    expect(el.maxlength).toBe(null);
  });

  // ── Size attribute ───────────────────────────────────────────────────────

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

  // ── Status attribute ─────────────────────────────────────────────────────

  it("reflects status='warning' to attribute", () => {
    el.status = "warning";
    expect(el.getAttribute("status")).toBe("warning");
  });

  it("reflects status='error' to attribute", () => {
    el.status = "error";
    expect(el.getAttribute("status")).toBe("error");
  });

  it("reflects status='success' to attribute", () => {
    el.status = "success";
    expect(el.getAttribute("status")).toBe("success");
  });

  it("reflects status='loading' to attribute", () => {
    el.status = "loading";
    expect(el.getAttribute("status")).toBe("loading");
  });

  // ── Boolean attributes ───────────────────────────────────────────────────

  it("sets disabled attribute when property is true", () => {
    el.disabled = true;
    expect(el.hasAttribute("disabled")).toBe(true);
  });

  it("removes disabled attribute when property is false", () => {
    el.disabled = true;
    el.disabled = false;
    expect(el.hasAttribute("disabled")).toBe(false);
  });

  it("sets readonly attribute when property is true", () => {
    el.readonly = true;
    expect(el.hasAttribute("readonly")).toBe(true);
  });

  it("removes readonly attribute when property is false", () => {
    el.readonly = true;
    el.readonly = false;
    expect(el.hasAttribute("readonly")).toBe(false);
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

  // ── Value ────────────────────────────────────────────────────────────────

  it("sets value on native textarea", () => {
    el.value = "hello";
    const textarea = el.shadowRoot!.querySelector(".native-textarea") as HTMLTextAreaElement;
    expect(textarea.value).toBe("hello");
  });

  it("reflects value to attribute", () => {
    el.value = "test";
    expect(el.getAttribute("value")).toBe("test");
  });

  it("syncs value from attribute", () => {
    el.setAttribute("value", "from-attr");
    expect(el.value).toBe("from-attr");
  });

  it("gets value from native textarea element", () => {
    const textarea = el.shadowRoot!.querySelector(".native-textarea") as HTMLTextAreaElement;
    textarea.value = "native-set";
    expect(el.value).toBe("native-set");
  });

  // ── Placeholder ──────────────────────────────────────────────────────────

  it("sets placeholder on native textarea", () => {
    el.placeholder = "Enter text...";
    const textarea = el.shadowRoot!.querySelector(".native-textarea") as HTMLTextAreaElement;
    expect(textarea.placeholder).toBe("Enter text...");
  });

  it("syncs placeholder from attribute", () => {
    el.setAttribute("placeholder", "Type here");
    const textarea = el.shadowRoot!.querySelector(".native-textarea") as HTMLTextAreaElement;
    expect(textarea.placeholder).toBe("Type here");
  });

  // ── Name ─────────────────────────────────────────────────────────────────

  it("sets name on native textarea", () => {
    el.name = "message";
    const textarea = el.shadowRoot!.querySelector(".native-textarea") as HTMLTextAreaElement;
    expect(textarea.name).toBe("message");
  });

  it("syncs name from attribute", () => {
    el.setAttribute("name", "comment");
    const textarea = el.shadowRoot!.querySelector(".native-textarea") as HTMLTextAreaElement;
    expect(textarea.name).toBe("comment");
  });

  // ── Label slot ────────────────────────────────────────────────────────────────

  it("has label slot in shadow DOM", () => {
    const slot = el.shadowRoot!.querySelector('slot[name="label"]');
    expect(slot).toBeTruthy();
  });

  it("has secondary-label slot in shadow DOM", () => {
    const slot = el.shadowRoot!.querySelector('slot[name="secondary-label"]');
    expect(slot).toBeTruthy();
  });

  // ── Rows ─────────────────────────────────────────────────────────────────

  it("defaults native textarea rows to 4", () => {
    const textarea = el.shadowRoot!.querySelector(".native-textarea") as HTMLTextAreaElement;
    expect(Number(textarea.rows)).toBe(4);
  });

  it("sets custom rows on native textarea", () => {
    el.rows = 8;
    const textarea = el.shadowRoot!.querySelector(".native-textarea") as HTMLTextAreaElement;
    expect(Number(textarea.rows)).toBe(8);
  });

  it("reflects rows to attribute", () => {
    el.rows = 6;
    expect(el.getAttribute("rows")).toBe("6");
  });

  it("syncs rows from attribute", () => {
    el.setAttribute("rows", "10");
    const textarea = el.shadowRoot!.querySelector(".native-textarea") as HTMLTextAreaElement;
    expect(Number(textarea.rows)).toBe(10);
  });

  // ── Maxlength ────────────────────────────────────────────────────────────

  it("sets maxlength on native textarea", () => {
    el.maxlength = 500;
    const textarea = el.shadowRoot!.querySelector(".native-textarea") as HTMLTextAreaElement;
    expect(textarea.maxLength).toBe(500);
  });

  it("reflects maxlength to attribute", () => {
    el.maxlength = 200;
    expect(el.getAttribute("maxlength")).toBe("200");
  });

  it("removes maxlength when set to null", () => {
    el.maxlength = 200;
    el.maxlength = null;
    expect(el.hasAttribute("maxlength")).toBe(false);
  });

  it("removes maxlength from native textarea when set to null", () => {
    el.maxlength = 200;
    el.maxlength = null;
    const textarea = el.shadowRoot!.querySelector(".native-textarea") as HTMLTextAreaElement;
    expect(textarea.hasAttribute("maxlength")).toBe(false);
  });

  it("syncs maxlength from attribute", () => {
    el.setAttribute("maxlength", "300");
    const textarea = el.shadowRoot!.querySelector(".native-textarea") as HTMLTextAreaElement;
    expect(textarea.maxLength).toBe(300);
  });

  // ── Char count ───────────────────────────────────────────────────────────

  it("shows char count when maxlength is set", () => {
    el.maxlength = 500;
    const charCount = el.shadowRoot!.querySelector(".char-count");
    expect(charCount!.textContent).toBe("0/500");
  });

  it("updates char count when value changes via property", () => {
    el.maxlength = 100;
    el.value = "hello";
    const charCount = el.shadowRoot!.querySelector(".char-count");
    expect(charCount!.textContent).toBe("5/100");
  });

  it("updates char count on native input event", () => {
    el.maxlength = 100;
    const textarea = el.shadowRoot!.querySelector(".native-textarea") as HTMLTextAreaElement;
    textarea.value = "test input";
    textarea.dispatchEvent(new Event("input", { bubbles: true }));
    const charCount = el.shadowRoot!.querySelector(".char-count");
    expect(charCount!.textContent).toBe("10/100");
  });

  it("does not show char count when maxlength is not set", () => {
    const charCount = el.shadowRoot!.querySelector(".char-count");
    expect(charCount!.textContent).toBe("");
  });

  // ── Shadow DOM structure ─────────────────────────────────────────────────

  it("has .label-row element", () => {
    expect(el.shadowRoot!.querySelector(".label-row")).toBeTruthy();
  });

  it("has .textarea-container element", () => {
    expect(el.shadowRoot!.querySelector(".textarea-container")).toBeTruthy();
  });

  it("has .native-textarea element", () => {
    expect(el.shadowRoot!.querySelector(".native-textarea")).toBeTruthy();
  });

  it("has .status-icon element", () => {
    expect(el.shadowRoot!.querySelector(".status-icon")).toBeTruthy();
  });

  it("has secondary-label slot", () => {
    expect(el.shadowRoot!.querySelector('slot[name="secondary-label"]')).toBeTruthy();
  });

  it("has .char-count element", () => {
    expect(el.shadowRoot!.querySelector(".char-count")).toBeTruthy();
  });

  it("has label slot", () => {
    expect(el.shadowRoot!.querySelector('slot[name="label"]')).toBeTruthy();
  });

  // ── Disabled state ───────────────────────────────────────────────────────

  it("disables native textarea when disabled", () => {
    el.disabled = true;
    const textarea = el.shadowRoot!.querySelector(".native-textarea") as HTMLTextAreaElement;
    expect(textarea.disabled).toBe(true);
  });

  it("enables native textarea when not disabled", () => {
    el.disabled = true;
    el.disabled = false;
    const textarea = el.shadowRoot!.querySelector(".native-textarea") as HTMLTextAreaElement;
    expect(textarea.disabled).toBe(false);
  });

  // ── Readonly state ───────────────────────────────────────────────────────

  it("sets readOnly on native textarea when readonly", () => {
    el.readonly = true;
    const textarea = el.shadowRoot!.querySelector(".native-textarea") as HTMLTextAreaElement;
    expect(textarea.readOnly).toBe(true);
  });

  it("removes readOnly on native textarea when not readonly", () => {
    el.readonly = true;
    el.readonly = false;
    const textarea = el.shadowRoot!.querySelector(".native-textarea") as HTMLTextAreaElement;
    expect(textarea.readOnly).toBe(false);
  });

  // ── Status icon ──────────────────────────────────────────────────────────

  it("shows status icon for warning", () => {
    el.status = "warning";
    const icon = el.shadowRoot!.querySelector(".status-icon ui-icon");
    expect(icon!.getAttribute("name")).toBe("warning");
  });

  it("shows status icon for error", () => {
    el.status = "error";
    const icon = el.shadowRoot!.querySelector(".status-icon ui-icon");
    expect(icon!.getAttribute("name")).toBe("error");
  });

  it("shows status icon for success", () => {
    el.status = "success";
    const icon = el.shadowRoot!.querySelector(".status-icon ui-icon");
    expect(icon!.getAttribute("name")).toBe("check_circle");
  });

  it("shows status icon for loading", () => {
    el.status = "loading";
    const icon = el.shadowRoot!.querySelector(".status-icon ui-icon");
    expect(icon!.getAttribute("name")).toBe("progress_activity");
  });

  it("clears status icon when status is none", () => {
    el.status = "error";
    el.status = "none";
    const icon = el.shadowRoot!.querySelector(".status-icon ui-icon");
    expect(icon!.getAttribute("name") ?? "").toBe("");
  });

  it("shows error icon when error boolean is set", () => {
    el.error = true;
    const icon = el.shadowRoot!.querySelector(".status-icon ui-icon");
    expect(icon!.getAttribute("name")).toBe("error");
  });

  it("error boolean overrides status attribute", () => {
    el.status = "success";
    el.error = true;
    const icon = el.shadowRoot!.querySelector(".status-icon ui-icon");
    expect(icon!.getAttribute("name")).toBe("error");
  });

  it("status icon has filled attribute", () => {
    const icon = el.shadowRoot!.querySelector(".status-icon ui-icon");
    expect(icon!.hasAttribute("filled")).toBe(true);
  });

  // ── Accessibility ────────────────────────────────────────────────────────

  it("sets role='textbox' on connected", () => {
    expect(el.getAttribute("role")).toBe("textbox");
  });

  it("sets aria-multiline='true' on connected", () => {
    expect(el.getAttribute("aria-multiline")).toBe("true");
  });

  it("sets aria-invalid='true' when status is error", () => {
    el.status = "error";
    const textarea = el.shadowRoot!.querySelector(".native-textarea") as HTMLTextAreaElement;
    expect(textarea.getAttribute("aria-invalid")).toBe("true");
  });

  it("sets aria-invalid='true' when error attribute is set", () => {
    el.error = true;
    const textarea = el.shadowRoot!.querySelector(".native-textarea") as HTMLTextAreaElement;
    expect(textarea.getAttribute("aria-invalid")).toBe("true");
  });

  it("removes aria-invalid when status is not error", () => {
    el.status = "error";
    el.status = "none";
    const textarea = el.shadowRoot!.querySelector(".native-textarea") as HTMLTextAreaElement;
    expect(textarea.hasAttribute("aria-invalid")).toBe(false);
  });

  it("sets aria-disabled='true' when disabled", () => {
    el.disabled = true;
    expect(el.getAttribute("aria-disabled")).toBe("true");
  });

  it("removes aria-disabled when not disabled", () => {
    el.disabled = true;
    el.disabled = false;
    expect(el.hasAttribute("aria-disabled")).toBe(false);
  });

  it("sets aria-readonly on native textarea when readonly", () => {
    el.readonly = true;
    const textarea = el.shadowRoot!.querySelector(".native-textarea") as HTMLTextAreaElement;
    expect(textarea.getAttribute("aria-readonly")).toBe("true");
  });

  it("removes aria-readonly when not readonly", () => {
    el.readonly = true;
    el.readonly = false;
    const textarea = el.shadowRoot!.querySelector(".native-textarea") as HTMLTextAreaElement;
    expect(textarea.hasAttribute("aria-readonly")).toBe(false);
  });

  it("sets aria-label from host aria-label attribute", () => {
    el.setAttribute("aria-label", "Message");
    el.disabled = true;
    el.disabled = false;
    const textarea = el.shadowRoot!.querySelector(".native-textarea") as HTMLTextAreaElement;
    expect(textarea.getAttribute("aria-label")).toBe("Message");
  });

  it("does not override role if already set", () => {
    document.body.innerHTML = "";
    const custom = document.createElement("ui-textarea");
    custom.setAttribute("role", "custom");
    document.body.appendChild(custom);
    expect(custom.getAttribute("role")).toBe("custom");
  });

  it("does not override aria-multiline if already set", () => {
    document.body.innerHTML = "";
    const custom = document.createElement("ui-textarea");
    custom.setAttribute("aria-multiline", "false");
    document.body.appendChild(custom);
    expect(custom.getAttribute("aria-multiline")).toBe("false");
  });

  // ── Status icon aria-hidden ──────────────────────────────────────────────

  it("status icon has aria-hidden='true'", () => {
    const icon = el.shadowRoot!.querySelector(".status-icon");
    expect(icon!.getAttribute("aria-hidden")).toBe("true");
  });

  // ── Input event ──────────────────────────────────────────────────────────

  it("dispatches input event on native input", () => {
    let detail: { value: string } | null = null;
    el.addEventListener("input", ((e: CustomEvent) => {
      detail = e.detail;
    }) as EventListener);
    const textarea = el.shadowRoot!.querySelector(".native-textarea") as HTMLTextAreaElement;
    textarea.value = "typed";
    textarea.dispatchEvent(new Event("input", { bubbles: true }));
    expect(detail).toEqual({ value: "typed" });
  });

  it("input event bubbles and is composed", () => {
    let event: CustomEvent | null = null;
    el.addEventListener("input", ((e: CustomEvent) => {
      event = e;
    }) as EventListener);
    const textarea = el.shadowRoot!.querySelector(".native-textarea") as HTMLTextAreaElement;
    textarea.value = "test";
    textarea.dispatchEvent(new Event("input", { bubbles: true }));
    expect(event).toBeTruthy();
    expect(event!.bubbles).toBe(true);
    expect(event!.composed).toBe(true);
  });

  it("syncs value attribute on input event", () => {
    const textarea = el.shadowRoot!.querySelector(".native-textarea") as HTMLTextAreaElement;
    textarea.value = "synced";
    textarea.dispatchEvent(new Event("input", { bubbles: true }));
    expect(el.getAttribute("value")).toBe("synced");
  });

  // ── Change event ─────────────────────────────────────────────────────────

  it("dispatches change event on native change", () => {
    let detail: { value: string } | null = null;
    el.addEventListener("change", ((e: CustomEvent) => {
      detail = e.detail;
    }) as EventListener);
    const textarea = el.shadowRoot!.querySelector(".native-textarea") as HTMLTextAreaElement;
    textarea.value = "changed";
    textarea.dispatchEvent(new Event("change", { bubbles: true }));
    expect(detail).toEqual({ value: "changed" });
  });

  it("change event bubbles and is composed", () => {
    let event: CustomEvent | null = null;
    el.addEventListener("change", ((e: CustomEvent) => {
      event = e;
    }) as EventListener);
    const textarea = el.shadowRoot!.querySelector(".native-textarea") as HTMLTextAreaElement;
    textarea.value = "test";
    textarea.dispatchEvent(new Event("change", { bubbles: true }));
    expect(event).toBeTruthy();
    expect(event!.bubbles).toBe(true);
    expect(event!.composed).toBe(true);
  });

  it("syncs value attribute on change event", () => {
    const textarea = el.shadowRoot!.querySelector(".native-textarea") as HTMLTextAreaElement;
    textarea.value = "changed-val";
    textarea.dispatchEvent(new Event("change", { bubbles: true }));
    expect(el.getAttribute("value")).toBe("changed-val");
  });

  // ── Focus / blur delegation ──────────────────────────────────────────────

  it("delegates focus to native textarea", () => {
    const textarea = el.shadowRoot!.querySelector(".native-textarea") as HTMLTextAreaElement;
    const spy = vi.spyOn(textarea, "focus");
    el.focus();
    expect(spy).toHaveBeenCalled();
  });

  it("delegates blur to native textarea", () => {
    const textarea = el.shadowRoot!.querySelector(".native-textarea") as HTMLTextAreaElement;
    const spy = vi.spyOn(textarea, "blur");
    el.blur();
    expect(spy).toHaveBeenCalled();
  });

  // ── Property accessors roundtrip ─────────────────────────────────────────

  it("exposes all typed property accessors", () => {
    const component = el as unknown as {
      size: string;
      placeholder: string;
      value: string;
      name: string;
      disabled: boolean;
      readonly: boolean;
      error: boolean;
      status: string;
      rows: number;
      maxlength: number | null;
    };

    component.size = "l";
    expect(component.size).toBe("l");

    component.placeholder = "Type here";
    expect(component.placeholder).toBe("Type here");

    component.value = "test";
    expect(component.value).toBe("test");

    component.name = "field";
    expect(component.name).toBe("field");

    component.disabled = true;
    expect(component.disabled).toBe(true);

    component.readonly = true;
    expect(component.readonly).toBe(true);

    component.error = true;
    expect(component.error).toBe(true);

    component.status = "warning";
    expect(component.status).toBe("warning");

    component.rows = 10;
    expect(component.rows).toBe(10);

    component.maxlength = 500;
    expect(component.maxlength).toBe(500);
  });

  // ── Attribute → property sync ────────────────────────────────────────────

  it("syncs size from attribute to property", () => {
    el.setAttribute("size", "l");
    expect(el.size).toBe("l");
  });

  it("syncs status from attribute to property", () => {
    el.setAttribute("status", "warning");
    expect(el.status).toBe("warning");
  });

  it("syncs disabled from attribute to property", () => {
    el.setAttribute("disabled", "");
    expect(el.disabled).toBe(true);
  });

  it("syncs readonly from attribute to property", () => {
    el.setAttribute("readonly", "");
    expect(el.readonly).toBe(true);
  });

  it("syncs error from attribute to property", () => {
    el.setAttribute("error", "");
    expect(el.error).toBe(true);
  });

  it("syncs rows from attribute to property", () => {
    el.setAttribute("rows", "12");
    expect(el.rows).toBe(12);
  });

  it("syncs maxlength from attribute to property", () => {
    el.setAttribute("maxlength", "250");
    expect(el.maxlength).toBe(250);
  });
});
