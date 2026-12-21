/** Parses a JSON attribute value, or returns null when it is missing or invalid. */
export function tryParseJSON<T>(value: string | null): T | null {
  if (!value) return null;
  try {
    return JSON.parse(value) as T;
  } catch {
    return null;
  }
}

/** Reads a boolean attribute: absent gives the fallback, "false" gives false, anything else true. */
export function boolAttr(el: Element, name: string, fallback: boolean): boolean {
  if (!el.hasAttribute(name)) return fallback;
  return el.getAttribute(name) !== "false";
}

/** Reads a numeric attribute, or undefined when it is missing or not a number. */
export function numAttr(el: Element, name: string): number | undefined {
  const value = el.getAttribute(name);
  if (value === null) return undefined;
  const num = Number(value);
  return isNaN(num) ? undefined : num;
}
