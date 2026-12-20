/** Layout shared by the post and project forms above the editor. */

import { css } from "lit";

export const formStyles = css`
  :host {
    display: block;
    flex-shrink: 0;
  }
  .admin-form {
    padding: 12px;
    border-bottom: 1px solid var(--fd-border-minimal, #e4e4e7);
    display: flex;
    flex-direction: column;
    gap: 8px;
    flex-shrink: 0;
  }
  .admin-form-row {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  .admin-form-row-group {
    display: flex;
    gap: var(--fd-space-2);
  }
  .admin-form-row-group .admin-form-row {
    flex: 1;
    min-width: 0;
  }
  .admin-form-row-group .admin-form-row:has(ui-datetime-picker) {
    flex: 0 0 auto;
    width: 200px;
  }
  .admin-form-row-group .admin-form-row:first-child {
    flex: 0 0 auto;
  }
  .tag-list {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
  }
  /* Room to type next to the tags; when they fill the row the text box moves to its own line */
  ui-input:has(.tag-list) {
    --ui-input-text-min-width: 8em;
  }
  @media (pointer: coarse) {
    .admin-form ui-input,
    .admin-form ui-textarea,
    .admin-form ui-datetime-picker {
      --_input-font-size: 16px;
      --_textarea-font-size: 16px;
    }
  }
  /* Phones: same breakpoint as the sidebar's drawer mode (ui-side-panel) */
  @media (max-width: 767px) {
    .admin-form-row-group {
      flex-direction: column;
    }
    .admin-form-row-group .admin-form-row:has(ui-datetime-picker) {
      width: auto;
    }
  }
`;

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
