import { registerIconFont, registerGeistFont } from "@maneki/foundation";
import materialSymbolsWoff2 from "@maneki/foundation/assets/material-symbols-outlined-subset.woff2?url";
import geistWoff2 from "@maneki/foundation/assets/Geist-Variable.woff2?url";
import geistLatinWoff2 from "@maneki/foundation/assets/Geist-Variable-latin.woff2?url";
// Auto-detect and import only the <ui-*> components used in source files
import "virtual:ui-components";

// Tokens injected at build time by inject-tokens plugin — just register fonts
registerIconFont(materialSymbolsWoff2);
registerGeistFont(geistWoff2, geistLatinWoff2);

// Register all routes (lazy-loaded)
import { routes } from "./routes.js";
import { registerRoute, registerPatternRoute, initRouter } from "./router.js";

routes.forEach(registerRoute);

// Photography route — only registered if photos exist at build time
import { photoCount } from "virtual:photos-meta";
if (photoCount > 0) {
  registerRoute({
    id: "photography",
    meta: { title: "Photography", description: "Photos from travels and daily life." },
    load: () => import("./pages/photography.js").then((m) => m.photographyRoute),
  });
  // Add nav link before About
  const nav = document.querySelector("header nav");
  const aboutLink = nav?.querySelector('[data-route="about"]');
  if (nav && aboutLink && !nav.querySelector('[data-route="photography"]')) {
    const link = document.createElement("a");
    link.href = "/photography";
    link.dataset.route = "photography";
    link.textContent = "Photography";
    nav.insertBefore(link, aboutLink);
  }
  registerPatternRoute({
    prefix: "photography/",
    load: (id) => import("./pages/photography.js").then((m) => m.findPhotoRoute(id)),
  });
}

// Dynamic routes: post/* and project/* are loaded on-demand
registerPatternRoute({
  prefix: "post/",
  load: (id) => import("./pages/post.js").then((m) => m.findPostRoute(id)),
});
registerPatternRoute({
  prefix: "project/",
  load: (id) => import("./pages/project.js").then((m) => m.findProjectRoute(id)),
});
registerPatternRoute({
  prefix: "preview/",
  load: (id) => import("./pages/preview.js").then((m) => m.findPreviewRoute(id)),
});

// ─── Theme Toggle ─────────────────────────────────────────────────────────

import "./components/theme-toggle.js";

import "./components/mute-toggle.js";

// ─── Reading Progress ─────────────────────────────────────────────────────────

function initReadingProgress(): void {
  const bar = document.getElementById("reading-progress") as HTMLElement;
  window.addEventListener(
    "scroll",
    () => {
      const scrollTop = window.scrollY;
      const docHeight = document.documentElement.scrollHeight - window.innerHeight;
      const progress = docHeight > 0 ? Math.round((scrollTop / docHeight) * 100) : 0;
      bar.setAttribute("value", String(progress));
    },
    { passive: true },
  );
}

// ─── Scroll Reveal ──────────────────────────────────────────────────────

const revealObserver = new IntersectionObserver(
  (entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        entry.target.classList.add("revealed");
        revealObserver.unobserve(entry.target);
      }
    });
  },
  { threshold: 0.1, rootMargin: "0px 0px -40px 0px" },
);

function isAlreadyVisible(el: Element): boolean {
  const rect = el.getBoundingClientRect();
  return rect.bottom > 0 && rect.top < window.innerHeight - 40;
}

function observeReveals(): void {
  document.querySelectorAll(".reveal:not(.revealed)").forEach((el) => {
    if (isAlreadyVisible(el)) {
      el.classList.add("revealed");
      return;
    }
    revealObserver.observe(el);
  });
}

window.addEventListener("route-changed", observeReveals);

// ─── Init ──────────────────────────────────────────────────────────────────

observeReveals();
initReadingProgress();
initRouter();

// Auto-refresh on service worker update (reload when user returns to tab)
import "./sw-refresh.js";
