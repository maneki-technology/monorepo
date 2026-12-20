/** Layout shared by the post and project forms above the editor. */

import { unsafeCSS } from "lit";
import cssText from "./form-styles.css?inline";

export const formStyles = unsafeCSS(cssText);

/** Adds a tag typed into an input on Enter, unless it is empty or already in the list. */
export function addTagOnEnter(e: KeyboardEvent, tags: string[]): string[] | null {
  if (e.key !== "Enter") return null;
  e.preventDefault();
  const input = e.target as HTMLInputElement;
  const name = (input.value ?? "").trim();
  if (!name || tags.some((t) => t.toLowerCase() === name.toLowerCase())) return null;
  input.value = "";
  return [...tags, name];
}
