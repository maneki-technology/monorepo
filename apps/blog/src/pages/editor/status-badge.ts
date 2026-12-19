import { html, nothing, type TemplateResult } from "lit";
import { itemStatus, STATUS_DISPLAY } from "./state.js";
import type { Post, Project } from "./types.js";

/** The one status badge shown for a post or project, with a spinner while a deploy runs. */
export function renderStatusBadge(item: Post | Project): TemplateResult {
  const status = itemStatus(item);
  const { label, badge, hint } = STATUS_DISPLAY[status];
  const busy = status === "publishing" || status === "unpublishing";
  const spinner = busy ? html`<ui-icon name="progress_activity" size="xs" class="deploy-spinner"></ui-icon>` : nothing;
  return html`<ui-badge size="xs" status=${badge} title=${hint} data-status=${status}>${label}</ui-badge>${spinner}`;
}
