// Pure decisions for the service worker: which strategy a request gets, cache names,
// what may be cached and how saved responses are marked. src/sw/worker.ts wires these to
// the worker events and scripts/build-sw.mjs inlines this file (and ./brand) into
// public/sw.js, so it may import only from ./brand and must stay free of side effects.
// The browser app imports the header helpers to show the "saved data" notice.

import { ICONS, MANIFEST_URL, OFFLINE_URL } from './brand';

export type Strategy =
  /** Not handled by the worker: the browser goes straight to the network. */
  | 'bypass'
  /** Page loads: network first, then the saved page, then /offline. */
  | 'navigate'
  /** Hashed build assets and fonts: cache first, they never change under one URL. */
  | 'static'
  /** API reads: network first with a timeout, then the last saved response. */
  | 'api'
  /** Precached shell files (icons, manifest, offline page): cache first. */
  | 'shell';

export interface RequestFacts {
  readonly method: string;
  readonly url: string;
  readonly mode: string;
  /** Next's client router sends RSC: 1 for flight payloads. */
  readonly isRsc: boolean;
}

export const CACHE_PREFIX = 'gk-';
export const API_TIMEOUT_MS = 4_000;
export const NAVIGATION_TIMEOUT_MS = 6_000;
export const MAX_DATA_ENTRIES = 80;
export const MAX_PAGE_ENTRIES = 30;

/** Set on a response served from the worker's cache instead of the network. */
export const FROM_CACHE_HEADER = 'X-GK-From-Cache';
/** When the saved copy was fetched from the server (ISO 8601). */
export const SAVED_AT_HEADER = 'X-GK-Saved-At';

export const PRECACHE_URLS: ReadonlyArray<string> = [
  OFFLINE_URL,
  MANIFEST_URL,
  ICONS.any192,
  ICONS.any512,
  ICONS.maskable512,
  ICONS.apple,
  ICONS.svg,
  ICONS.favicon,
];

/**
 * API reads the worker never caches. Health must reflect the live server. Weather already
 * has its own server-side cache, stale marking and "unavailable" copy (12-hour limit); a
 * second layer here would show old forecasts past that limit, so it is left alone.
 */
export const NETWORK_ONLY_API: ReadonlySet<string> = new Set(['/api/health', '/api/weather']);

export interface CacheNames {
  readonly shell: string;
  readonly static: string;
  readonly pages: string;
  readonly data: string;
}

export function cacheNames(version: string): CacheNames {
  return {
    shell: `${CACHE_PREFIX}shell-${version}`,
    static: `${CACHE_PREFIX}static-${version}`,
    pages: `${CACHE_PREFIX}pages-${version}`,
    data: `${CACHE_PREFIX}data-${version}`,
  };
}

/** Our caches from other versions; caches owned by anything else are left alone. */
export function staleCacheNames(existing: ReadonlyArray<string>, version: string): ReadonlyArray<string> {
  const current = new Set(Object.values(cacheNames(version)));
  return existing.filter((name) => name.startsWith(CACHE_PREFIX) && !current.has(name));
}

export function chooseStrategy(request: RequestFacts, origin: string): Strategy {
  // Writes always go to the network; nothing that changes data is ever replayed or faked.
  if (request.method !== 'GET') return 'bypass';
  const url = new URL(request.url);
  if (url.origin !== origin) return 'bypass';
  // Flight payloads vary by router state. If one fails, Next falls back to a full page
  // load, which the navigate strategy handles.
  if (request.isRsc || url.searchParams.has('_rsc')) return 'bypass';
  if (request.mode === 'navigate') return 'navigate';
  if (url.pathname.startsWith('/api/')) return NETWORK_ONLY_API.has(url.pathname) ? 'bypass' : 'api';
  if (url.pathname.startsWith('/_next/static/')) return 'static';
  if (PRECACHE_URLS.includes(url.pathname)) return 'shell';
  return 'bypass';
}

export interface ResponseFacts {
  readonly status: number;
  readonly type: string;
  readonly redirected: boolean;
  readonly contentType: string | null;
}

/** Only complete same-origin 200s are saved; errors and redirects never are. */
export function isCacheable(response: ResponseFacts): boolean {
  return response.status === 200 && (response.type === 'basic' || response.type === 'default') && !response.redirected;
}

export function isCacheablePage(response: ResponseFacts): boolean {
  return isCacheable(response) && (response.contentType ?? '').includes('text/html');
}

/** Hashed build assets referenced by a page, so /offline works before any visit. */
export function extractStaticAssets(html: string): ReadonlyArray<string> {
  const found = new Set<string>();
  for (const match of html.matchAll(/(?:href|src)="(\/_next\/static\/[^"#]+)"/g)) {
    if (match[1]) found.add(match[1].replaceAll('&amp;', '&'));
  }
  return [...found];
}

/** Oldest keys to delete so a cache holds at most `max` entries (keys are in insertion order). */
export function entriesToEvict<T>(keys: ReadonlyArray<T>, max: number): ReadonlyArray<T> {
  return keys.length > max ? keys.slice(0, keys.length - max) : [];
}

type HeaderSource = { forEach(callback: (value: string, key: string) => void): void };

function copyHeaders(source: HeaderSource): Headers {
  const headers = new Headers();
  source.forEach((value, key) => headers.set(key, value));
  return headers;
}

/** Headers for the copy kept in the cache: the original plus when it was fetched. */
export function headersForSaving(source: HeaderSource, savedAt: Date): Headers {
  const headers = copyHeaders(source);
  headers.set(SAVED_AT_HEADER, savedAt.toISOString());
  return headers;
}

/** Headers for a saved copy served instead of the network. */
export function headersForServingSaved(source: HeaderSource): Headers {
  const headers = copyHeaders(source);
  headers.set(FROM_CACHE_HEADER, '1');
  return headers;
}

export interface CacheMark {
  readonly fromCache: boolean;
  readonly savedAt: string | null;
}

export function readCacheMark(headers: { get(name: string): string | null }): CacheMark {
  const fromCache = headers.get(FROM_CACHE_HEADER) === '1';
  const savedAt = headers.get(SAVED_AT_HEADER);
  return { fromCache, savedAt: fromCache && savedAt && !Number.isNaN(Date.parse(savedAt)) ? savedAt : null };
}

export const OFFLINE_ERROR_CODE = 'offline';

/** The API error envelope for a read that failed with nothing saved on this device. */
export function offlineApiBody(): { error: { code: string; message: string; details: [] } } {
  return {
    error: {
      code: OFFLINE_ERROR_CODE,
      message: "You're offline and this hasn't been saved on this device yet. Reconnect and try again.",
      details: [],
    },
  };
}

export const SKIP_WAITING = 'SKIP_WAITING';

export function isSkipWaitingMessage(data: unknown): boolean {
  return typeof data === 'object' && data !== null && 'type' in data && data.type === SKIP_WAITING;
}
