import { api } from "../../lib/api.js";
import { state, setState, updatePosts, updateProjects } from "./state.js";
import { getCurrentPostData, getCurrentProjectData, saveUIState } from "./api.js";

// ─── Public API (called by editor-page event handlers) ───────────────────────

export async function publishCurrent(): Promise<"success" | "error"> {
  try {
    if (!state.currentSlug) {
      return "error";
    }

    if (state.activeTabType === "project") {
      await publishProject();
    } else {
      await publishPost();
    }

    return "success";
  } catch {
    return "error";
  }
}

export async function unpublishCurrent(): Promise<"success" | "error"> {
  if (!state.currentSlug) return "error";
  try {
    if (state.activeTabType === "project") {
      await unpublishProject();
    } else {
      await unpublishPost();
    }

    return "success";
  } catch {
    return "error";
  }
}

// ─── Post publish/unpublish ─────────────────────────────────────────────────

async function publishPost(): Promise<void> {
  const data = getCurrentPostData();
  const tags = data.tags
    .split(",")
    .map((t: string) => t.trim())
    .filter(Boolean);
  const oldSlug = state.currentSlug!;
  const res = await api.api.posts[":slug"].publish.$put({
    param: { slug: oldSlug },
    json: {
      title: data.title,
      body_md: data.content,
      excerpt: data.excerpt,
      tags,
      date: data.date,
    },
  });
  if (!res.ok) throw new Error(`publish failed: ${res.status}`);
  const { slug } = await res.json();
  const publishedAt = new Date().toISOString();
  updatePosts([oldSlug], (post) => ({
    slug,
    status: "published",
    publishedAt,
    publishedSnapshot: JSON.stringify({
      type: "post",
      title: post.title,
      body_md: post.content,
      excerpt: post.excerpt,
      tags: post.tags,
      date: post.date,
    }),
  }));
  if (slug === oldSlug) return;
  const dirty = new Set(state.dirtySlugs);
  if (dirty.delete(oldSlug)) dirty.add(slug);
  setState({ currentSlug: slug, dirtySlugs: dirty });
  saveUIState();
}

async function unpublishPost(): Promise<void> {
  await api.api.posts[":slug"].unpublish.$put({ param: { slug: state.currentSlug! } });
  updatePosts([state.currentSlug!], { status: "draft", publishedSnapshot: null });
}

// ─── Project publish/unpublish ──────────────────────────────────────────────

async function publishProject(): Promise<void> {
  const data = getCurrentProjectData();
  const tech = data.tech
    .split(",")
    .map((t: string) => t.trim())
    .filter(Boolean);
  const oldSlug = state.currentSlug!;
  const res = await api.api.projects[":slug"].publish.$put({
    param: { slug: oldSlug },
    json: {
      title: data.title,
      description: data.description,
      body_md: data.content,
      tech,
      url: data.url || null,
      repo: data.repo || null,
      image: data.image || null,
      pinned: data.pinned,
      sort_order: data.sortOrder,
    },
  });
  if (!res.ok) throw new Error(`publish failed: ${res.status}`);
  const { slug } = await res.json();
  const publishedAt = new Date().toISOString();
  updateProjects([oldSlug], (project) => ({
    slug,
    status: "published",
    publishedAt,
    publishedSnapshot: JSON.stringify({
      type: "project",
      title: project.title,
      body_md: project.content,
      description: project.description,
      tech: project.tech,
    }),
  }));
  if (slug === oldSlug) return;
  const dirty = new Set(state.dirtySlugs);
  if (dirty.delete(oldSlug)) dirty.add(slug);
  setState({ currentSlug: slug, dirtySlugs: dirty });
  saveUIState();
}

async function unpublishProject(): Promise<void> {
  await api.api.projects[":slug"].unpublish.$put({ param: { slug: state.currentSlug! } });
  updateProjects([state.currentSlug!], { status: "draft", publishedSnapshot: null });
}
