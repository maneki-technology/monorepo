import { LitElement, html, nothing, unsafeCSS } from "lit";
import { customElement, state as litState } from "lit/decorators.js";
import { createRef, ref, type Ref } from "lit/directives/ref.js";
import { POST_CONTENT_SHADOW_CSS } from "../../lib/post-content-css.js";
import editorPageCss from "./editor-page.css?inline";
import type { Post, Project } from "./types.js";
import { state, setState, hasUnpublishedChanges, itemStatus, updatePosts, updateProjects } from "./state.js";
import { renderStatusBadge } from "./status-badge.js";
import { api } from "../../lib/api.js";
import {
  fetchPosts,
  fetchProjects,
  loadUIState,
  setEditorPage,
  saveUIState,
  saveCurrent,
  saveCurrentProject,
  loadPostIntoEditor,
  loadProjectIntoEditor,
  exportAsMarkdown,
} from "./api.js";
import { renderPreview, triggerPreview, getMd, wrapCodeBlocks } from "./preview.js";
import { wrapSelection, insertAtCursor } from "./toolbar.js";
import { uploadFile, optimizeImage } from "./upload.js";
import "./gallery.js";
import "./review-panel.js";
import "./brainstorm-panel.js";
import { setupContextMenu } from "./context-menu.js";
import { setupScrollSync } from "./scroll-sync.js";
import { setupUndoStack } from "./undo.js";
import "./project-preview.js";
import { publishCurrent, unpublishCurrent } from "./publish.js";
import "./delete-modal.js";
import "./post-form.js";
import "./project-form.js";
import type { PostFields } from "./post-form.js";
import type { ProjectFields } from "./project-form.js";
import { setSidebarRoot } from "./sidebar.js";
import { EditorStoreController } from "./editor-store.js";
import { fitTextareaToContent } from "../../lib/textarea-fit.js";

import "@maneki/ui-components/components/ui-toolbar.js";
import "@maneki/ui-components/components/ui-toolbar-separator.js";
import "@maneki/ui-components/components/ui-button-group.js";
import "@maneki/ui-components/components/ui-tag.js";
import "@maneki/ui-components/components/ui-badge.js";
import "@maneki/ui-components/components/ui-tab-group.js";
import "@maneki/ui-components/components/ui-tab-item.js";
import "@maneki/ui-components/components/ui-scrollbar.js";
import "@maneki/ui-components/components/ui-input.js";
import "@maneki/ui-components/components/ui-label.js";
import "@maneki/ui-components/components/ui-textarea.js";
import "@maneki/ui-components/components/ui-datetime-picker.js";
import "@maneki/ui-components/components/ui-button.js";
import "@maneki/ui-components/components/ui-modal.js";
import "@maneki/ui-components/components/ui-side-panel-menu.js";
import "@maneki/ui-components/components/ui-side-panel-menu-item.js";
import "@maneki/ui-components/components/ui-side-panel-menu-section.js";
import "@maneki/ui-components/components/ui-icon.js";
import "@maneki/ui-components/components/ui-dropdown-split.js";
import "@maneki/ui-components/components/ui-dropdown-item.js";
import "@maneki/ui-components/components/ui-checkbox-item.js";
import "@maneki/ui-components/components/ui-image.js";
import "@maneki/ui-components/components/ui-link.js";

@customElement("editor-page")
export class EditorPage extends LitElement {
  private store = new EditorStoreController(this);

  // ─── Element refs ──────────────────────────────────────────────────────────
  private _textareaRef: Ref<HTMLTextAreaElement> = createRef();

  private _galleryRef: Ref<
    HTMLElement & { show(cb?: (url: string, name: string) => void): void; hide(): void; toggle(): void }
  > = createRef();
  private _deleteModalRef: Ref<HTMLElement & { show(): void }> = createRef();
  private _previewRef: Ref<HTMLElement> = createRef();
  private _previewFullRef: Ref<HTMLElement> = createRef();
  private _previewOverlayRef: Ref<HTMLElement> = createRef();
  private _sidebarRef: Ref<HTMLElement> = createRef();
  private _textareaWrapRef: Ref<HTMLElement> = createRef();
  private _previewWrapRef: Ref<HTMLElement> = createRef();
  private _projectPreviewRef: Ref<HTMLElement & { show(): void; hide(): void }> = createRef();
  private _reviewPanelRef: Ref<HTMLElement & { show(): void; hide(): void; toggle(): void }> = createRef();
  private _brainstormPanelRef: Ref<HTMLElement & { show(): void; hide(): void; toggle(): void }> = createRef();

  // ─── Post form fields (reactive) ─────────────────────────────────────────
  @litState() postTitle = "";
  @litState() postDate = new Date().toISOString().split("T")[0];
  @litState() postTags: string[] = [];
  @litState() postExcerpt = "";
  postContent = "";
  @litState() private _fullscreenPreviewOpen = false;

  // ─── Project form fields (reactive) ──────────────────────────────────────
  @litState() projectTitle = "";
  @litState() projectDescription = "";
  @litState() projectTech: string[] = [];
  @litState() projectUrl = "";
  @litState() projectRepo = "";
  @litState() projectImage = "";
  @litState() projectPinned = false;

