/**
 * <admin-pages> — Admin page editor for about, resume, and other pages.
 * Layout matches the blog editor (sidebar with back nav, split pane with scroll sync).
 */

import { LitElement, html, nothing, unsafeCSS } from "lit";
import { customElement, state } from "lit/decorators.js";
import { createRef, ref, type Ref } from "lit/directives/ref.js";
import { POST_CONTENT_SHADOW_CSS } from "../lib/post-content-css.js";
import { loadAdminState, saveThemeToBackend, getPagesSelectedSlug, setPagesSelectedSlug } from "./theme.js";
import { createMarkdown } from "../lib/markdown.js";
import { setupScrollSync } from "../pages/editor/scroll-sync.js";
import { fitTextareaToContent } from "../lib/textarea-fit.js";
import "@maneki/ui-components/components/ui-button.js";
import "@maneki/ui-components/components/ui-icon.js";
import "@maneki/ui-components/components/ui-badge.js";
import "@maneki/ui-components/components/ui-input.js";
import "@maneki/ui-components/components/ui-label.js";
import "@maneki/ui-components/components/ui-modal.js";
import "@maneki/ui-components/components/ui-side-panel-menu.js";
import "@maneki/ui-components/components/ui-side-panel-menu-section.js";
import "@maneki/ui-components/components/ui-side-panel-menu-item.js";
import "@maneki/ui-components/components/ui-scrollbar.js";
// Components used in markdown preview
import "@maneki/ui-components/components/ui-link.js";
import "@maneki/ui-components/components/ui-image.js";
import "@maneki/ui-components/components/ui-accordion-item.js";
import cssText from "./pages.css?inline";

interface Page {
  slug: string;
  title: string;
  content: string;
  description: string;
  styles: string;
  status: string;
  updated_at: string;
}

/** Same renderer as the live About and Resume pages (no highlighting, no heading anchors). */
const pageMd = createMarkdown();

@customElement("admin-pages")
export class AdminPages extends LitElement {
  @state() declare _ready: boolean;
  @state() declare _pages: Page[];
  @state() declare _selectedSlug: string | null;
  @state() declare _saveStatus: string;
  @state() declare _showPreview: boolean;
  private _originalSlug: string | null = null;

  private _textareaWrapRef: Ref<HTMLElement> = createRef();
  private _previewWrapRef: Ref<HTMLElement> = createRef();
  private _scrollSyncSetup = false;

  constructor() {
    super();
    this._ready = false;
    this._pages = [];
    this._selectedSlug = null;
    this._saveStatus = "";
    this._showPreview = false;
  }

  connectedCallback() {
    super.connectedCallback();
    window.addEventListener("theme-change", () => saveThemeToBackend());
    loadAdminState().then(() => {
      this._fetchPages().then(() => {
        const saved = getPagesSelectedSlug();
        if (saved && this._pages.find((p) => p.slug === saved)) {
          this._selectedSlug = saved;
          this._originalSlug = saved;
        } else if (this._pages.length) {
          this._selectedSlug = this._pages[0].slug;
          this._originalSlug = this._pages[0].slug;
        }
        this._ready = true;
      });
    });
  }

  // ── Data ──

  private async _fetchPages(): Promise<void> {
    try {
      const res = await fetch("/api/pages", { credentials: "same-origin" });
      if (!res.ok) return;
      const data = (await res.json()) as { pages: Page[] };
      this._pages = data.pages;
    } catch {
      /* ignore */
    }
  }

  private get _selected(): Page | undefined {
    return this._pages.find((p) => p.slug === this._selectedSlug);
  }

  // ── Actions ──

