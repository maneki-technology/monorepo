/**
 * <editor-post-form> — title, date, tags and excerpt of the open post.
 * editor-page owns the values; each edit is reported as a `post-change` event.
 */

import { LitElement, html } from "lit";
import { customElement, property } from "lit/decorators.js";
import { addTagOnEnter, formStyles } from "./form-styles.js";

import "@maneki/ui-components/components/ui-input.js";
import "@maneki/ui-components/components/ui-label.js";
import "@maneki/ui-components/components/ui-textarea.js";
import "@maneki/ui-components/components/ui-datetime-picker.js";
import "@maneki/ui-components/components/ui-tag.js";

export type PostFields = { postTitle: string; postDate: string; postTags: string[]; postExcerpt: string };

@customElement("editor-post-form")
export class EditorPostForm extends LitElement {
  @property({ attribute: false }) postTitle = "";
  @property({ attribute: false }) postDate = "";
  @property({ attribute: false }) postTags: string[] = [];
  @property({ attribute: false }) postExcerpt = "";

  static styles = formStyles;

  private _change(fields: Partial<PostFields>): void {
    this.dispatchEvent(new CustomEvent<Partial<PostFields>>("post-change", { detail: fields }));
  }

  private _value(e: Event): string {
    return (e.target as HTMLInputElement).value ?? "";
  }

  render() {
    return html`
      <div class="admin-form">
        <div class="admin-form-row">
          <ui-input
            id="admin-title"
            placeholder="Post title"
            size="m"
            .value=${this.postTitle}
            @input=${(e: Event) => this._change({ postTitle: this._value(e) })}
            ><ui-label slot="label" size="m">Title</ui-label></ui-input
          >
        </div>
        <div class="admin-form-row-group">
          <div class="admin-form-row">
            <ui-datetime-picker
              id="admin-date"
              type="single-date"
              size="m"
              .value=${this.postDate}
              @change=${(e: Event) => this._change({ postDate: this._value(e) })}
              ><ui-label slot="label" size="m">Date</ui-label></ui-datetime-picker
            >
          </div>
          <div class="admin-form-row">
            <ui-input
              id="admin-tag-input"
              placeholder="Add tag + Enter"
              size="m"
              @keydown=${(e: KeyboardEvent) => {
                const postTags = addTagOnEnter(e, this.postTags);
                if (postTags) this._change({ postTags });
              }}
            >
              <ui-label slot="label" size="m">Tags</ui-label>
              <span slot="leading" class="tag-list"
                >${this.postTags.map(
                  (tag) => html`
                    <ui-tag
                      size="s"
                      emphasis="subtle"
                      dismissible
                      @dismiss=${() => this._change({ postTags: this.postTags.filter((t) => t !== tag) })}
                      >${tag}</ui-tag
                    >
                  `,
                )}</span
              >
            </ui-input>
          </div>
        </div>
        <div class="admin-form-row">
          <ui-textarea
            id="admin-excerpt"
            placeholder="Short description for listing pages"
            size="m"
            rows="2"
            .value=${this.postExcerpt}
            @input=${(e: Event) => this._change({ postExcerpt: this._value(e) })}
            ><ui-label slot="label" size="m">Excerpt</ui-label></ui-textarea
          >
        </div>
      </div>
    `;
  }
}