  // ─── Button status (reactive) ──────────────────────────────────────────
  @litState() private _saveStatus = "none";
  @litState() private _publishStatus = "none";
  @litState() private _shareStatus = "none";
  private _deployPollTimer: ReturnType<typeof setInterval> | null = null;
  private _lastDeployCheck: string | null = null;

  static styles = [unsafeCSS(POST_CONTENT_SHADOW_CSS), unsafeCSS(editorPageCss)];

  // ─── Render ──────────────────────────────────────────────────────────────────

  protected render(): unknown {
    const s = this.store.state;
    return html`
      <div class="admin-layout">
        <ui-side-panel-menu
          id="admin-sidebar"
          style="display:${s.loaded ? "" : "none"}"
          @select=${this._onSidebarSelect}
          @toggle=${() => saveUIState()}
          @new-post=${() => this._onNewPost()}
          @new-project=${() => this._onNewProject()}
        >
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
            <span style="font-size:13px;font-weight:600;">Editor</span>
          </span>
          <editor-sidebar ${ref(this._sidebarRef)}></editor-sidebar>
        </ui-side-panel-menu>
        <div class="admin-main">
          <div class="admin-mobile-title" style="display:${s.loaded ? "" : "none"}">${this._currentTitle()}</div>
          <loading-bounce id="admin-loading" style="display:${s.loaded ? "none" : ""}"></loading-bounce>
          <div id="admin-editor-main" class="admin-editor" style="display:${s.loaded ? "" : "none"}">
            <editor-post-form
              id="admin-post-form"
              style="display:${s.activeTabType === "project" ? "none" : ""}"
              .postTitle=${this.postTitle}
              .postDate=${this.postDate}
              .postTags=${this.postTags}
              .postExcerpt=${this.postExcerpt}
              @post-change=${this._onPostChange}
            ></editor-post-form>
            <editor-project-form
              id="admin-project-form"
              style="display:${s.activeTabType === "project" ? "" : "none"}"
              .projectTitle=${this.projectTitle}
              .projectDescription=${this.projectDescription}
              .projectTech=${this.projectTech}
              .projectUrl=${this.projectUrl}
              .projectRepo=${this.projectRepo}
              .projectImage=${this.projectImage}
              .projectPinned=${this.projectPinned}
              @project-change=${this._onProjectChange}
              @image-upload=${() => this._openImageUpload()}
              @image-gallery=${() => this._openImageGallery()}
            ></editor-project-form>
            <ui-toolbar class="admin-toolbar" aria-label="Editor toolbar" @click=${this._onToolbarAction}>
              <ui-button-group action="secondary">
                <ui-button icon="icon-only" data-action="bold" aria-label="Bold"
                  ><ui-icon name="format_bold" size="s" slot="icon-start"></ui-icon
                ></ui-button>
                <ui-button icon="icon-only" data-action="italic" aria-label="Italic"
                  ><ui-icon name="format_italic" size="s" slot="icon-start"></ui-icon
                ></ui-button>
                <ui-button icon="icon-only" data-action="h2" aria-label="Heading 2"
                  ><ui-icon name="format_h2" size="s" slot="icon-start"></ui-icon
                ></ui-button>
                <ui-button icon="icon-only" data-action="h3" aria-label="Heading 3"
                  ><ui-icon name="format_h3" size="s" slot="icon-start"></ui-icon
                ></ui-button>
              </ui-button-group>
              <ui-toolbar-separator></ui-toolbar-separator>
              <ui-button-group action="secondary">
                <ui-button icon="icon-only" data-action="link" aria-label="Link"
                  ><ui-icon name="link" size="s" slot="icon-start"></ui-icon
                ></ui-button>
                <ui-button icon="icon-only" data-action="code" aria-label="Inline code"
                  ><ui-icon name="code" size="s" slot="icon-start"></ui-icon
                ></ui-button>
                <ui-button icon="icon-only" data-action="codeblock" aria-label="Code block"
                  ><ui-icon name="code_blocks" size="s" slot="icon-start"></ui-icon
                ></ui-button>
                <ui-button icon="icon-only" data-action="image" aria-label="Image"
                  ><ui-icon name="image" size="s" slot="icon-start"></ui-icon
                ></ui-button>
                <ui-button
                  icon="icon-only"
                  id="admin-gallery-btn"
                  aria-label="Image gallery"
                  @click=${() => this._galleryRef.value?.toggle()}
                  ><ui-icon name="grid_view" size="s" slot="icon-start"></ui-icon
                ></ui-button>
              </ui-button-group>
              <ui-toolbar-separator></ui-toolbar-separator>
              <ui-button-group action="secondary">
                <ui-button icon="icon-only" data-action="ul" aria-label="Bullet list"
                  ><ui-icon name="format_list_bulleted" size="s" slot="icon-start"></ui-icon
                ></ui-button>
                <ui-button icon="icon-only" data-action="ol" aria-label="Numbered list"
                  ><ui-icon name="format_list_numbered" size="s" slot="icon-start"></ui-icon
                ></ui-button>
                <ui-button icon="icon-only" data-action="quote" aria-label="Quote"
                  ><ui-icon name="format_quote" size="s" slot="icon-start"></ui-icon
                ></ui-button>
              </ui-button-group>
              <span style="flex:1"></span>
              ${this._renderDocStatus()}
              <ui-button-group action="secondary">
                ${
                  s.activeTabType !== "project"
                    ? html`
                        <ui-button
                          id="admin-brainstorm-btn"
                          emphasis="subtle"
                          size="s"
                          icon="icon-only"
                          aria-label="Brainstorm"
                          @click=${() => this._brainstormPanelRef.value?.toggle()}
                          ><ui-icon name="psychology" size="s" slot="icon-start"></ui-icon
                        ></ui-button>
                        <ui-button
                          id="admin-review-btn"
                          emphasis="subtle"
                          size="s"
                          icon="icon-only"
                          aria-label="Review"
                          @click=${() => this._reviewPanelRef.value?.toggle()}
                          ><ui-icon name="auto_awesome" size="s" slot="icon-start"></ui-icon
                        ></ui-button>
                      `
                    : nothing
                }
                <ui-button
                  id="admin-preview-btn"
                  emphasis="subtle"
                  size="s"
                  icon="icon-only"
                  aria-label="Preview"
                  @click=${this._openFullscreenPreview}
                  ><ui-icon name="visibility" size="s" slot="icon-start"></ui-icon
                ></ui-button>
                <ui-button
                  id="admin-portfolio-btn"
                  emphasis="subtle"
                  size="s"
                  icon="icon-only"
                  aria-label="Portfolio preview"
                  style="display:${s.activeTabType === "project" ? "" : "none"}"
                  @click=${() => this._projectPreviewRef.value?.show()}
                  ><ui-icon name="work" size="s" slot="icon-start"></ui-icon
                ></ui-button>
              </ui-button-group>
              <ui-button-group action="primary">
                <ui-button
                  id="admin-share-btn"
                  action="secondary"
                  size="s"
                  icon="icon-only"
                  aria-label="Share"
                  status=${this._shareStatus}
                  ?disabled=${!this._canShare}
                  @click=${this._onShare}
                  ><ui-icon name="share" size="s" slot="icon-start"></ui-icon
                ></ui-button>
                <ui-button
                  id="admin-save-btn"
                  size="s"
                  icon="icon-only"
                  aria-label="Save"
                  status=${this._saveStatus}
                  ?disabled=${s.deployingSlugs.size > 0}
                  @click=${() => this._onSave()}
                  ><ui-icon name="save" size="s" slot="icon-start"></ui-icon
                ></ui-button>
                <ui-button
                  id="admin-publish-btn"
                  size="s"
                  icon="icon-only"
                  aria-label=${this._publishLabel()}
                  title=${this._publishLabel()}
                  status=${this._publishStatus}
                  ?disabled=${s.deployingSlugs.size > 0 || this._nothingToPublish()}
                  @click=${this._onPublishAction}
                  ><ui-icon name="send" size="s" slot="icon-start"></ui-icon
                ></ui-button>
                <ui-button
                  id="admin-unpublish-btn"
                  action="secondary"
                  size="s"
                  icon="icon-only"
                  aria-label="Unpublish"
                  title="Unpublish"
                  style="display:${this._currentItem()?.status === "published" ? "" : "none"}"
                  ?disabled=${s.deployingSlugs.size > 0}
                  @click=${this._onUnpublish}
                  ><ui-icon name="cancel" size="s" slot="icon-start"></ui-icon
                ></ui-button>
                <ui-button
                  id="admin-export-btn"
                  action="secondary"
                  size="s"
                  icon="icon-only"
                  aria-label="Export"
                  @click=${this._onExport}
                  ><ui-icon name="download" size="s" slot="icon-start"></ui-icon
                ></ui-button>
              </ui-button-group>
            </ui-toolbar>
            <div class="admin-split">
              <ui-scrollbar ${ref(this._textareaWrapRef)} emphasis="minimal" class="admin-textarea-wrap">
                <textarea
                  id="admin-content"
                  ${ref(this._textareaRef)}
                  placeholder="Write your post in Markdown..."
                  spellcheck="false"
                  @input=${this._onContentInput}
                  @keydown=${this._onTextareaKeydown}
                  @dragover=${this._onTextareaDragover}
                  @dragleave=${this._onTextareaDragleave}
                  @drop=${this._onTextareaDrop}
                  @paste=${this._onTextareaPaste}
                ></textarea>
                <div class="admin-textarea-spacer"></div>
              </ui-scrollbar>
              <ui-scrollbar ${ref(this._previewWrapRef)} emphasis="minimal" class="admin-preview-wrap"
                ><div id="admin-preview" ${ref(this._previewRef)} class="admin-preview"></div
              ></ui-scrollbar>
            </div>
            <div
              id="admin-preview-overlay"
              ${ref(this._previewOverlayRef)}
              class="admin-preview-overlay"
              style="display:${this._fullscreenPreviewOpen ? "flex" : "none"};"
              @keydown=${this._onOverlayKeydown}
            >
              <div class="admin-preview-overlay-header">
                <span class="heading-05">Preview</span>
                <ui-button
                  id="admin-preview-close"
                  action="secondary"
                  emphasis="subtle"
                  size="s"
                  @click=${this._closeFullscreenPreview}
                  >Close</ui-button
                >
              </div>
              <ui-scrollbar emphasis="minimal">
                <div class="admin-preview-overlay-content">
                  <div
                    id="admin-preview-full"
                    ${ref(this._previewFullRef)}
                    style="max-width:720px;margin:0 auto;padding:48px 24px;"
                  ></div>
                </div>
              </ui-scrollbar>
            </div>
            <editor-gallery
              ${ref(this._galleryRef)}
              .onSelect=${(url: string, name: string) => {
                const ta = this._textareaRef.value;
                if (ta) insertAtCursor(ta, `![${name}](${url})`);
              }}
            ></editor-gallery>
            <editor-review-panel
              ${ref(this._reviewPanelRef)}
              .getPostData=${() => this._getReviewPostData()}
              .slug=${state.currentSlug ?? ""}
              .contentType=${state.activeTabType === "project" ? "project" : "post"}
            ></editor-review-panel>
            <editor-brainstorm-panel
              ${ref(this._brainstormPanelRef)}
              .getPostData=${() => this._getReviewPostData()}
              .slug=${state.currentSlug ?? ""}
              .contentType=${state.activeTabType === "project" ? "project" : "post"}
            ></editor-brainstorm-panel>
            <editor-delete-modal ${ref(this._deleteModalRef)}></editor-delete-modal>
            <editor-project-preview ${ref(this._projectPreviewRef)}></editor-project-preview>
          </div>
        </div>
      </div>
    `;
  }

