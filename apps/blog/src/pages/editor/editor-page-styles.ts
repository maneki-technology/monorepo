/** Layout of <editor-page>: sidebar, tab bar, toolbar, editor and preview split, panels. */

import { css } from "lit";

export const editorPageStyles = css`
  .admin-layout {
    display: flex;
    height: 100vh;
    overflow: hidden;
  }
  .admin-main {
    flex: 1;
    display: flex;
    flex-direction: column;
    min-width: 0;
    position: relative;
    overflow: hidden;
  }
  .admin-doc-status {
    display: flex;
    align-items: center;
    gap: 6px;
    flex-shrink: 0;
    margin-right: 8px;
  }
  .admin-save-note {
    font-size: 12px;
    color: var(--fd-text-secondary, #52525b);
  }
  /* Phones only: names the open item next to the menu button, since the sidebar is a drawer there */
  .admin-mobile-title {
    display: none;
  }
  .admin-editor {
    flex: 1;
    display: flex;
    flex-direction: column;
    min-width: 0;
    min-height: 0;
    overflow: hidden;
  }
  .admin-toolbar {
    display: flex;
    align-items: center;
    gap: 4px;
    padding: 6px 12px;
    border-bottom: 1px solid var(--fd-border-minimal, #e4e4e7);
    overflow-x: auto;
    position: relative;
    z-index: 2;
  }
  .admin-toolbar button[data-action] {
    background: none;
    border: 1px solid var(--fd-border-minimal, #e4e4e7);
    border-radius: 4px;
    padding: 4px 8px;
    font-size: 12px;
    font-weight: 500;
    cursor: pointer;
    color: var(--fd-text-secondary, #52525b);
    line-height: 1;
  }
  .admin-toolbar button[data-action]:hover {
    background: var(--fd-surface-secondary, #f4f4f5);
    color: var(--fd-text-primary, #27272a);
  }
  .admin-toolbar-spacer {
    flex: 1;
  }
  .admin-btn {
    font-family: inherit;
    font-size: 12px;
    font-weight: 500;
    padding: 4px 10px;
    border: 1px solid var(--fd-border-minimal, #e4e4e7);
    border-radius: 4px;
    background: var(--fd-surface-primary, #fff);
    color: var(--fd-text-primary, #27272a);
    cursor: pointer;
  }
  .admin-btn:hover {
    background: var(--fd-surface-secondary, #f4f4f5);
  }
  .admin-btn-primary {
    background: var(--fd-text-link, #2680eb);
    color: #fff;
    border-color: var(--fd-text-link, #2680eb);
  }
  .admin-btn-primary:hover {
    opacity: 0.9;
  }
  .admin-btn-danger {
    color: var(--fd-status-text-error, #d91f11);
    border-color: var(--fd-status-text-error, #d91f11);
  }
  .admin-btn-danger:hover {
    background: var(--fd-status-text-error, #d91f11);
    color: #fff;
  }
  .admin-split {
    flex: 1;
    display: flex;
    min-height: 0;
    position: relative;
    z-index: 0;
  }
  .admin-textarea-wrap {
    border-right: 1px solid var(--fd-border-minimal, #e4e4e7);
    background: var(--fd-surface-primary, #fff);
  }
  .admin-textarea-wrap ui-textarea {
    --ui-textarea-border: transparent;
    --ui-textarea-bg: var(--fd-surface-primary, #fff);
    --ui-textarea-radius: 0;
    --ui-textarea-shadow: none;
    --ui-textarea-hover-border: transparent;
    --ui-textarea-focus-border: transparent;
  }
  .admin-split #admin-content {
    width: 100%;
    min-height: 100%;
    resize: none;
    border: none;
    padding: 16px;
    font-family: "Roboto Mono", monospace;
    font-size: 13px;
    line-height: 1.6;
    background: var(--fd-surface-primary, #fff);
    color: var(--fd-text-primary, #27272a);
    outline: none;
    tab-size: 2;
    overflow: hidden;
    box-sizing: border-box;
    field-sizing: content;
    transition: background 0.15s ease;
  }
  .admin-split #admin-content.drag-over {
    background: var(--fd-surface-secondary, #f4f4f5);
  }
  .admin-textarea-spacer {
    height: 25vh;
    background: var(--fd-surface-primary, #fff);
  }
  .admin-preview {
    padding: 16px 24px;
    background: var(--fd-surface-primary, #fff);
  }
  .admin-split ui-scrollbar {
    flex: 1;
  }
  /* Touch screens: one page scroll instead of nested scroll panes */
  @media (pointer: coarse) {
    .admin-layout,
    .admin-main,
    .admin-editor {
      height: auto;
      overflow: visible;
    }
    .admin-layout {
      min-height: 100dvh;
    }
    #admin-sidebar {
      position: sticky;
      top: 0;
      height: 100dvh;
      align-self: flex-start;
    }
    .admin-toolbar {
      position: sticky;
      top: 0;
      z-index: 3;
      background: var(--fd-surface-secondary, #fff);
    }
    .admin-split {
      flex: none;
    }
    .admin-split #admin-content {
      min-height: 50dvh;
      font-size: 16px;
    }
  }
  /* Phones: same breakpoint as the sidebar's drawer mode (ui-side-panel) */
  @media (max-width: 767px) {
    #admin-sidebar {
      z-index: 5;
    }
    #admin-sidebar[state="expanded"] {
      z-index: 1001;
    }
    .admin-preview-overlay .admin-preview-overlay-header {
      padding-right: 56px;
    }
    .admin-mobile-title {
      display: block;
      flex-shrink: 0;
      height: 64px;
      line-height: 64px;
      padding: 0 48px 0 64px;
      font-size: 15px;
      font-weight: 600;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .admin-toolbar {
      flex-wrap: wrap;
      row-gap: 6px;
      overflow-x: visible;
    }
    .admin-textarea-wrap {
      border-right: none;
    }
    .admin-split .admin-preview-wrap {
      display: none;
    }
  }
  .admin-preview-overlay {
    position: fixed;
    top: 0;
    left: 0;
    right: 0;
    bottom: 0;
    z-index: 200;
    flex-direction: column;
    background: var(--fd-surface-primary, #fff);
  }
  .admin-preview-overlay-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 12px 24px;
    border-bottom: 1px solid var(--fd-border-minimal, #e4e4e7);
  }
  .admin-preview-overlay-content {
    flex: 1;
    overflow-y: auto;
  }
  .heading-02 {
    font-size: 32px;
    line-height: 40px;
    font-weight: 500;
  }
  .heading-05 {
    font-size: 16px;
    line-height: 24px;
    font-weight: 500;
  }
  .body-02 {
    font-size: 14px;
    line-height: 20px;
    font-weight: 400;
  }
  .text-secondary {
    color: var(--fd-text-secondary, #52525b);
  }
  .text-link {
    color: var(--fd-text-link, #2680eb);
  }
  .post-meta {
    font-size: 12px;
    line-height: 16px;
    color: var(--fd-text-secondary, #52525b);
  }
  .tags {
    display: flex;
    flex-wrap: wrap;
    gap: var(--fd-space-0-75, 6px);
    margin-top: var(--fd-space-1-5, 12px);
  }
  .mt-1 {
    margin-top: var(--fd-space-1, 8px);
  }
  .mt-2 {
    margin-top: var(--fd-space-2, 16px);
  }
  .mt-3 {
    margin-top: var(--fd-space-3, 24px);
  }
  .mt-4 {
    margin-top: var(--fd-space-4, 32px);
  }
  @keyframes spin {
    to {
      transform: rotate(360deg);
    }
  }
  .admin-bulk-actions {
    display: flex;
    flex-direction: row;
    align-items: center;
    gap: var(--fd-space-0-75);
    padding: var(--fd-space-0-75) var(--fd-space-1);
    background: var(--fd-surface-secondary);
    flex-shrink: 0;
    overflow: hidden;
  }
  .admin-bulk-count {
    font-family: var(--fd-type-body-03-font-family);
    font-size: var(--fd-type-body-03-font-size);
    line-height: var(--fd-type-body-03-line-height);
    color: var(--fd-text-secondary);
    margin-right: auto;
  }
  #admin-gallery {
    position: absolute;
    top: 0;
    right: 0;
    height: 100%;
    z-index: 10;
    --ui-sp-width: 320px;
    --ui-sp-bg: var(--fd-surface-primary);
  }
  .admin-gallery-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: var(--fd-space-1) var(--fd-space-1-5);
    border-bottom: var(--fd-border-width-sm) solid var(--fd-border-minimal);
    flex-shrink: 0;
  }
  .admin-gallery-grid {
    flex: 1;
    overflow-y: auto;
    padding: var(--fd-space-1);
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: var(--fd-space-1);
    align-content: start;
  }
  .gallery-item {
    display: flex;
    flex-direction: column;
    border: var(--fd-border-width-sm) solid var(--fd-border-minimal);
    border-radius: var(--fd-radius-sm);
    overflow: hidden;
    cursor: pointer;
    transition: border-color 0.15s ease;
  }
  .gallery-item:hover {
    border-color: var(--fd-border-moderate);
  }
  .gallery-item img {
    width: 100%;
    height: 100px;
    object-fit: cover;
    background: var(--fd-surface-secondary);
  }
  .gallery-item-info {
    padding: var(--fd-space-0-5);
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .gallery-item-name {
    font-family: var(--fd-type-body-03-font-family);
    font-size: var(--fd-type-body-03-font-size);
    color: var(--fd-text-primary);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .gallery-item-size {
    font-family: var(--fd-type-body-03-font-family);
    font-size: 10px;
    color: var(--fd-text-secondary);
  }
  .gallery-item-actions {
    display: flex;
    gap: var(--fd-space-0-5);
    padding: var(--fd-space-0-5);
    border-top: var(--fd-border-width-sm) solid var(--fd-border-minimal);
  }
  .gallery-loading,
  .gallery-empty {
    grid-column: 1 / -1;
    text-align: center;
    padding: var(--fd-space-3);
    font-family: var(--fd-type-body-02-font-family);
    font-size: var(--fd-type-body-02-font-size);
    color: var(--fd-text-secondary);
  }
  .context-ring {
    position: fixed;
    z-index: 100;
    width: 0;
    height: 0;
    pointer-events: none;
    opacity: 0;
    transform: scale(0.3);
    transition:
      opacity 0.15s ease,
      transform 0.15s ease;
  }
  .context-ring.open {
    pointer-events: auto;
    opacity: 1;
    transform: scale(1);
  }
  .context-ring-btn {
    position: absolute;
    width: 28px;
    height: 28px;
    border-radius: 50%;
    border: var(--fd-border-width-sm) solid var(--fd-border-minimal);
    background: var(--fd-surface-primary);
    color: var(--fd-text-primary);
    font-size: 11px;
    font-weight: 600;
    font-family: var(--fd-type-body-03-font-family);
    cursor: pointer;
    display: flex;
    align-items: center;
    justify-content: center;
    margin-left: -14px;
    margin-top: -14px;
    transition:
      background 0.1s ease,
      border-color 0.1s ease,
      box-shadow 0.1s ease;
    box-shadow: var(--fd-elevation-01);
  }
  .context-ring-btn:hover {
    background: var(--fd-surface-secondary);
    border-color: var(--fd-border-moderate);
    box-shadow: var(--fd-elevation-02);
  }
  .context-ring-btn:active {
    transform: translate(var(--tw-translate-x, 0), var(--tw-translate-y, 0)) scale(0.9);
  }
  .project-preview-sortable {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
    gap: var(--fd-space-2);
  }
  .project-preview-card {
    border: var(--ui-project-card-border, var(--fd-border-width-sm) solid var(--fd-border-minimal));
    border-radius: var(--fd-radius-sm);
    padding: var(--fd-space-2);
    background: var(--fd-surface-primary);
    box-shadow: var(--fd-shadow-surface, none);
    cursor: grab;
    transition:
      box-shadow 0.15s ease,
      opacity 0.15s ease;
  }
  .project-preview-card:hover {
    box-shadow: var(--fd-elevation-02);
  }
  .project-preview-card.dragging {
    opacity: 0.4;
  }
  .project-preview-card-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: var(--fd-space-0-5);
  }
  .project-preview-card-status {
    margin-top: var(--fd-space-1);
  }
`;
