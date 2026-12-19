/**
 * <deploy-fab> — Floating action button for triggering site deploys.
 * Shared across all admin pages (hub, editor, gallery).
 * Lit component with deploy trigger + status polling.
 */

import { LitElement, html, css } from "lit";
import { customElement, query, state } from "lit/decorators.js";
import "@maneki/ui-components/components/ui-button.js";
import "@maneki/ui-components/components/ui-icon.js";
import "@maneki/ui-components/components/ui-tooltip.js";
import { api } from "../lib/api.js";

@customElement("deploy-fab")
export class DeployFab extends LitElement {
  @state() private _status: "idle" | "building" | "deploying" | "success" | "failure" = "idle";
  @state() private _expanded = false;
  @query("ui-tooltip") private _tooltip?: HTMLElement & { open: boolean };
  private _pollTimer: ReturnType<typeof setInterval> | null = null;

  connectedCallback() {
    super.connectedCallback();
    this._checkStatus();
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    if (this._pollTimer) clearInterval(this._pollTimer);
  }

  private async _checkStatus(): Promise<void> {
    try {
      const res = await api.api.deploy.status.$get();
      if (!res.ok) return;
      const data = await res.json();
      if ((data.status === "building" || data.status === "deploying") && "deploymentId" in data) {
        this._status = data.status;
        this._startPolling(data.deploymentId);
      }
    } catch {
      /* ignore */
    }
  }

  private async _triggerDeploy(): Promise<void> {
    if (this._loading) return;
    this._status = "building";
    this._expanded = false;
    try {
      const res = await api.api.deploy.$post();
      const data = await res.json();
      if (!res.ok || !("deploymentId" in data)) {
        this._status = "failure";
        return;
      }
      this._startPolling(data.deploymentId);
    } catch {
      this._status = "failure";
    }
  }

  /** Follows one deployment: the latest row can belong to a run that started earlier. */
  private _startPolling(id: string): void {
    if (this._pollTimer) clearInterval(this._pollTimer);
    this._pollTimer = setInterval(async () => {
      try {
        const res = await api.api.deploy.status[":id"].$get({ param: { id } });
        if (res.status === 404) {
          this._stopPolling();
          this._status = "idle";
          return;
        }
        if (!res.ok) return;
        const data = await res.json();
        if (data.status === "success" || data.status === "failure") {
          this._status = data.status;
          this._stopPolling();
          if (data.status === "success") {
            this.dispatchEvent(new CustomEvent("deploy-success", { bubbles: true, composed: true }));
          }
          setTimeout(() => {
            this._status = "idle";
          }, 3000);
        } else if (data.status === "building" || data.status === "deploying") {
          this._status = data.status;
        }
      } catch {
        /* ignore */
      }
    }, 5000);
  }

  private _stopPolling(): void {
    if (this._pollTimer) clearInterval(this._pollTimer);
    this._pollTimer = null;
  }

  private get _loading(): boolean {
    return this._status === "building" || this._status === "deploying";
  }

  /** Inline status label is shown: while busy, and for 3s after the result. */
  private get _labelVisible(): boolean {
    return this._loading || this._status === "success" || this._status === "failure";
  }

  private get _icon(): string {
    switch (this._status) {
      case "building":
      case "deploying":
        return "progress_activity";
      case "success":
        return "check_circle";
      case "failure":
        return "error";
      default:
        return "rocket_launch";
    }
  }

  private get _label(): string {
    switch (this._status) {
      case "building":
        return "Building...";
      case "deploying":
        return "Deploying...";
      case "success":
        return "Deployed ✓";
      case "failure":
        return "Failed";
      default:
        return "Deploy";
    }
  }

  private get _color(): string {
    switch (this._status) {
      case "success":
        return "var(--fd-success, #22c55e)";
      case "failure":
        return "var(--fd-error, #ef4444)";
      default:
        return "var(--fd-surface-action, #18181b)";
    }
  }

  static styles = css`
    :host {
      position: fixed;
      bottom: 24px;
      right: 24px;
      z-index: 1000;
      display: flex;
      align-items: center;
      gap: 8px;
      transition: right 0.2s ease;
    }

    .fab-btn {
      --ui-btn-radius: 50%;
      --ui-btn-border-color: transparent;
      --ui-ring-offset: 0px;
      --ui-ring-width: 0px;
      border-radius: 50%;
      overflow: hidden;
      box-shadow: 0 4px 16px rgba(0, 0, 0, 0.2);
      transition:
        transform 0.2s ease,
        box-shadow 0.2s ease;
    }

    .fab-btn:hover {
      transform: scale(1.05);
      box-shadow: 0 6px 20px rgba(0, 0, 0, 0.25);
    }

    .fab-btn:active {
      transform: scale(0.95);
    }

    .spinning ui-icon {
      animation: spin 1s linear infinite;
    }

    @keyframes spin {
      from {
        transform: rotate(0deg);
      }
      to {
        transform: rotate(360deg);
      }
    }

    .label {
      background: var(--fd-surface-primary, #fff);
      color: var(--fd-text-primary, #18181b);
      font-size: 13px;
      font-weight: 500;
      padding: 6px 12px;
      border-radius: 8px;
      box-shadow: 0 2px 8px rgba(0, 0, 0, 0.15);
      white-space: nowrap;
      opacity: 0;
      transform: translateX(8px);
      transition:
        opacity 0.2s ease,
        transform 0.2s ease;
      pointer-events: none;
    }

    .label[data-visible] {
      opacity: 1;
      transform: translateX(0);
    }

    @media (prefers-reduced-motion: reduce) {
      .fab-btn,
      .spinning ui-icon,
      .label {
        transition: none;
        animation: none;
      }
    }
  `;

  // On touch, the tap opens the tooltip before click; close it once the label shows the same text.
  protected updated(): void {
    if (this._labelVisible && this._tooltip?.open) this._tooltip.open = false;
  }

  render() {
    // ui-tooltip only reacts to hover/focus when trigger is "hover".
    return html`
      <span class="label" ?data-visible=${this._labelVisible}>${this._label}</span>
      <ui-tooltip text=${this._label} placement="left" trigger=${this._labelVisible ? "manual" : "hover"}>
        <ui-button
          class="fab-btn"
          action="secondary"
          size="l"
          icon="icon-only"
          status=${this._loading ? "loading" : this._status === "success" ? "success" : this._status === "failure" ? "error" : ""}
          aria-label=${this._label}
          @click=${() => this._triggerDeploy()}
        >
          <ui-icon name=${this._icon} size="m" slot="icon-start"></ui-icon>
        </ui-button>
      </ui-tooltip>
    `;
  }
}