  // ─── Lifecycle ───────────────────────────────────────────────────────────────

  protected firstUpdated(): void {
    const root = this.shadowRoot!;

    // Set root references for modules that need them
    setEditorPage(this);
    setSidebarRoot(root);

    const textarea = this._textareaRef.value!;

    // Plugins
    setupContextMenu(textarea);
    setupUndoStack(textarea);
    fitTextareaToContent(textarea);

    // Scroll sync between textarea and preview
    const textareaWrap = this._textareaWrapRef.value;
    const previewWrap = this._previewWrapRef.value;
    if (textareaWrap && previewWrap) setupScrollSync(textareaWrap, previewWrap);

    // Default date is set via reactive property, render initial preview
    renderPreview(root, this._previewRef.value);
    // Warn before accidental refresh
    window.addEventListener("beforeunload", (e) => {
      if (
        state.saving ||
        state.dirtySlugs.size > 0 ||
        state.allPosts.some((p) => hasUnpublishedChanges(p)) ||
        state.allProjects.some((p) => hasUnpublishedChanges(p))
      ) {
        e.preventDefault();
      }
    });

    // Listen for deploy-fab success events
    document.addEventListener("deploy-success", () => this._refreshDeployedAt());

    // Poll for external deploys (PR merge, manual trigger) every 30s
    this._deployPollTimer = setInterval(() => this._checkForNewDeploy(), 30_000);

    // Load posts, restore UI state, resume deploy polling
    this._initEditor(root);
  }

