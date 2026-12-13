/**
 * Grows a textarea to its content height where CSS `field-sizing: content`
 * is not supported (Safari before 26.2), so the surrounding scroller can
 * reach every line.
 */

const fitted = new WeakSet<HTMLTextAreaElement>();

export function supportsFieldSizing(): boolean {
  return typeof CSS !== "undefined" && typeof CSS.supports === "function" && CSS.supports("field-sizing", "content");
}

/** Scrolled ancestors across slots and shadow roots, so a refit can put their scroll back. */
function scrolledAncestors(el: Element): Element[] {
  const out: Element[] = [];
  let node: Node | null = el.assignedSlot ?? el.parentNode;
  while (node) {
    if (node instanceof Element && node.scrollTop > 0) out.push(node);
    if (node instanceof ShadowRoot) node = node.host;
    else node = (node instanceof Element && node.assignedSlot) || node.parentNode;
  }
  return out;
}

export function fitTextareaToContent(ta: HTMLTextAreaElement, supported = supportsFieldSizing()): void {
  if (supported || fitted.has(ta)) return;
  fitted.add(ta);
  const valueDescriptor = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!;

  const fit = (): void => {
    if (!ta.isConnected || ta.clientWidth === 0) return;
    const scrolled = scrolledAncestors(ta).map((el) => [el, el.scrollTop] as const);
    const border = ta.offsetHeight - ta.clientHeight;
    ta.style.height = "auto";
    ta.style.height = `${ta.scrollHeight + border}px`;
    for (const [el, top] of scrolled) el.scrollTop = top;
  };

  ta.addEventListener("input", fit);
  Object.defineProperty(ta, "value", {
    configurable: true,
    get(this: HTMLTextAreaElement) {
      return valueDescriptor.get!.call(this);
    },
    set(this: HTMLTextAreaElement, v: string) {
      valueDescriptor.set!.call(this, v);
      fit();
    },
  });

  // Line wrapping changes with the width (rotation, preview toggle, first show)
  let lastWidth = -1;
  new ResizeObserver(() => {
    if (ta.clientWidth === lastWidth) return;
    lastWidth = ta.clientWidth;
    fit();
  }).observe(ta);

  fit();
}
