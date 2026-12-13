import { GA_MEASUREMENT_ID, SITE_URL } from "../config.js";

const AHREFS_ANALYTICS_KEY = "rIT8Ie5siYYFl5VWI52zlw";

/** Inline loader for Google Analytics and Ahrefs, injected into every prerendered page. */
export function analyticsSnippet(): string {
  const host = new URL(SITE_URL).hostname;
  return `<script>
  (function () {
    if (location.hostname !== ${JSON.stringify(host)} || navigator.webdriver) return;
    window.dataLayer = window.dataLayer || [];
    window.gtag = function () {
      window.dataLayer.push(arguments);
    };
    window.gtag("js", new Date());
    window.gtag("config", ${JSON.stringify(GA_MEASUREMENT_ID)});
    function load(src, attrs) {
      var s = document.createElement("script");
      s.async = true;
      s.src = src;
      for (var k in attrs) s.setAttribute(k, attrs[k]);
      document.head.appendChild(s);
    }
    load("https://www.googletagmanager.com/gtag/js?id=" + ${JSON.stringify(GA_MEASUREMENT_ID)}, {});
    load("https://analytics.ahrefs.com/analytics.js", { "data-key": ${JSON.stringify(AHREFS_ANALYTICS_KEY)} });
  })();
</script>`;
}