  // ─── Init (absorbed from init.ts) ────────────────────────────────────────

  private _initEditor(root: ShadowRoot): void {
    Promise.all([fetchPosts(), fetchProjects(), loadUIState()]).then(async ([posts, projects, uiState]) => {
      setState({ allPosts: posts, allProjects: projects });

      // Restore UI state
      if (uiState) {
        const sidebarEl = root.querySelector("#admin-sidebar") as HTMLElement | null;
        if (uiState.sidebarCollapsed && sidebarEl) {
          sidebarEl.setAttribute("state", "collapsed");
        }

        // Reopen the item that was open last time, or the first post
        const lastProject =
          uiState.activeTabType === "project" ? state.allProjects.find((p) => p.slug === uiState.activeTab) : undefined;
        const lastPost =
          uiState.activeTabType !== "project" ? state.allPosts.find((p) => p.slug === uiState.activeTab) : undefined;
        if (lastProject) loadProjectIntoEditor(lastProject);
        else if (lastPost) loadPostIntoEditor(lastPost);
        else if (state.allPosts.length > 0) loadPostIntoEditor(state.allPosts[0]);
      } else if (state.allPosts.length > 0) {
        loadPostIntoEditor(state.allPosts[0]);
      }

      setState({ loaded: true });

      // Resume polling if there's an active deployment
      try {
        const statusRes = await api.api.deploy.status.$get();
        if (!statusRes.ok) return;
        const deployData = await statusRes.json();
        // Seed last deploy check so the 30s poll doesn't redundantly refetch on first tick
        if ("createdAt" in deployData) this._lastDeployCheck = deployData.createdAt;
        if (deployData.status === "building" || deployData.status === "deploying") {
          setState({ deployingSlugs: new Set([state.currentSlug!]), deployingAction: "publishing" });
          const pollInterval = setInterval(async () => {
            try {
              const r = await api.api.deploy.status.$get();
              if (!r.ok) return;
              const { status: s } = await r.json();
              if (s === "success" || s === "failure") {
                clearInterval(pollInterval);
                setState({ deployingSlugs: new Set(), deployingAction: null });
              }
            } catch {
              clearInterval(pollInterval);
              setState({ deployingSlugs: new Set(), deployingAction: null });
            }
          }, 5000);
        }
      } catch {
        /* ignore */
      }
    });
  }

