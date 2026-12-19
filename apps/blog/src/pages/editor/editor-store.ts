import type { ReactiveController, ReactiveControllerHost } from "lit";
import { state, subscribe, type EditorState } from "./state.js";

export class EditorStoreController implements ReactiveController {
  host: ReactiveControllerHost;
  private unsubscribe: (() => void) | null = null;

  constructor(host: ReactiveControllerHost) {
    this.host = host;
    host.addController(this);
  }

  hostConnected(): void {
    this.unsubscribe = subscribe(["sidebar", "tabbar", "form"], () => this.host.requestUpdate());
  }

  hostDisconnected(): void {
    this.unsubscribe?.();
    this.unsubscribe = null;
  }

  get state(): EditorState {
    return state;
  }
}
