import { LitElement, html, unsafeCSS } from "lit";
import { customElement, state as litState } from "lit/decorators.js";
import { state, setState } from "./state.js";
import { deletePost, deleteProject, openFallbackItem } from "./api.js";
import { EditorStoreController } from "./editor-store.js";

import "@maneki/ui-components/components/ui-modal.js";
import "@maneki/ui-components/components/ui-button.js";
import cssText from "./delete-modal.css?inline";

@customElement("editor-delete-modal")
export class EditorDeleteModal extends LitElement {
  private store = new EditorStoreController(this);

  @litState() private _loading = false;

  static styles = unsafeCSS(cssText);

  show(): void {
    const modal = this.renderRoot.querySelector("ui-modal") as (HTMLElement & { show(): void }) | null;
    modal?.show();
  }

  protected render(): unknown {
    return html`
      <ui-modal id="admin-delete-modal" size="m" dismissible>
        Delete Item
        <div slot="body">Are you sure you want to delete this item? This action cannot be undone.</div>
        <div slot="footer-end" style="display:flex;gap:8px;">
          <ui-button action="secondary" size="s" @click=${this._onCancel}>Cancel</ui-button>
          <ui-button action="destructive" size="s" ?loading=${this._loading} @click=${this._onConfirm}
            >Delete</ui-button
          >
        </div>
      </ui-modal>
    `;
  }

  private _onCancel(): void {
    setState({ pendingDeleteSlug: null });
    const modal = this.renderRoot.querySelector("ui-modal") as (HTMLElement & { close(): void }) | null;
    modal?.close();
  }

  private async _onConfirm(): Promise<void> {
    if (!state.pendingDeleteSlug) return;
    this._loading = true;

    const isProject = state.pendingDeleteSlug.startsWith("project:");
    const slug = isProject ? state.pendingDeleteSlug.slice(8) : state.pendingDeleteSlug;

    try {
      if (isProject) {
        const project = state.allProjects.find((p) => p.slug === slug);
        if (project?.persisted) await deleteProject(slug);
        setState({ allProjects: state.allProjects.filter((p) => p.slug !== slug), pendingDeleteSlug: null });
        if (state.currentSlug === slug && state.activeTabType === "project") openFallbackItem("project");
      } else {
        const post = state.allPosts.find((p) => p.slug === slug);
        if (post?.persisted) await deletePost(slug);
        setState({ allPosts: state.allPosts.filter((p) => p.slug !== slug), pendingDeleteSlug: null });
        if (state.currentSlug === slug && state.activeTabType === "post") openFallbackItem("post");
      }
      const modal = this.renderRoot.querySelector("ui-modal") as (HTMLElement & { close(): void }) | null;
      modal?.close();
    } finally {
      this._loading = false;
    }
  }
}