  // ─── Form event handlers ─────────────────────────────────────────────────

  private _onPostChange(e: CustomEvent<Partial<PostFields>>): void {
    Object.assign(this, e.detail);
    this._scheduleAutoSave();
    if (e.detail.postTags) triggerPreview();
  }

  private _onProjectChange(e: CustomEvent<Partial<ProjectFields>>): void {
    Object.assign(this, e.detail);
    this._scheduleAutoSave();
  }

  private _onContentInput(e: Event): void {
    this.postContent = (e.target as HTMLTextAreaElement).value;
    this._scheduleAutoSave();
    triggerPreview();
  }
  // ─── Toolbar action handler (replaces setupToolbar) ─────────────────────────
  private _onToolbarAction(e: Event): void {
    const btn = (e.target as Element).closest?.("[data-action]") as HTMLElement | null;
    if (!btn) return;
    const ta = this._textareaRef.value;
    if (!ta) return;
    switch (btn.dataset.action) {
      case "bold":
        wrapSelection(ta, "**", "**");
        break;
      case "italic":
        wrapSelection(ta, "*", "*");
        break;
      case "h2":
        wrapSelection(ta, "\n## ", "\n");
        break;
      case "h3":
        wrapSelection(ta, "\n### ", "\n");
        break;
      case "link":
        wrapSelection(ta, "[", "](url)");
        break;
      case "code":
        wrapSelection(ta, "`", "`");
        break;
      case "codeblock":
        wrapSelection(ta, "\n```ts\n", "\n```\n");
        break;
      case "image":
        this._openImageFilePicker();
        break;
      case "ul":
        wrapSelection(ta, "\n- ", "\n");
        break;
      case "ol":
        wrapSelection(ta, "\n1. ", "\n");
        break;
      case "quote":
        wrapSelection(ta, "\n> ", "\n");
        break;
    }
  }

  // ─── Textarea keydown (Tab key + Escape for context menu) ──────────────────
  private _onTextareaKeydown(e: Event): void {
    const ke = e as KeyboardEvent;
    if (ke.key === "Tab") {
      ke.preventDefault();
      const ta = this._textareaRef.value;
      if (ta) insertAtCursor(ta, "  ");
    }
  }
  // ─── Fullscreen preview (absorbed from fullscreen-preview.ts) ──────────────
  private _openFullscreenPreview(): void {
    const overlay = this._previewOverlayRef.value;
    const previewFull = this._previewFullRef.value;
    if (!overlay || !previewFull) return;

    if (state.activeTabType === "project") {
      const title = this.projectTitle;
      const description = this.projectDescription;
      const tech = this.projectTech.join(", ");
      const content = this.postContent;
      const project = state.allProjects.find((p) => p.slug === state.currentSlug);

      getMd().then((mdShiki) => {
        const highlighted = content ? mdShiki.render(content) : "";
        const techBadges = tech
          .split(",")
          .map((t) => t.trim())
          .filter(Boolean)
          .map((t) => `<ui-badge size="s" emphasis="subtle">${t}</ui-badge>`)
          .join("");
        previewFull.innerHTML = `
          <article>
            <a href="/portfolio" class="body-02 text-link" style="text-decoration:none;">← Back to portfolio</a>
            <h1 class="heading-02 mt-3">${title || "Untitled"}</h1>
            <p class="body-01 text-secondary mt-1">${description}</p>
            ${techBadges ? `<div class="tags mt-2">${techBadges}</div>` : ""}
            <div class="row gap-2 mt-2">
              ${project?.url ? `<ui-link size="s" href="${project.url}" external>Live</ui-link>` : ""}
              ${project?.repo ? `<ui-link size="s" href="${project.repo}" external>Source</ui-link>` : ""}
            </div>
            ${project?.image ? `<ui-image src="${project.image}" alt="${title}" style="width:100%;max-height:400px;--ui-image-fit:cover;--ui-image-bg:var(--fd-surface-secondary);border-radius:var(--fd-radius-md);margin-top:var(--fd-space-3);"></ui-image>` : ""}
            ${highlighted ? `<div class="post-content mt-4">${highlighted}</div>` : ""}
          </article>
        `;
        wrapCodeBlocks(previewFull);
        this._fullscreenPreviewOpen = true;
      });
    } else {
      const title = this.postTitle;
      const date = this.postDate;
      const tags = this.postTags.join(", ");
      const content = this.postContent;
      getMd().then((mdShiki) => {
        const highlighted = mdShiki.render(content);
        const tagBadges = tags
          .split(",")
          .map((t) => t.trim())
          .filter(Boolean)
          .map((t) => `<ui-badge size="s" emphasis="subtle">${t}</ui-badge>`)
          .join("");
        const formattedDate = date
          ? new Date(date).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" })
          : "";
        previewFull.innerHTML = `
          <article>
            <a href="/blog" class="body-02 text-link" style="text-decoration:none;">← Back to blog</a>
            <h1 class="heading-02 mt-3">${title || "Untitled"}</h1>
            ${formattedDate ? `<div class="post-meta mt-1">${formattedDate}</div>` : ""}
            ${tagBadges ? `<div class="tags mt-2">${tagBadges}</div>` : ""}
            <div class="post-content mt-4">${highlighted}</div>
          </article>
        `;
        wrapCodeBlocks(previewFull);
        this._fullscreenPreviewOpen = true;
      });
    }
  }

