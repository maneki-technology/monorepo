import type { Post, Project, PostSnapshot, ProjectSnapshot } from "./types.js";

export interface EditorState {
  allPosts: Post[];
  allProjects: Project[];
  activeTabType: "post" | "project" | null;
  loaded: boolean;
  currentSlug: string | null;
  saving: boolean;
  deployingSlugs: Set<string>;
  deployingAction: "publishing" | "unpublishing" | null;
  pendingDeleteSlug: string | null;
  selectedSlugs: Set<string>;
  dirtySlugs: Set<string>;
}

export const state: EditorState = {
  allPosts: [],
  allProjects: [],
  activeTabType: null,
  loaded: false,
  currentSlug: null,
  saving: false,
  deployingSlugs: new Set(),
  deployingAction: null,
  pendingDeleteSlug: null,
  selectedSlugs: new Set(),
  dirtySlugs: new Set(),
};

let renderScheduled = false;
const pendingRenders = { sidebar: false, form: false };

const SIDEBAR_DEPS: (keyof EditorState)[] = [
  "allPosts",
  "allProjects",
  "currentSlug",
  "activeTabType",
  "deployingSlugs",
  "pendingDeleteSlug",
  "selectedSlugs",
  "dirtySlugs",
];
const FORM_DEPS: (keyof EditorState)[] = ["loaded", "activeTabType"];

export type StorePart = keyof typeof pendingRenders;
type RenderCallback = () => void;
const listeners: Record<StorePart, Set<RenderCallback>> = {
  sidebar: new Set(),
  form: new Set(),
};

/** Calls `cb` after a setState that touches any of `parts`. Returns a function that removes it. */
export function subscribe(parts: readonly StorePart[], cb: RenderCallback): () => void {
  for (const part of parts) listeners[part].add(cb);
  return () => {
    for (const part of parts) listeners[part].delete(cb);
  };
}

function flush(): void {
  renderScheduled = false;
  const callbacks = new Set<RenderCallback>();
  for (const part of Object.keys(pendingRenders) as StorePart[]) {
    if (pendingRenders[part]) listeners[part].forEach((cb) => callbacks.add(cb));
    pendingRenders[part] = false;
  }
  callbacks.forEach((cb) => cb());
}

/** Replaces top-level fields. Values must be new objects, arrays or Sets: never mutate state in place. */
export function setState(partial: Partial<EditorState>): void {
  const keys = Object.keys(partial) as (keyof EditorState)[];
  Object.assign(state, partial);

  if (keys.some((k) => SIDEBAR_DEPS.includes(k))) pendingRenders.sidebar = true;
  if (keys.some((k) => FORM_DEPS.includes(k))) pendingRenders.form = true;

  if (!renderScheduled && (pendingRenders.sidebar || pendingRenders.form)) {
    renderScheduled = true;
    queueMicrotask(flush);
  }
}

type Patch<T> = Partial<T> | ((item: T) => Partial<T>);

function patchList<T extends { slug: string }>(list: T[], slugs: ReadonlySet<string>, patch: Patch<T>): T[] {
  return list.map((item) =>
    slugs.has(item.slug) ? { ...item, ...(typeof patch === "function" ? patch(item) : patch) } : item,
  );
}

/** Updates posts by slug with new objects. */
export function updatePosts(slugs: Iterable<string>, patch: Patch<Post>): void {
  setState({ allPosts: patchList(state.allPosts, new Set(slugs), patch) });
}

/** Updates projects by slug with new objects. */
export function updateProjects(slugs: Iterable<string>, patch: Patch<Project>): void {
  setState({ allProjects: patchList(state.allProjects, new Set(slugs), patch) });
}

/**
 * Puts a saved item where the item with `oldSlug` was. A save can finish after the user has moved to
 * another tab, so callers pass the slug from when the save started, not the current one.
 * A missing item is added only when `addIfMissing` is set (a brand-new item); one that was deleted
 * during the save stays out.
 */
export function replaceSavedItem<T extends { slug: string }>(
  list: T[],
  oldSlug: string | null,
  saved: T,
  addIfMissing: boolean,
): T[] {
  const idx = oldSlug ? list.findIndex((item) => item.slug === oldSlug) : -1;
  if (idx >= 0) return list.map((item, i) => (i === idx ? saved : item));
  return addIfMissing ? [...list, saved] : list;
}

export type ItemStatus = "draft" | "live" | "edited" | "publishing" | "unpublishing";

/** One status per post or project, used by the sidebar and the toolbar alike. */
export function itemStatus(item: Post | Project): ItemStatus {
  if (state.deployingAction && state.deployingSlugs.has(item.slug)) return state.deployingAction;
  if (item.status !== "published") return "draft";
  return hasUnpublishedChanges(item) ? "edited" : "live";
}

export const STATUS_DISPLAY: Record<
  ItemStatus,
  { label: string; badge: "none" | "success" | "warning" | "information"; hint: string }
> = {
  draft: { label: "Draft", badge: "none", hint: "Not on the site yet" },
  live: { label: "Live", badge: "success", hint: "On the site and up to date" },
  edited: {
    label: "Unpublished edits",
    badge: "warning",
    hint: "On the site, but saved edits are not live until you publish",
  },
  publishing: { label: "Publishing", badge: "information", hint: "Deploying to the site" },
  unpublishing: { label: "Unpublishing", badge: "information", hint: "Removing from the site" },
};

export function hasUnpublishedChanges(item: Post | Project): boolean {
  if (item.status !== "published") return false;
  if (!item.publishedSnapshot) return false;
  try {
    const snap = JSON.parse(item.publishedSnapshot) as PostSnapshot | ProjectSnapshot;
    // DB stores tags/tech as JSON arrays; client uses comma-separated strings
    const norm = (v: string): string => {
      try {
        const arr = JSON.parse(v);
        return Array.isArray(arr) ? arr.join(", ") : v;
      } catch {
        return v;
      }
    };
    if (snap.type === "post") {
      const post = item as Post;
      return (
        snap.title !== post.title ||
        snap.body_md !== post.content ||
        snap.excerpt !== post.excerpt ||
        norm(snap.tags) !== post.tags ||
        snap.date.split("T")[0] !== post.date
      );
    }
    if (snap.type === "project") {
      const project = item as Project;
      return (
        snap.title !== project.title ||
        snap.body_md !== project.content ||
        snap.description !== project.description ||
        norm(snap.tech) !== project.tech
      );
    }
    return false;
  } catch {
    return false;
  }
}
