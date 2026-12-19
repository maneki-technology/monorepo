/**
 * <editor-project-form> — title, description, tech, links, image and pin of the open project.
 * editor-page owns the values; each edit is reported as a `project-change` event, and the
 * image buttons as `image-upload` and `image-gallery`.
 */

import { LitElement, css, html } from "lit";
import { customElement, property } from "lit/decorators.js";
import { addTagOnEnter, formStyles } from "./form-styles.js";

import "@maneki/ui-components/components/ui-input.js";
import "@maneki/ui-components/components/ui-label.js";
import "@maneki/ui-components/components/ui-textarea.js";
import "@maneki/ui-components/components/ui-tag.js";
import "@maneki/ui-components/components/ui-checkbox-item.js";
import "@maneki/ui-components/components/ui-image.js";
import "@maneki/ui-components/components/ui-button.js";
import "@maneki/ui-components/components/ui-icon.js";

export type ProjectFields = {
  projectTitle: string;
  projectDescription: string;
  projectTech: string[];
  projectUrl: string;
  projectRepo: string;
  projectImage: string;
  projectPinned: boolean;
};

@customElement("editor-project-form")
export class EditorProjectForm extends LitElement {
  @property({ attribute: false }) projectTitle = "";
  @property({ attribute: false }) projectDescription = "";
  @property({ attribute: false }) projectTech: string[] = [];
  @property({ attribute: false }) projectUrl = "";
  @property({ attribute: false }) projectRepo = "";
  @property({ attribute: false }) projectImage = "";
  @property({ attribute: false }) projectPinned = false;

  static styles = [
    formStyles,
    css`
      .project-image-thumb {
        position: relative;
        display: inline-flex;
        flex-direction: column;
        width: 200px;
      }
      .project-image-overlay {
        position: absolute;
        top: 0;
        left: 0;
        width: 100%;
        height: 100%;
        display: flex;
        align-items: center;
        justify-content: center;
        gap: var(--fd-space-1-5);
        padding: var(--fd-space-0-5);
        background: rgba(0, 0, 0, 0.5);
        border-radius: 0;
        opacity: 0;
        transition: opacity 0.15s ease;
        z-index: 1;
        box-sizing: border-box;
      }
      .project-image-thumb:hover .project-image-overlay {
        opacity: 1;
      }
    `,
  ];

  private _change(fields: Partial<ProjectFields>): void {
    this.dispatchEvent(new CustomEvent<Partial<ProjectFields>>("project-change", { detail: fields }));
  }

  private _value(e: Event): string {
    return (e.target as HTMLInputElement).value ?? "";
  }

  private _imageAction(name: "image-upload" | "image-gallery"): void {
    this.dispatchEvent(new CustomEvent(name));
  }

  private _renderImage() {
    if (!this.projectImage) {
      return html`
        <div style="display:flex;gap:8px;">
          <ui-button action="secondary" emphasis="subtle" size="s" @click=${() => this._imageAction("image-upload")}
            >Upload</ui-button
          >
          <ui-button action="secondary" emphasis="subtle" size="s" @click=${() => this._imageAction("image-gallery")}
            >Gallery</ui-button
          >
        </div>
      `;
    }
    return html`
      <div class="project-image-thumb">
        <ui-image
          src=${this.projectImage}
          style="width:200px;--ui-image-height:120px;--ui-image-bg:var(--fd-surface-secondary);--ui-image-fit:cover;border-radius:var(--fd-radius-sm);"
        >
          <span slot="caption">${this.projectImage.split("/").pop() ?? this.projectImage}</span>
        </ui-image>
        <div class="project-image-overlay">
          <ui-button
            action="contrast"
            emphasis="minimal"
            size="m"
            icon="icon-only"
            aria-label="Upload"
            @click=${() => this._imageAction("image-upload")}
            ><ui-icon name="upload" size="m" slot="icon-start"></ui-icon
          ></ui-button>
          <ui-button
            action="contrast"
            emphasis="minimal"
            size="m"
            icon="icon-only"
            aria-label="Gallery"
            @click=${() => this._imageAction("image-gallery")}
            ><ui-icon name="grid_view" size="m" slot="icon-start"></ui-icon
          ></ui-button>
          <ui-button
            action="destructive"
            emphasis="minimal"
            size="m"
            icon="icon-only"
            aria-label="Remove"
            @click=${() => this._change({ projectImage: "" })}
            ><ui-icon name="delete" size="m" slot="icon-start"></ui-icon
          ></ui-button>
        </div>
      </div>
    `;
  }

  render() {
    return html`
      <div class="admin-form">
        <div class="admin-form-row">
          <ui-input
            id="admin-project-title"
            placeholder="Project title"
            size="m"
            .value=${this.projectTitle}
            @input=${(e: Event) => this._change({ projectTitle: this._value(e) })}
            ><ui-label slot="label" size="m">Title</ui-label></ui-input
          >
        </div>
        <div class="admin-form-row">
          <ui-textarea
            id="admin-project-description"
            placeholder="Short project description"
            size="m"
            rows="2"
            .value=${this.projectDescription}
            @input=${(e: Event) => this._change({ projectDescription: this._value(e) })}
            ><ui-label slot="label" size="m">Description</ui-label></ui-textarea
          >
        </div>
        <div class="admin-form-row-group">
          <div class="admin-form-row">
            <ui-input
              id="admin-project-tech-input"
              placeholder="Add tech + Enter"
              size="m"
              @keydown=${(e: KeyboardEvent) => {
                const projectTech = addTagOnEnter(e, this.projectTech);
                if (projectTech) this._change({ projectTech });
              }}
            >
              <ui-label slot="label" size="m">Tech Stack</ui-label>
              <span slot="leading" class="tag-list"
                >${this.projectTech.map(
                  (tag) => html`
                    <ui-tag
                      size="s"
                      emphasis="subtle"
                      dismissible
                      @dismiss=${() => this._change({ projectTech: this.projectTech.filter((t) => t !== tag) })}
                      >${tag}</ui-tag
                    >
                  `,
                )}</span
              >
            </ui-input>
          </div>
          <div class="admin-form-row" style="justify-content:flex-start;">
            <ui-label size="m">📌 Pin to homepage</ui-label>
            <ui-checkbox-item
              id="admin-project-pinned"
              size="l"
              ?checked=${this.projectPinned}
              @change=${(e: Event) =>
                this._change({ projectPinned: (e.target as HTMLElement).hasAttribute("checked") })}
            ></ui-checkbox-item>
          </div>
        </div>
        <div class="admin-form-row-group">
          <div class="admin-form-row">
            <ui-input
              id="admin-project-url"
              placeholder="https://..."
              size="m"
              .value=${this.projectUrl}
              @input=${(e: Event) => this._change({ projectUrl: this._value(e) })}
              ><ui-label slot="label" size="m">URL</ui-label></ui-input
            >
          </div>
          <div class="admin-form-row">
            <ui-input
              id="admin-project-repo"
              placeholder="https://github.com/..."
              size="m"
              .value=${this.projectRepo}
              @input=${(e: Event) => this._change({ projectRepo: this._value(e) })}
              ><ui-label slot="label" size="m">Repo</ui-label></ui-input
            >
          </div>
        </div>
        <div class="admin-form-row">
          <ui-label size="m">Image</ui-label>
          <div class="project-image-wrapper">${this._renderImage()}</div>
        </div>
      </div>
    `;
  }
}