  private _closeFullscreenPreview(): void {
    this._fullscreenPreviewOpen = false;
  }

  private _onOverlayKeydown(e: Event): void {
    if ((e as KeyboardEvent).key === "Escape") this._closeFullscreenPreview();
  }

  // ─── Sidebar event handlers (replaces imperative addEventListener) ────────
  private async _onSidebarSelect(e: Event): Promise<void> {
    const value = (e as CustomEvent).detail?.value as string;
    if (!value) return;
    const isProject = value.startsWith("project:");
    const slug = isProject ? value.slice(8) : value;
    if (slug === state.currentSlug && (state.activeTabType === "project") === isProject) return;
    // Save pending edits first; if that fails, stay so nothing typed is lost
    if (!(await this._flushAutoSave())) return;

    if (isProject) {
      const project = state.allProjects.find((p) => p.slug === slug);
      if (!project) return;
      loadProjectIntoEditor(project);
    } else {
      const post = state.allPosts.find((p) => p.slug === slug);
      if (!post) return;
      loadPostIntoEditor(post);
    }
    saveUIState();
  }

  // ─── Ctrl+S keyboard shortcut (replaces keyboard.ts Ctrl+S handler) ────────
  private _onDocumentKeydown = (e: KeyboardEvent): void => {
    if ((e.metaKey || e.ctrlKey) && e.key === "s") {
      e.preventDefault();
      this._onSave();
    }
  };

  connectedCallback(): void {
    super.connectedCallback();
    document.addEventListener("keydown", this._onDocumentKeydown);
  }

  disconnectedCallback(): void {
    super.disconnectedCallback();
    document.removeEventListener("keydown", this._onDocumentKeydown);
    if (this._deployPollTimer) clearInterval(this._deployPollTimer);
  }
  // ─── Image upload via file picker (replaces upload.ts toolbar button handler) ─
  private _openImageFilePicker(): void {
    const ta = this._textareaRef.value;
    if (!ta) return;
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "image/*";
    input.multiple = true;
    input.addEventListener("change", () => {
      if (!input.files) return;
      for (const file of input.files) {
        uploadFile(file, ta);
      }
    });
    input.click();
  }

  // ─── Textarea drag/drop/paste for image upload (replaces setupImageUpload) ──
  private _onTextareaDragover(e: Event): void {
    e.preventDefault();
    (e.target as HTMLTextAreaElement).classList.add("drag-over");
  }

  private _onTextareaDragleave(e: Event): void {
    (e.target as HTMLTextAreaElement).classList.remove("drag-over");
  }

  private _onTextareaDrop(e: Event): void {
    const de = e as DragEvent;
    de.preventDefault();
    (de.target as HTMLTextAreaElement).classList.remove("drag-over");
    const ta = this._textareaRef.value;
    if (!ta) return;
    const files = de.dataTransfer?.files;
    if (!files) return;
    for (const file of files) {
      if (file.type.startsWith("image/")) uploadFile(file, ta);
    }
  }

  private _onTextareaPaste(e: Event): void {
    const ce = e as ClipboardEvent;
    const items = ce.clipboardData?.items;
    if (!items) return;
    const ta = this._textareaRef.value;
    if (!ta) return;
    for (const item of items) {
      if (item.type.startsWith("image/")) {
        ce.preventDefault();
        const file = item.getAsFile();
        if (file) uploadFile(file, ta);
        return;
      }
    }
  }

  // ─── Publish/unpublish/export (replaces setupPublish) ─────────────────────
  private async _onPublishAction(): Promise<void> {
    this._publishStatus = "loading";
    const result = await publishCurrent();
    this._publishStatus = result;
    setTimeout(
      () => {
        this._publishStatus = "none";
      },
      result === "success" ? 1500 : 2000,
    );
  }

  private async _onUnpublish(): Promise<void> {
    this._publishStatus = "loading";
    const result = await unpublishCurrent();
    this._publishStatus = result;
    setTimeout(
      () => {
        this._publishStatus = "none";
      },
      result === "success" ? 1500 : 2000,
    );
  }
  private _onExport(): void {
    exportAsMarkdown();
  }

  private get _canShare(): boolean {
    const slug = state.currentSlug;
    if (!slug) return false;
    if (state.activeTabType === "project") {
      return !!state.allProjects.find((p) => p.slug === slug)?.deployedAt;
    }
    const post = state.allPosts.find((p) => p.slug === slug);
    return !!post?.deployedAt && (post.status !== "draft" || !!post.previewToken);
  }