  private async _save(): Promise<void> {
    const page = this._selected;
    if (!page) return;

    const originalSlug = this._originalSlug ?? page.slug;
    const body: Record<string, string> = {
      title: page.title,
      content: page.content,
      description: page.description,
      styles: page.styles,
    };
    if (page.slug !== originalSlug) body.new_slug = page.slug;

    try {
      const res = await fetch(`/api/pages/${originalSlug}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify(body),
      });
      if (res.ok) {
        this._saveStatus = "success";
        this._originalSlug = page.slug;
        this._selectedSlug = page.slug;
        setPagesSelectedSlug(page.slug);
      } else {
        this._saveStatus = "error";
      }
    } catch {
      this._saveStatus = "error";
    }
    setTimeout(() => {
      this._saveStatus = "";
    }, 1500);
  }

  private async _togglePublish(page: Page): Promise<void> {
    const newStatus = page.status === "published" ? "draft" : "published";
    try {
      await fetch(`/api/pages/${page.slug}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ status: newStatus }),
      });
      page.status = newStatus;
      this.requestUpdate();
    } catch {
      /* ignore */
    }
  }

  private async _deletePage(page: Page): Promise<void> {
    try {
      await fetch(`/api/pages/${page.slug}`, {
        method: "DELETE",
        credentials: "same-origin",
      });
      this._pages = this._pages.filter((p) => p.slug !== page.slug);
      if (this._selectedSlug === page.slug) {
        this._selectedSlug = null;
        setPagesSelectedSlug(null);
      }
    } catch {
      /* ignore */
    }
  }

  private async _createPage(): Promise<void> {
    const slug = `page-${Date.now().toString(36)}`;
    try {
      const res = await fetch("/api/pages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ slug, title: "", content: "", description: "", status: "draft" }),
      });
      if (res.ok) {
        const data = (await res.json()) as { page: Page };
        this._pages = [...this._pages, data.page];
        this._selectedSlug = data.page.slug;
        this._originalSlug = data.page.slug;
        setPagesSelectedSlug(data.page.slug);
      }
    } catch {
      /* ignore */
    }
  }

  private _autoSaveTimer: ReturnType<typeof setTimeout> | null = null;

  private _onInput(): void {
    this._updatePreview();
    if (this._autoSaveTimer) clearTimeout(this._autoSaveTimer);
    this._autoSaveTimer = setTimeout(() => this._save(), 1000);
  }

  // ── Preview ──

  private _previewTimer: ReturnType<typeof setTimeout> | null = null;

  private _updatePreview(): void {
    if (!this._showPreview) return;
    if (this._previewTimer) clearTimeout(this._previewTimer);
    this._previewTimer = setTimeout(() => this._renderPreview(), 200);
  }

  private _renderPreview(): void {
    const page = this._selected;
    const previewEl = this.shadowRoot!.querySelector<HTMLElement>("#page-preview");
    if (!previewEl || !page) return;

    const titleHtml = `<h1 class="heading-02">${page.title || "Untitled"}</h1>`;
    const styleTag = page.styles ? `<style>#page-preview { ${page.styles} }</style>` : "";

    const body = pageMd.render(page.content);
    previewEl.innerHTML = `${styleTag}<article>${titleHtml}<div class="post-content mt-4">${body}</div></article>`;
  }

  private _setupScrollSync(): void {
    if (this._scrollSyncSetup) return;
    const textareaWrap = this._textareaWrapRef.value;
    const previewWrap = this._previewWrapRef.value;
    if (textareaWrap && previewWrap) {
      setupScrollSync(textareaWrap, previewWrap);
      this._scrollSyncSetup = true;
    }
  }

  protected updated(changed: Map<string, unknown>): void {
    if (changed.has("_showPreview") && this._showPreview) {
      this._scrollSyncSetup = false;
      requestAnimationFrame(() => {
        this._renderPreview();
        this._setupScrollSync();
      });
    }
    if (changed.has("_selectedSlug")) {
      this._scrollSyncSetup = false;
      if (this._showPreview) {
        requestAnimationFrame(() => {
          this._renderPreview();
          this._setupScrollSync();
        });
      }
    }
  }

  // ── Styles (matches editor layout) ──

  static styles = [unsafeCSS(POST_CONTENT_SHADOW_CSS), unsafeCSS(cssText)];

  // ── Render ──

  render() {
    if (!this._ready) return html`<loading-bounce></loading-bounce>`;

    const page = this._selected;

    return html`
      <ui-side-panel-menu>
        <span slot="header" style="display:flex;align-items:center;gap:8px;">
          <ui-button
            action="secondary"
            emphasis="minimal"
            size="s"
            @click=${() => {
              window.location.href = "/admin";
            }}
          >
            <ui-icon name="chevron_left" size="s" slot="icon-start"></ui-icon>
            Admin
          </ui-button>
          <span style="font-size:13px;font-weight:600;">Pages</span>
        </span>
        <ui-side-panel-menu-section>
          <span style="display:flex;align-items:center;justify-content:space-between;width:100%;">
            Pages
            <ui-button
              action="primary"
              emphasis="minimal"
              size="s"
              icon="icon-only"
              aria-label="New Page"
              @click=${() => this._createPage()}
              ><ui-icon name="add" size="s" slot="icon-start"></ui-icon
            ></ui-button>
          </span>
        </ui-side-panel-menu-section>
        ${this._pages.map(
          (p) => html`
            <ui-side-panel-menu-item
              value=${p.slug}
              ?selected=${p.slug === this._selectedSlug}
              @click=${() => {
                if (this._autoSaveTimer) {
                  clearTimeout(this._autoSaveTimer);
                  this._autoSaveTimer = null;
                }
                this._selectedSlug = p.slug;
                this._originalSlug = p.slug;
                setPagesSelectedSlug(p.slug);
              }}
            >
              <span style="display:flex;flex-direction:column;gap:2px;overflow:hidden;">
                <span style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${p.title || "Untitled"}</span>
                <span
                  style="font-size:11px;color:var(--fd-text-secondary,#71717a);display:flex;align-items:center;gap:6px;"
                >
                  /${p.slug}
                  <ui-badge size="xs" status=${p.status === "published" ? "success" : "warning"}>${p.status}</ui-badge>
                </span>
              </span>
              <ui-button
                slot="actions"
                action="destructive"
                emphasis="minimal"
                size="s"
                icon="icon-only"
                style="flex-shrink:0;opacity:0;transition:opacity 0.15s;"
                @click=${(e: Event) => {
                  e.stopPropagation();
                  this._deletePage(p);
                }}
              >
                <ui-icon name="delete" size="s" slot="icon-start"></ui-icon>
              </ui-button>
            </ui-side-panel-menu-item>
          `,
        )}
      </ui-side-panel-menu>
      <div class="admin-main">
        ${page ? this._renderEditor(page) : html`<div class="empty-state">Select a page to edit</div>`}
      </div>
    `;
  }

  private _renderEditor(page: Page) {
    return html`
      <div class="admin-form">
        <div class="admin-form-row" style="flex-direction:row;gap:8px;">
          <div class="admin-form-row" style="flex:0 0 200px;">
            <ui-input
              id="page-slug"
              placeholder="slug"
              size="m"
              .value=${page.slug}
              @input=${(e: Event) => {
                page.slug = (e.target as HTMLInputElement).value;
                this._onInput();
              }}
            >
              <ui-label slot="label" size="m">Slug (URL path)</ui-label>
            </ui-input>
          </div>
          <div class="admin-form-row" style="flex:1;min-width:0;">
            <ui-input
              id="page-title"
              placeholder="Page title"
              size="m"
              .value=${page.title}
              @input=${(e: Event) => {
                page.title = (e.target as HTMLInputElement).value;
                this._onInput();
              }}
            >
              <ui-label slot="label" size="m">Title</ui-label>
            </ui-input>
          </div>
        </div>
        <div class="admin-form-row">
          <ui-input
            id="page-description"
            placeholder="Short description for SEO"
            size="m"
            .value=${page.description}
            @input=${(e: Event) => {
              page.description = (e.target as HTMLInputElement).value;
              this._onInput();
            }}
          >
            <ui-label slot="label" size="m">Description</ui-label>
          </ui-input>
        </div>
      </div>
      <div class="admin-toolbar">
        <ui-button
          action="secondary"
          size="s"
          @click=${() => {
            this._showPreview = !this._showPreview;
          }}
        >
          <ui-icon name=${this._showPreview ? "visibility_off" : "visibility"} size="s" slot="icon-start"></ui-icon>
          ${this._showPreview ? "Hide Preview" : "Preview"}
        </ui-button>
        <ui-button
          action=${page.status === "published" ? "secondary" : "primary"}
          emphasis="subtle"
          size="s"
          @click=${() => this._togglePublish(page)}
          >${page.status === "published" ? "Unpublish" : "Publish"}</ui-button
        >
        <ui-button action="destructive" emphasis="subtle" size="s" @click=${() => this._deletePage(page)}
          >Delete</ui-button
        >
        <span class="spacer"></span>
        <ui-button action="primary" size="s" status=${this._saveStatus} @click=${() => this._save()}>Save</ui-button>
      </div>
      <div class="admin-split">
        <ui-scrollbar ${ref(this._textareaWrapRef)} emphasis="minimal" class="admin-textarea-wrap">
          <ui-accordion-item size="s" emphasis="subtle" style="--ui-acc-content-padding:0;padding:0 16px;">
            <span slot="label">Page Styles (CSS)</span>
            <textarea
              id="page-styles"
              class="styles-textarea"
              .value=${page.styles}
              @input=${(e: Event) => {
                page.styles = (e.target as HTMLTextAreaElement).value;
                this._onInput();
              }}
            ></textarea>
          </ui-accordion-item>
          <textarea
            id="page-content"
            ${ref((el) => el && fitTextareaToContent(el as HTMLTextAreaElement))}
            .value=${page.content}
            @input=${(e: Event) => {
              page.content = (e.target as HTMLTextAreaElement).value;
              this._onInput();
            }}
          ></textarea>
          <div class="admin-textarea-spacer"></div>
        </ui-scrollbar>
        ${
          this._showPreview
            ? html`<ui-scrollbar ${ref(this._previewWrapRef)} emphasis="minimal"
                ><div id="page-preview" class="admin-preview"></div
              ></ui-scrollbar>`
            : nothing
        }
      </div>
    `;
  }
}
