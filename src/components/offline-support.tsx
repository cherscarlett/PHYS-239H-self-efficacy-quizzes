"use client";

import { useEffect } from "react";

const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
const staticAssetPrefix = `${basePath}/_next/static/`;

const pageUrl = (route: string) => `${basePath}${route.endsWith("/") ? route : `${route}/`}`;

/** Register an offline service worker on production builds. No visual UI. */
export function OfflineSupport({ quizPaths }: { quizPaths: string[] }) {
  useEffect(() => {
    // Service workers don't play nicely with Next.js development hot reload.
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;

    let cancelled = false;
    async function register() {
      try {
        await navigator.serviceWorker.register(`${basePath}/sw.js`, { updateViaCache: "none" });
        const registration = await navigator.serviceWorker.ready;
        if (cancelled || !registration.active) return;

        // Seed the offline cache with routes and JS/CSS resources already loaded.
        const assetUrls = new Set<string>();
        const addAsset = (url: string) => {
          const parsed = new URL(url, location.href);
          if (parsed.origin === location.origin && parsed.pathname.startsWith(staticAssetPrefix)) {
            assetUrls.add(parsed.pathname);
          }
        };
        document.querySelectorAll<HTMLScriptElement>("script[src]").forEach((el) => addAsset(el.src));
        document.querySelectorAll<HTMLLinkElement>("link[href]").forEach((el) => addAsset(el.href));
        performance.getEntriesByType("resource").forEach((entry) => addAsset(entry.name));

        registration.active.postMessage({
          type: "WARM_QUIZ_CACHE",
          routes: [pageUrl("/"), pageUrl("/playground"), location.pathname, ...quizPaths.map(pageUrl)],
          assets: [...assetUrls],
        });
      } catch {
        // Offline caching is optional; quizzes continue working if unavailable.
      }
    }
    void register();
    return () => { cancelled = true; };
  }, [quizPaths]);

  return null;
}