  private async _onShare(): Promise<void> {
    const slug = state.currentSlug;
    if (!slug) return;
    const isProject = state.activeTabType === "project";
    const item = isProject
      ? state.allProjects.find((p) => p.slug === slug)
      : state.allPosts.find((p) => p.slug === slug);
    const status = item?.status;
    let path: string;
    if (isProject) {
      path = `/project/${slug}`;
    } else if (status === "draft") {
      path = `/preview/${(item as Post).previewToken}`;
    } else {
      path = `/post/${slug}`;
    }
    const url = `${location.origin}${path}`;

    if (navigator.share) {
      try {
        await navigator.share({ url, title: item?.title });
        return;
      } catch {
        /* user cancelled or not supported */
      }
    }
    await navigator.clipboard.writeText(url);
    this._shareStatus = "success";
    setTimeout(() => {
      this._shareStatus = "none";
    }, 1500);
  }

  private async _refreshDeployedAt(): Promise<void> {
    const [posts, projects] = await Promise.all([fetchPosts(), fetchProjects()]);
    const postDeploys = new Map(posts.map((p) => [p.slug, p.deployedAt]));
    const projectDeploys = new Map(projects.map((p) => [p.slug, p.deployedAt]));
    updatePosts(postDeploys.keys(), (p) => ({ deployedAt: postDeploys.get(p.slug) ?? null }));
    updateProjects(projectDeploys.keys(), (p) => ({ deployedAt: projectDeploys.get(p.slug) ?? null }));
  }

  private async _checkForNewDeploy(): Promise<void> {
    try {
      const res = await api.api.deploy.status.$get();
      if (!res.ok) return;
      const data = await res.json();
      if (data.status === "success" && "createdAt" in data && data.createdAt !== this._lastDeployCheck) {
        this._lastDeployCheck = data.createdAt;
        await this._refreshDeployedAt();
      }
    } catch {
      /* ignore */
    }
  }

  // ─── Auto-save ─────────────────────────────────────────────────────────

  private _autoSaveTimer: ReturnType<typeof setTimeout> | null = null;

  private _scheduleAutoSave(): void {
    // Only the first keystroke after a save changes dirtySlugs, so typing does not re-render the sidebar
    if (state.currentSlug && !state.dirtySlugs.has(state.currentSlug)) {
      setState({ dirtySlugs: new Set(state.dirtySlugs).add(state.currentSlug) });
    }
    if (this._autoSaveTimer) clearTimeout(this._autoSaveTimer);
    this._autoSaveTimer = setTimeout(() => {
      this._autoSaveTimer = null;
      if (this._hasSomethingToSave()) this._doSave(false);
    }, 2000);
  }

  private _hasSomethingToSave(): boolean {
    if (state.activeTabType === "project") return !!state.currentSlug;
    return !!state.currentSlug || !!this.postContent.trim();
  }

  /** Saves edits still waiting for auto-save before another item opens. Returns false if that save failed. */
  private async _flushAutoSave(): Promise<boolean> {
    if (!this._autoSaveTimer) return true;
    clearTimeout(this._autoSaveTimer);
    this._autoSaveTimer = null;
    if (!this._hasSomethingToSave()) return true;
    await this._waitForSave();
    return (await this._doSave(false)) === "success";
  }

  private _currentItem(): Post | Project | undefined {
    const s = this.store.state;
    if (!s.currentSlug) return undefined;
    const list: (Post | Project)[] = s.activeTabType === "project" ? s.allProjects : s.allPosts;
    return list.find((item) => item.slug === s.currentSlug);
  }

  /** Live and nothing new in the form or in saved edits: publishing again would change nothing. */
  private _nothingToPublish(): boolean {
    const item = this._currentItem();
    return !!item && itemStatus(item) === "live" && !this.store.state.dirtySlugs.has(item.slug);
  }

  private _publishLabel(): string {
    const item = this._currentItem();
    if (!item || item.status !== "published") return "Publish";
    return this._nothingToPublish() ? "Already live" : "Publish edits";
  }

  /** The open item's status, plus a save note while edits are not saved yet. */
  private _renderDocStatus(): unknown {
    const item = this._currentItem();
    if (!item) return nothing;
    const dirty = this.store.state.dirtySlugs.has(item.slug);
    const saveNote = this._saveStatus === "loading" ? "Saving…" : dirty ? "Unsaved" : "";
    const note = saveNote ? html`<span class="admin-save-note">${saveNote}</span>` : nothing;
    return html`<span class="admin-doc-status">${renderStatusBadge(item)}${note}</span>`;
  }

  private _currentTitle(): string {
    const s = this.store.state;
    const title = s.activeTabType === "project" ? this.projectTitle : this.postTitle;
    return s.currentSlug ? title || "Untitled" : "";
  }

  // ─── Public API (called by api.ts) ───────────────────────────────────────

