import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactiveController, ReactiveControllerHost } from "lit";
import { itemStatus, replaceSavedItem, setState, state, subscribe, updatePosts, updateProjects } from "./state";
import { EditorStoreController } from "./editor-store";
import type { Post, Project } from "./types";

const flush = () => new Promise<void>((resolve) => queueMicrotask(resolve));

function post(slug: string, extra: Partial<Post> = {}): Post {
  return {
    slug,
    title: slug,
    date: "2026-12-19",
    tags: "",
    excerpt: "",
    content: "",
    status: "draft",
    updatedAt: "2026-12-19T00:00:00Z",
    publishedAt: null,
    persisted: true,
    publishedSnapshot: null,
    deployedAt: null,
    previewToken: null,
    ...extra,
  };
}

function project(slug: string, extra: Partial<Project> = {}): Project {
  return {
    slug,
    title: slug,
    description: "",
    content: "",
    tech: "",
    url: "",
    repo: "",
    image: "",
    pinned: false,
    sortOrder: 0,
    status: "draft",
    updatedAt: "2026-12-19T00:00:00Z",
    publishedAt: null,
    persisted: true,
    publishedSnapshot: null,
    deployedAt: null,
    ...extra,
  };
}

const cleanups: (() => void)[] = [];
function listen(parts: Parameters<typeof subscribe>[0]) {
  const cb = vi.fn();
  cleanups.push(subscribe(parts, cb));
  return cb;
}

beforeEach(async () => {
  setState({
    allPosts: [],
    allProjects: [],
    activeTabType: null,
    loaded: false,
    currentSlug: null,
    dirtySlugs: new Set(),
  });
  await flush();
});

afterEach(() => {
  cleanups.splice(0).forEach((off) => off());
});

describe("subscribe", () => {
  it("batches several setState calls into one callback", async () => {
    const cb = listen(["sidebar"]);
    setState({ currentSlug: "a" });
    setState({ currentSlug: "b" });
    expect(cb).not.toHaveBeenCalled();
    await flush();
    expect(cb).toHaveBeenCalledTimes(1);
  });

  it("only calls parts whose keys changed", async () => {
    const sidebar = listen(["sidebar"]);
    const form = listen(["form"]);
    setState({ allPosts: [post("a")] });
    await flush();
    expect(sidebar).toHaveBeenCalledTimes(1);
    expect(form).not.toHaveBeenCalled();
  });

  it("calls a callback once even when it listens to every changed part", async () => {
    const cb = listen(["sidebar", "form"]);
    setState({ currentSlug: "a", activeTabType: "post" });
    await flush();
    expect(cb).toHaveBeenCalledTimes(1);
  });

  it("stops calling after unsubscribe", async () => {
    const cb = vi.fn();
    const off = subscribe(["sidebar"], cb);
    off();
    setState({ allPosts: [post("a")] });
    await flush();
    expect(cb).not.toHaveBeenCalled();
  });

  it("does nothing for an empty update", async () => {
    const cb = listen(["sidebar", "form"]);
    setState({});
    await flush();
    expect(cb).not.toHaveBeenCalled();
  });
});

describe("updatePosts", () => {
  it("replaces matching posts with new objects and leaves the old ones alone", () => {
    const a = post("a");
    const b = post("b");
    setState({ allPosts: [a, b] });
    const allBefore = state.allPosts;

    updatePosts(["a"], { status: "published" });

    expect(a.status).toBe("draft");
    expect(state.allPosts).not.toBe(allBefore);
    expect(state.allPosts[0]).toEqual({ ...a, status: "published" });
    expect(state.allPosts[1]).toBe(b);
  });

  it("computes a function patch from each post", () => {
    setState({ allPosts: [post("a", { title: "A" }), post("b", { title: "B" })] });
    updatePosts(["a", "b"], (p) => ({ excerpt: p.title.toLowerCase() }));
    expect(state.allPosts.map((p) => p.excerpt)).toEqual(["a", "b"]);
  });

  it("can change the slug", () => {
    setState({ allPosts: [post("old")] });
    updatePosts(["old"], { slug: "new" });
    expect(state.allPosts[0].slug).toBe("new");
  });

  it("re-renders the sidebar", async () => {
    const sidebar = listen(["sidebar"]);
    setState({ allPosts: [post("a")] });
    await flush();
    sidebar.mockClear();
    updatePosts(["a"], { status: "published" });
    await flush();
    expect(sidebar).toHaveBeenCalledTimes(1);
  });

  it("re-renders the sidebar when the unsaved marker changes", async () => {
    const sidebar = listen(["sidebar"]);
    setState({ dirtySlugs: new Set(["a"]) });
    await flush();
    expect(sidebar).toHaveBeenCalledTimes(1);
  });
});

