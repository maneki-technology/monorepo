/**
 * Post-build prerender script.
 *
 * Uses Vite's dev server in SSR mode to resolve virtual modules (virtual:posts),
 * then generates static HTML files for each route by injecting rendered content
 * into the built index.html shell.
 *
 * Run: npx vite build && npx tsx scripts/prerender.ts
 */

import { createServer } from "vite";
import { readFileSync, writeFileSync, mkdirSync, readdirSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { applyPageMeta, type PageImage } from "../src/lib/page-meta.js";
import { getDb } from "../plugins/db.js";

if (typeof globalThis.CSSStyleSheet === "undefined") {
  Object.defineProperty(globalThis, "CSSStyleSheet", {
    value: class CSSStyleSheet {
      replaceSync() {}
    },
  });
}
if (typeof globalThis.HTMLElement === "undefined") {
  Object.defineProperty(globalThis, "HTMLElement", { value: class HTMLElement {} });
}
if (typeof globalThis.customElements === "undefined") {
  Object.defineProperty(globalThis, "customElements", { value: { define() {}, get() {} } });
}

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = resolve(__dirname, "..");
// SITE_URL and SITE_TITLE loaded via Vite SSR from src/config.ts

async function prerender(): Promise<void> {
  // Create a Vite dev server in SSR mode to resolve virtual modules
  const vite = await createServer({
    root,
    server: { middlewareMode: true },
    appType: "custom",
  });

  try {
    // Load config and routes via Vite's module graph
    const { SITE_URL, SITE_TITLE } = (await vite.ssrLoadModule("/src/config.ts")) as {
      SITE_URL: string;
      SITE_TITLE: string;
    };
    type PrerenderRoute = {
      id: string;
      render: () => string;
      meta?: { title?: string; description?: string; image?: PageImage; robots?: string };
      analytics?: boolean;
      preloadImages?: () => Array<string | { href: string; srcset?: string; sizes?: string; media?: string }>;
    };
    interface RouteModule {
      [key: string]: PrerenderRoute | PrerenderRoute[];
    }
    const { homeRoute } = (await vite.ssrLoadModule("/src/pages/home.ts")) as RouteModule;
    const { blogRoute } = (await vite.ssrLoadModule("/src/pages/blog.ts")) as RouteModule;
    const { postRoutes } = (await vite.ssrLoadModule("/src/pages/post.ts")) as RouteModule;
    const { draftRoutes } = (await vite.ssrLoadModule("/src/pages/draft.ts")) as RouteModule;
    const { portfolioRoute } = (await vite.ssrLoadModule("/src/pages/portfolio.ts")) as RouteModule;
    const { projectRoutes } = (await vite.ssrLoadModule("/src/pages/project.ts")) as RouteModule;
    const { resumeRoute } = (await vite.ssrLoadModule("/src/pages/resume.ts")) as RouteModule;
    const { aboutRoute } = (await vite.ssrLoadModule("/src/pages/about.ts")) as RouteModule;
    const { photographyRoute, photoRoutes } = (await vite.ssrLoadModule("/src/pages/photography.ts")) as RouteModule;
    const { mapRoute } = (await vite.ssrLoadModule("/src/pages/map.ts")) as RouteModule;

    const allRoutes: PrerenderRoute[] = [
      homeRoute as PrerenderRoute,
      blogRoute as PrerenderRoute,
      ...(postRoutes as PrerenderRoute[]),
      portfolioRoute as PrerenderRoute,
      photographyRoute as PrerenderRoute,
      ...(photoRoutes as PrerenderRoute[]),
      mapRoute as PrerenderRoute,
      ...(projectRoutes as PrerenderRoute[]),
      ...(draftRoutes as PrerenderRoute[]),
      resumeRoute as PrerenderRoute,
      aboutRoute as PrerenderRoute,
    ];

    // Find font asset URLs in the built output
    const distDir = resolve(root, "dist/assets");
    const assetFiles = readdirSync(distDir);
    const geistLatinFile = assetFiles.find((f) => f.startsWith("Geist-Variable-latin-") && f.endsWith(".woff2"));
    const geistFile = assetFiles.find(
      (f) => f.startsWith("Geist-Variable-") && f !== geistLatinFile && f.endsWith(".woff2"),
    );
    const geistUrl = geistFile ? `/assets/${geistFile}` : "";
    const geistLatinUrl = geistLatinFile ? `/assets/${geistLatinFile}` : "";
    const iconsFile = assetFiles.find((f) => f.startsWith("material-symbols-outlined-subset") && f.endsWith(".woff2"));
    const iconsUrl = iconsFile ? `/assets/${iconsFile}` : "";
    const { GEIST_LATIN_RANGE, GEIST_REST_RANGE } = (await vite.ssrLoadModule("@maneki/foundation")) as {
      GEIST_LATIN_RANGE: string;
      GEIST_REST_RANGE: string;
    };
    const geistFullRange = geistLatinUrl ? ` unicode-range: ${GEIST_REST_RANGE};` : "";

    // Inject font preload + @font-face into <head> (tokens already injected by Vite plugin).
    // Only the Latin cut is preloaded; the full Geist face loads only for characters outside it.
    const geistPreloadUrl = geistLatinUrl || geistUrl;
    const fontPreload = [
      geistPreloadUrl ? `<link rel="preload" href="${geistPreloadUrl}" as="font" type="font/woff2" crossorigin />` : "",
      iconsUrl ? `<link rel="preload" href="${iconsUrl}" as="font" type="font/woff2" crossorigin />` : "",
    ]
      .filter(Boolean)
      .join("\n");
    const fontFace = [
      geistUrl
        ? `@font-face { font-family: 'Geist'; src: url('${geistUrl}') format('woff2'); font-weight: 100 900; font-style: normal; font-display: swap;${geistFullRange} }`
        : "",
      geistLatinUrl
        ? `@font-face { font-family: 'Geist'; src: url('${geistLatinUrl}') format('woff2'); font-weight: 100 900; font-style: normal; font-display: swap; unicode-range: ${GEIST_LATIN_RANGE}; }`
        : "",
      iconsUrl
        ? `@font-face { font-family: 'Material Symbols Outlined'; src: url('${iconsUrl}') format('woff2'); font-style: normal; font-display: swap; }`
        : "",
    ]
      .filter(Boolean)
      .join("\n");
    const fontFaceStyle = fontFace ? `<style>${fontFace}</style>` : "";

    const { analyticsSnippet } = (await vite.ssrLoadModule("/src/lib/analytics.ts")) as {
      analyticsSnippet: () => string;
    };
    const analyticsScripts = analyticsSnippet();

    let shell = readFileSync(resolve(root, "dist/index.html"), "utf-8");
    // Accent and article CSS are injected by plugins/post-content-css.ts; without them every page loses its styling
    if (!shell.includes("--blog-accent:") || !shell.includes(".post-content h2{")) {
      throw new Error("dist/index.html is missing the injected accent or article CSS (plugins/post-content-css.ts)");
    }
    shell = shell.replace("</head>", `${fontPreload}\n${fontFaceStyle}\n</head>`);
    // Same link main.ts adds when there are photos, here so the header has its final size before JS runs
    const { photos } = (await vite.ssrLoadModule("virtual:photos")) as { photos: unknown[] };
    if (photos.length > 0) {
      shell = shell.replace(
        '<a href="/about" data-route="about">',
        '<a href="/photography" data-route="photography">Photography</a>\n          <a href="/about" data-route="about">',
      );
    }
    const shellWithoutAnalytics = shell;
    shell = shell.replace("</body>", `${analyticsScripts}\n</body>`);
    console.log(`Prerendering ${allRoutes.length} routes...`);

    for (const route of allRoutes) {
      const html = route.render();
      const pageTitle = route.meta?.title ? `${route.meta.title} \u2014 ${SITE_TITLE}` : SITE_TITLE;
      const pageUrl = route.id === "home" ? `${SITE_URL}/` : `${SITE_URL}/${route.id}`;

      // Inject content + meta into shell
      let page = (route.analytics === false ? shellWithoutAnalytics : shell).replace(
        /<main id="content">[\s\S]*?<\/main>/,
        () => `<main id="content" data-prerendered>${html}</main>`,
      );
      page = applyPageMeta(page, {
        title: pageTitle,
        url: pageUrl,
        description: route.meta?.description,
        image: route.meta?.image,
        robots: route.meta?.robots,
      });

      // Preload above-the-fold images (e.g. the LCP image). They render inside the
      // ui-image shadow root, which the browser's preload scanner can't see.
      // Browsers without imagesrcset support fall back to href.
      const attr = (v: string) => v.replace(/&/g, "&amp;").replace(/"/g, "&quot;");
      const seen = new Set<string>();
      const imgPreloads = (route.preloadImages?.() ?? [])
        .map((item) => (typeof item === "string" ? { href: item } : item))
        .filter(
          ({ href }) => (href.startsWith("https://") || href.startsWith("/")) && !seen.has(href) && seen.add(href),
        )
        .map(({ href, srcset, sizes, media }) => {
          const responsive = srcset && sizes ? ` imagesrcset="${attr(srcset)}" imagesizes="${attr(sizes)}"` : "";
          const mediaAttr = media ? ` media="${attr(media)}"` : "";
          return `<link rel="preload" href="${attr(href)}"${responsive}${mediaAttr} as="image" fetchpriority="high" />`;
        })
        .join("\n");
      if (imgPreloads) {
        page = page.replace("</head>", `${imgPreloads}\n</head>`);
      }

      // Add wide-layout class for the photography page and its per-photo pages
      if (route.id === "photography" || route.id.startsWith("photography/")) {
        page = page.replace("<body", '<body class="wide-layout"');
      }

      // Write flat files: dist/blog.html (not dist/blog/index.html)
      // Cloudflare Pages serves blog.html for /blog without trailing slash redirect
      if (route.id === "home") {
        writeFileSync(resolve(root, "dist/index.html"), page);
      } else {
        const dir = dirname(resolve(root, "dist", `${route.id}.html`));
        mkdirSync(dir, { recursive: true });
        writeFileSync(resolve(root, "dist", `${route.id}.html`), page);
      }

      const shown = route.id.startsWith("preview/") ? "preview/<token>" : route.id;
      console.log(`  \u2713 /${route.id === "home" ? "" : shown}`);
    }

    // Generate 404.html — Cloudflare Pages serves this for unknown routes
    const { renderNotFound, NOT_FOUND_TITLE, NOT_FOUND_TEXT } = (await vite.ssrLoadModule(
      "/src/pages/not-found.ts",
    )) as {
      renderNotFound: () => string;
      NOT_FOUND_TITLE: string;
      NOT_FOUND_TEXT: string;
    };
    const notFoundHtml = applyPageMeta(
      shell.replace(/<main id="content">[\s\S]*?<\/main>/, () => `<main id="content">${renderNotFound()}</main>`),
      { title: `${NOT_FOUND_TITLE} \u2014 ${SITE_TITLE}`, description: NOT_FOUND_TEXT, robots: "noindex" },
    );
    writeFileSync(resolve(root, "dist/404.html"), notFoundHtml);
    console.log("  \u2713 /404.html");

    // A published post's old preview link goes to the post. 302, not 301: unpublishing brings the preview back.
    const db = getDb();
    const hasToken = await db.execute("SELECT 1 FROM pragma_table_info('posts') WHERE name = 'preview_token'");
    if (hasToken.rows.length) {
      const published = await db.execute(
        "SELECT slug, preview_token FROM posts WHERE status = 'published' AND preview_token IS NOT NULL",
      );
      const rules = published.rows.map((r) => `/preview/${r.preview_token as string} /post/${r.slug as string} 302`);
      writeFileSync(resolve(root, "dist/_redirects"), rules.length ? `${rules.join("\n")}\n` : "");
      console.log(`  \u2713 /_redirects (${rules.length} preview links of published posts)`);
    }

    console.log(`\nPrerendered ${allRoutes.length} pages + 404.`);
  } finally {
    await vite.close();
  }
}

prerender().catch((err) => {
  console.error("Prerender failed:", err);
  process.exit(1);
});
