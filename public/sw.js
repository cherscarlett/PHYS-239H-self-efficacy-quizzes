/* Offline asset and page cache. Quiz progress is mirrored into Web Storage in
 * the page: service workers cannot access sessionStorage or localStorage. */
const CACHE_VERSION = "v1";
const PAGE_CACHE = `quiz-offline-pages-${CACHE_VERSION}`;
const ASSET_CACHE = `quiz-offline-assets-${CACHE_VERSION}`;
const CACHE_PREFIX = "quiz-offline-";
const BASE = new URL("./", self.location.href).pathname;
const STATIC_PREFIX = `${BASE}_next/static/`;
const OFFLINE_PAGE = `${BASE}offline.html`;

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(PAGE_CACHE);
    // Offline fallback is available even if the initial document fetch fails.
    await Promise.allSettled([cache.add(OFFLINE_PAGE), cache.add(BASE)]);
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter((name) => name.startsWith(CACHE_PREFIX) &&
      name !== PAGE_CACHE && name !== ASSET_CACHE).map((name) => caches.delete(name)));
    await self.clients.claim();
  })());
});

function sameOriginPath(input) {
  try {
    const url = new URL(input, self.location.origin);
    if (url.origin !== self.location.origin || !url.pathname.startsWith(BASE)) return null;
    if (url.pathname.startsWith(`${BASE}api/`) || url.pathname === self.location.pathname) return null;
    if (url.searchParams.has("_rsc") || url.searchParams.has("__rsc")) return null;
    return url.pathname;
  } catch {
    return null;
  }
}

function findFontAssets(css, cssPath) {
  const fonts = new Set();
  for (const match of css.matchAll(/url\(\s*["']?([^"')]+)["']?\s*\)/gi)) {
    const candidate = new URL(match[1], new URL(cssPath, self.location.origin));
    const path = sameOriginPath(candidate.href);
    if (path?.startsWith(STATIC_PREFIX) && /\.(woff2?|ttf|otf)$/.test(path)) fonts.add(path);
  }
  return [...fonts];
}

async function cacheAsset(path) {
  if (!path.startsWith(STATIC_PREFIX)) return;
  const cache = await caches.open(ASSET_CACHE);
  let response = await cache.match(path);
  if (!response) {
    response = await fetch(path);
    if (!response.ok) return;
    await cache.put(path, response.clone());
  }
  // KaTeX CSS references font files; pre-cache those for offline math rendering.
  if (path.endsWith(".css")) {
    const css = await response.text();
    await Promise.allSettled(findFontAssets(css, path).map(cacheAsset));
  }
}

function findStaticAssets(html) {
  const assets = new Set();
  const tags = html.matchAll(/<(?:script|link)\b[^>]*(?:src|href)=["']([^"']+)["'][^>]*>/gi);
  for (const match of tags) {
    const path = sameOriginPath(match[1].replace(/&amp;/g, "&"));
    if (path?.startsWith(STATIC_PREFIX)) assets.add(path);
  }
  return [...assets];
}

async function cachePage(path) {
  const cache = await caches.open(PAGE_CACHE);
  if (await cache.match(path)) return;
  const response = await fetch(path, { headers: { Accept: "text/html" } });
  if (!response.ok || response.redirected ||
      !response.headers.get("content-type")?.includes("text/html")) return;
  await cache.put(path, response.clone());
  const html = await response.text();
  await Promise.allSettled(findStaticAssets(html).map(cacheAsset));
}

self.addEventListener("message", (event) => {
  if (event.data?.type !== "WARM_QUIZ_CACHE") return;
  const { routes, assets } = event.data;
  if (!Array.isArray(routes) || !Array.isArray(assets)) return;
  const pages = [...new Set(routes.slice(0, 100).map(sameOriginPath).filter(Boolean))];
  const staticPaths = [...new Set(assets.slice(0, 300).map(sameOriginPath).filter(Boolean))];
  event.waitUntil(Promise.allSettled([
    ...pages.map(cachePage),
    ...staticPaths.map(cacheAsset),
  ]));
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const path = sameOriginPath(request.url);
  if (!path) return;

  if (request.mode === "navigate") {
    event.respondWith((async () => {
      try {
        const response = await fetch(request);
        if (response.ok && response.headers.get("content-type")?.includes("text/html")) {
          const cache = await caches.open(PAGE_CACHE);
          await cache.put(path, response.clone());
        }
        return response;
      } catch {
        const cache = await caches.open(PAGE_CACHE);
        return (await cache.match(path)) || (await cache.match(OFFLINE_PAGE)) || Response.error();
      }
    })());
    return;
  }

  if (path.startsWith(STATIC_PREFIX)) {
    event.respondWith((async () => {
      const cache = await caches.open(ASSET_CACHE);
      const cached = await cache.match(path);
      if (cached) return cached;
      const response = await fetch(request);
      if (response.ok) await cache.put(path, response.clone());
      return response;
    })());
  }
});