describe("updateProjects", () => {
  it("updates allProjects without mutating", () => {
    const a = project("a");
    setState({ allProjects: [a, project("b")] });
    updateProjects(["a"], { pinned: true });
    expect(a.pinned).toBe(false);
    expect(state.allProjects[0].pinned).toBe(true);
    expect(state.allProjects[1].pinned).toBe(false);
  });
});

describe("itemStatus", () => {
  const snapshot = JSON.stringify({
    type: "post",
    title: "a",
    body_md: "",
    excerpt: "",
    tags: "[]",
    date: "2026-12-19",
  });

  it("is draft until published", () => {
    expect(itemStatus(post("a"))).toBe("draft");
  });

  it("is live when the saved content matches what was published", () => {
    expect(itemStatus(post("a", { status: "published", publishedSnapshot: snapshot }))).toBe("live");
  });

  it("is edited when saved content differs from what was published", () => {
    expect(itemStatus(post("a", { status: "published", publishedSnapshot: snapshot, content: "new" }))).toBe("edited");
  });

  it("shows a running deploy over everything else", () => {
    setState({ deployingSlugs: new Set(["a"]), deployingAction: "unpublishing" });
    expect(itemStatus(post("a", { status: "published", publishedSnapshot: snapshot }))).toBe("unpublishing");
    setState({ deployingSlugs: new Set(), deployingAction: null });
  });
});

describe("replaceSavedItem", () => {
  it("replaces the item that was being saved, not the one open now", () => {
    const list = [post("a"), post("b"), post("c")];
    const saved = post("a", { title: "Saved" });
    const next = replaceSavedItem(list, "a", saved, false);
    expect(next.map((p) => p.slug)).toEqual(["a", "b", "c"]);
    expect(next[0]).toBe(saved);
    expect(next[2]).toBe(list[2]);
  });

  it("follows a slug change from the save", () => {
    const next = replaceSavedItem([post("draft-1"), post("b")], "draft-1", post("2026-12-19-hello"), false);
    expect(next.map((p) => p.slug)).toEqual(["2026-12-19-hello", "b"]);
  });

  it("adds a brand-new item only when asked", () => {
    expect(replaceSavedItem([post("b")], null, post("new"), true).map((p) => p.slug)).toEqual(["b", "new"]);
  });

  it("does not bring back an item that was deleted during the save", () => {
    const list = [post("b")];
    expect(replaceSavedItem(list, "a", post("a"), false)).toBe(list);
  });
});

describe("EditorStoreController", () => {
  function fakeHost() {
    const controllers: ReactiveController[] = [];
    const host = {
      addController: (c: ReactiveController) => controllers.push(c),
      removeController: () => {},
      requestUpdate: vi.fn(),
      updateComplete: Promise.resolve(true),
    };
    return { host: host as ReactiveControllerHost & typeof host, controllers };
  }

  it("re-renders its host while connected", async () => {
    const { host } = fakeHost();
    const controller = new EditorStoreController(host);
    controller.hostConnected();
    setState({ currentSlug: "a" });
    await flush();
    expect(host.requestUpdate).toHaveBeenCalledTimes(1);
    controller.hostDisconnected();
  });

  it("stops after the host disconnects, and does not stack callbacks on reconnect", async () => {
    const { host } = fakeHost();
    const controller = new EditorStoreController(host);
    controller.hostConnected();
    controller.hostDisconnected();
    setState({ currentSlug: "a" });
    await flush();
    expect(host.requestUpdate).not.toHaveBeenCalled();

    controller.hostConnected();
    controller.hostDisconnected();
    controller.hostConnected();
    setState({ currentSlug: "b" });
    await flush();
    expect(host.requestUpdate).toHaveBeenCalledTimes(1);
    controller.hostDisconnected();
  });
});
