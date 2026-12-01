// GreenKeeper service worker. scripts/build-sw.mjs compiles this file together with
// src/lib/pwa/sw-routing.ts and brand.ts into public/sw.js and defines SW_VERSION.
// Typechecked on its own (tsconfig.sw.json) because it runs in a worker, not a page.

import { OFFLINE_URL } from '../lib/pwa/brand';
import {
  API_TIMEOUT_MS,
  MAX_DATA_ENTRIES,
  MAX_PAGE_ENTRIES,
  NAVIGATION_TIMEOUT_MS,
  PRECACHE_URLS,
  cacheNames,
  chooseStrategy,
  entriesToEvict,
  extractStaticAssets,
  headersForSaving,
  headersForServingSaved,
  isCacheable,
  isCacheablePage,
  isSkipWaitingMessage,
  offlineApiBody,
  staleCacheNames,
  type ResponseFacts,
} from '../lib/pwa/sw-routing';

declare const SW_VERSION: string;
declare const self: ServiceWorkerGlobalScope;

const CACHES = cacheNames(SW_VERSION);
const NO_STORE = { 'Cache-Control': 'no-store' } as const;

function facts(response: Response): ResponseFacts {
  return {
    status: response.status,
    type: response.type,
    redirected: response.redirected,
    contentType: response.headers.get('Content-Type'),
  };
}

function rejectAfter(ms: number): Promise<never> {
  return new Promise((_, reject) => setTimeout(() => reject(new Error(`No response within ${ms} ms`)), ms));
}

async function trim(cacheName: string, max: number): Promise<void> {
  const cache = await caches.open(cacheName);
  const keys = await cache.keys();
  await Promise.all(entriesToEvict(keys, max).map((key) => cache.delete(key)));
}

/** Saves a copy with the time it was fetched, so the page can say how old it is. */
async function save(cacheName: string, request: Request, response: Response, max: number): Promise<void> {
  const body = await response.blob();
  const copy = new Response(body, {
    status: response.status,
    statusText: response.statusText,
    headers: headersForSaving(response.headers, new Date()),
  });
  const cache = await caches.open(cacheName);
  await cache.put(request, copy);
  await trim(cacheName, max);
}

async function precache(): Promise<void> {
  const shell = await caches.open(CACHES.shell);
  // cache: 'reload' skips the HTTP cache so a new version never precaches old files.
  await shell.addAll(PRECACHE_URLS.map((url) => new Request(url, { cache: 'reload' })));
  // Best effort: the offline page's own CSS and scripts, so it is styled on first use.
  const offline = await shell.match(OFFLINE_URL);
  if (!offline) return;
  const assets = extractStaticAssets(await offline.text());
  const staticCache = await caches.open(CACHES.static);
  const results = await Promise.allSettled(assets.map((asset) => staticCache.add(asset)));
  const failed = results.filter((result) => result.status === 'rejected').length;
  if (failed > 0) console.warn(`[sw] ${failed} of ${assets.length} offline page assets were not precached`);
}

async function removeOldCaches(): Promise<void> {
  const stale = staleCacheNames(await caches.keys(), SW_VERSION);
  await Promise.all(stale.map((name) => caches.delete(name)));
}

async function cacheFirst(event: FetchEvent, cacheName: string, ignoreSearch = false): Promise<Response> {
  const cached = await caches.match(event.request, { cacheName, ignoreSearch });
  if (cached) return cached;
  const response = await fetch(event.request);
  if (isCacheable(facts(response))) {
    const cache = await caches.open(cacheName);
    event.waitUntil(cache.put(event.request, response.clone()));
  }
  return response;
}

async function navigate(event: FetchEvent): Promise<Response> {
  const network = fetch(event.request);
  try {
    const response = await Promise.race([network, rejectAfter(NAVIGATION_TIMEOUT_MS)]);
    if (isCacheablePage(facts(response))) {
      event.waitUntil(save(CACHES.pages, event.request, response.clone(), MAX_PAGE_ENTRIES));
    }
    return response;
  } catch {
    network.catch(() => undefined);
    const options = { cacheName: CACHES.pages, ignoreVary: true };
    const saved =
      (await caches.match(event.request, options)) ??
      (await caches.match(event.request, { ...options, ignoreSearch: true })) ??
      (await caches.match(OFFLINE_URL, { cacheName: CACHES.shell, ignoreVary: true }));
    return saved ?? new Response("You're offline and GreenKeeper has no saved copy of this page.", { status: 503, headers: NO_STORE });
  }
}

async function apiRead(event: FetchEvent): Promise<Response> {
  const network = fetch(event.request).then((response) => {
    // Saved even if it arrives after the timeout, so the next offline read is fresher.
    if (isCacheable(facts(response))) {
      event.waitUntil(save(CACHES.data, event.request, response.clone(), MAX_DATA_ENTRIES));
    }
    return response;
  });
  event.waitUntil(network.then(() => undefined, () => undefined));
  try {
    // Any server answer, including errors such as 503 weather_unavailable, is passed on.
    return await Promise.race([network, rejectAfter(API_TIMEOUT_MS)]);
  } catch {
    const saved = await caches.match(event.request, { cacheName: CACHES.data });
    if (saved) {
      return new Response(saved.body, { status: saved.status, statusText: saved.statusText, headers: headersForServingSaved(saved.headers) });
    }
    // new Response rather than Response.json: the static helper is missing before iOS 17.
    return new Response(JSON.stringify(offlineApiBody()), {
      status: 503,
      headers: { ...NO_STORE, 'Content-Type': 'application/json' },
    });
  }
}

self.addEventListener('install', (event) => {
  // No skipWaiting here: a new version waits until the page asks for it.
  event.waitUntil(precache());
});

self.addEventListener('activate', (event) => {
  event.waitUntil(removeOldCaches().then(() => self.clients.claim()));
});

self.addEventListener('message', (event) => {
  if (isSkipWaitingMessage(event.data)) void self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const strategy = chooseStrategy(
    { method: request.method, url: request.url, mode: request.mode, isRsc: request.headers.get('RSC') === '1' },
    self.location.origin,
  );
  switch (strategy) {
    case 'navigate':
      event.respondWith(navigate(event));
      return;
    case 'api':
      event.respondWith(apiRead(event));
      return;
    case 'static':
      event.respondWith(cacheFirst(event, CACHES.static));
      return;
    case 'shell':
      event.respondWith(cacheFirst(event, CACHES.shell, true));
      return;
    case 'bypass':
      return;
  }
});
