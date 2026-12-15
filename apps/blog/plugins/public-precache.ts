/**
 * Limits the service worker precache to the public site.
 *
 * The build has one public entry (index.html) and several admin entries.
 * Workbox globs every built .js file, so without this filter every visitor's
 * service worker downloads the admin and editor bundles after the page loads.
 */

import type { Plugin } from "vite";
import type { VitePWAOptions } from "vite-plugin-pwa";

type ManifestTransform = NonNullable<NonNullable<VitePWAOptions["workbox"]>["manifestTransforms"]>[number];

/** Collects the chunks reachable from the public entry, then filters the precache manifest to them. */
export function publicPrecache(entryHtml = "index.html"): { plugin: Plugin; manifestTransform: ManifestTransform } {
  let reachable: Set<string> | null = null;

  const plugin: Plugin = {
    name: "public-precache",
    apply: "build",
    generateBundle(_options, bundle) {
      const entry = Object.values(bundle).find(
        (c) => c.type === "chunk" && c.isEntry && c.facadeModuleId?.endsWith(`/${entryHtml}`),
      );
      if (!entry || entry.type !== "chunk") return;

      const seen = new Set<string>();
      const visit = (fileName: string): void => {
        if (seen.has(fileName)) return;
        seen.add(fileName);
        const chunk = bundle[fileName];
        if (chunk?.type !== "chunk") return;
        for (const f of [...chunk.imports, ...chunk.dynamicImports]) visit(f);
        for (const f of chunk.viteMetadata?.importedCss ?? []) seen.add(f);
        for (const f of chunk.viteMetadata?.importedAssets ?? []) seen.add(f);
      };
      visit(entry.fileName);
      reachable = seen;
    },
  };

  const manifestTransform: ManifestTransform = async (entries) => {
    if (!reachable) return { manifest: entries, warnings: ["public-precache: entry not found, precaching everything"] };
    const keep = reachable;
    // JS is filtered by reachability; CSS and fonts stay, they are shared and small.
    return { manifest: entries.filter((e) => !e.url.endsWith(".js") || keep.has(e.url)) };
  };

  return { plugin, manifestTransform };
}