  loadPost(post: Post): void {
    this.postTitle = post.title;
    this.postDate = post.date;
    this.postTags = post.tags
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean);
    this.postExcerpt = post.excerpt;
    this.postContent = post.content;
    const ta = this._textareaRef.value;
    if (ta) ta.value = post.content;
    renderPreview(this.shadowRoot!, this._previewRef.value);
  }

  getPostData(): Omit<
    Post,
    "slug" | "updatedAt" | "publishedAt" | "persisted" | "publishedSnapshot" | "deployedAt" | "previewToken"
  > {
    return {
      title: this.postTitle,
      date: this.postDate,
      tags: this.postTags.join(", "),
      excerpt: this.postExcerpt,
      content: this.postContent,
      status: state.allPosts.find((p) => p.slug === state.currentSlug)?.status ?? "draft",
    };
  }

  clearPost(): void {
    this.postTitle = "";
    this.postDate = new Date().toISOString().split("T")[0];
    this.postTags = [];
    this.postExcerpt = "";
    this.postContent = "";
    const ta = this._textareaRef.value;
    if (ta) ta.value = "";
    renderPreview(this.shadowRoot!, this._previewRef.value);
  }

  loadProject(project: Project): void {
    this.projectTitle = project.title;
    this.projectDescription = project.description;
    this.projectTech = project.tech
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean);
    this.projectUrl = project.url;
    this.projectRepo = project.repo;
    this.projectImage = project.image;
    this.projectPinned = project.pinned;
    this.postContent = project.content;
    const ta = this._textareaRef.value;
    if (ta) ta.value = project.content;
    renderPreview(this.shadowRoot!, this._previewRef.value);
  }

  getProjectData(): Omit<
    Project,
    "slug" | "updatedAt" | "publishedAt" | "persisted" | "publishedSnapshot" | "deployedAt"
  > {
    return {
      title: this.projectTitle,
      description: this.projectDescription,
      content: this.postContent,
      tech: this.projectTech.join(", "),
      url: this.projectUrl,
      repo: this.projectRepo,
      image: this.projectImage,
      pinned: this.projectPinned,
      sortOrder: 0,
      status: state.allProjects.find((p) => p.slug === state.currentSlug)?.status ?? "draft",
    };
  }

  /** Get current post/project data for the review panel */
  private _getReviewPostData(): { title: string; content: string; excerpt: string; tags: string } {
    if (state.activeTabType === "project") {
      return {
        title: this.projectTitle,
        content: this.postContent,
        excerpt: this.projectDescription,
        tags: this.projectTech.join(", "),
      };
    }
    return {
      title: this.postTitle,
      content: this.postContent,
      excerpt: this.postExcerpt,
      tags: this.postTags.join(", "),
    };
  }

  clearProject(): void {
    this.projectTitle = "";
    this.projectDescription = "";
    this.projectTech = [];
    this.projectUrl = "";
    this.projectRepo = "";
    this.projectImage = "";
    this.projectPinned = false;
    this.postContent = "";
    const ta = this._textareaRef.value;
    if (ta) ta.value = "";
  }

  // ─── Event handlers ──────────────────────────────────────────────────────────

  private async _onNewPost(): Promise<void> {
    if (!(await this._flushAutoSave())) return;
    const post: Post = {
      slug: `draft-${Date.now().toString(36)}`,
      title: "",
      date: new Date().toISOString().split("T")[0],
      tags: "",
      excerpt: "",
      content: "",
      status: "draft",
      updatedAt: new Date().toISOString(),
      publishedAt: null,
      persisted: false,
      publishedSnapshot: null,
      deployedAt: null,
      previewToken: null,
    };
    setState({ allPosts: [post, ...state.allPosts] });
    loadPostIntoEditor(post);
    this._scheduleAutoSave();
  }

  private async _onNewProject(): Promise<void> {
    if (!(await this._flushAutoSave())) return;
    const project: Project = {
      slug: `project-${Date.now().toString(36)}`,
      title: "",
      description: "",
      content: "",
      tech: "",
      url: "",
      repo: "",
      image: "",
      pinned: false,
      sortOrder: 0,
      status: "draft",
      updatedAt: new Date().toISOString(),
      publishedAt: null,
      persisted: false,
      publishedSnapshot: null,
      deployedAt: null,
    };
    setState({ allProjects: [project, ...state.allProjects] });
    loadProjectIntoEditor(project);
    this._scheduleAutoSave();
  }

  private async _onSave(): Promise<void> {
    await this._waitForSave();
    this._doSave(true);
  }

  private _waitForSave(): Promise<void> {
    if (!state.saving) return Promise.resolve();
    return new Promise<void>((resolve) => {
      const check = setInterval(() => {
        if (!state.saving) {
          clearInterval(check);
          resolve();
        }
      }, 100);
    });
  }

  private async _doSave(forceApi: boolean): Promise<"success" | "error"> {
    this._saveStatus = "loading";
    const result = state.activeTabType === "project" ? await saveCurrentProject(forceApi) : await saveCurrent(forceApi);
    this._saveStatus = result;
    setTimeout(
      () => {
        this._saveStatus = "none";
      },
      result === "success" ? 1500 : 2000,
    );
    return result;
  }

  // ─── Project image helpers ───────────────────────────────────────────────────

  private _openImageUpload(): void {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "image/*";
    input.onchange = async () => {
      if (!input.files?.length) return;
      const formData = new FormData();
      formData.append("file", await optimizeImage(input.files[0]));
      try {
        const res = await fetch("/api/images", { method: "POST", body: formData });
        if (!res.ok) return;
        const data = (await res.json()) as { url: string };
        this.projectImage = data.url;
        this._scheduleAutoSave();
      } catch {
        /* ignore */
      }
    };
    input.click();
  }

  private _openImageGallery(): void {
    this._galleryRef.value?.show((url) => {
      this.projectImage = url;
      this._scheduleAutoSave();
    });
  }
}
