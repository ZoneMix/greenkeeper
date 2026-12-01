import { describe, expect, it } from 'vitest';
import {
  FROM_CACHE_HEADER,
  PRECACHE_URLS,
  SAVED_AT_HEADER,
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
  readCacheMark,
  staleCacheNames,
  type RequestFacts,
} from '@/lib/pwa/sw-routing';

const ORIGIN = 'https://lawn.example';

function req(path: string, overrides: Partial<RequestFacts> = {}): RequestFacts {
  return { method: 'GET', url: `${ORIGIN}${path}`, mode: 'cors', isRsc: false, ...overrides };
}

describe('chooseStrategy', () => {
  it('never handles writes, whatever the path', () => {
    for (const method of ['POST', 'PUT', 'PATCH', 'DELETE']) {
      expect(chooseStrategy(req('/api/tasks', { method }), ORIGIN)).toBe('bypass');
      expect(chooseStrategy(req('/', { method, mode: 'navigate' }), ORIGIN)).toBe('bypass');
    }
  });

  it('sends page loads network first', () => {
    expect(chooseStrategy(req('/calendar', { mode: 'navigate' }), ORIGIN)).toBe('navigate');
    expect(chooseStrategy(req('/', { mode: 'navigate' }), ORIGIN)).toBe('navigate');
  });

  it('saves API reads but leaves health and weather to the server', () => {
    expect(chooseStrategy(req('/api/dashboard'), ORIGIN)).toBe('api');
    expect(chooseStrategy(req('/api/tasks?month=2027-05'), ORIGIN)).toBe('api');
    expect(chooseStrategy(req('/api/health'), ORIGIN)).toBe('bypass');
    expect(chooseStrategy(req('/api/weather'), ORIGIN)).toBe('bypass');
  });

  it('serves hashed build assets and fonts cache first', () => {
    expect(chooseStrategy(req('/_next/static/chunks/app-1a2b.js', { mode: 'no-cors' }), ORIGIN)).toBe('static');
    expect(chooseStrategy(req('/_next/static/media/bricolage-latin.woff2'), ORIGIN)).toBe('static');
  });

  it('serves precached shell files from the shell cache, query strings included', () => {
    for (const url of PRECACHE_URLS) expect(chooseStrategy(req(url), ORIGIN)).toBe('shell');
    expect(chooseStrategy(req('/icon.svg?icon.0b1c2d'), ORIGIN)).toBe('shell');
  });

  it('leaves router payloads, other origins and unknown files alone', () => {
    expect(chooseStrategy(req('/calendar?_rsc=abc'), ORIGIN)).toBe('bypass');
    expect(chooseStrategy(req('/calendar', { isRsc: true }), ORIGIN)).toBe('bypass');
    expect(chooseStrategy({ ...req('/'), url: 'https://api.open-meteo.com/v1/forecast' }, ORIGIN)).toBe('bypass');
    expect(chooseStrategy(req('/robots.txt'), ORIGIN)).toBe('bypass');
  });
});

describe('cache names', () => {
  it('versions every cache', () => {
    expect(cacheNames('1.0.0-abc')).toEqual({
      shell: 'gk-shell-1.0.0-abc',
      static: 'gk-static-1.0.0-abc',
      pages: 'gk-pages-1.0.0-abc',
      data: 'gk-data-1.0.0-abc',
    });
  });

  it('deletes only our caches from other versions', () => {
    const existing = ['gk-shell-v1', 'gk-data-v1', 'gk-shell-v2', 'gk-static-v2', 'someone-else'];
    expect(staleCacheNames(existing, 'v2')).toEqual(['gk-shell-v1', 'gk-data-v1']);
  });

  it('evicts the oldest entries beyond the limit', () => {
    expect(entriesToEvict(['a', 'b', 'c', 'd'], 2)).toEqual(['a', 'b']);
    expect(entriesToEvict(['a'], 2)).toEqual([]);
  });
});

describe('what may be cached', () => {
  const ok = { status: 200, type: 'basic', redirected: false, contentType: 'application/json' } as const;

  it('keeps complete same-origin 200s only', () => {
    expect(isCacheable(ok)).toBe(true);
    expect(isCacheable({ ...ok, status: 503 })).toBe(false);
    expect(isCacheable({ ...ok, status: 404 })).toBe(false);
    expect(isCacheable({ ...ok, type: 'opaque', status: 0 })).toBe(false);
    expect(isCacheable({ ...ok, redirected: true })).toBe(false);
  });

  it('keeps HTML pages only', () => {
    expect(isCacheablePage({ ...ok, contentType: 'text/html; charset=utf-8' })).toBe(true);
    expect(isCacheablePage(ok)).toBe(false);
  });

  it('finds the build assets a page needs', () => {
    const html =
      '<link rel="stylesheet" href="/_next/static/css/a1.css"/><script src="/_next/static/chunks/b2.js" async></script>' +
      '<script src="/_next/static/chunks/b2.js"></script><img src="/icons/icon-192.png"/><a href="/_next/static/x.js?v=1&amp;w=2">';
    expect(extractStaticAssets(html)).toEqual(['/_next/static/css/a1.css', '/_next/static/chunks/b2.js', '/_next/static/x.js?v=1&w=2']);
  });
});

describe('saved response marking', () => {
  it('stamps saved copies and marks them when served', () => {
    const saved = headersForSaving(new Headers({ 'Content-Type': 'application/json' }), new Date('2026-10-17T20:15:00Z'));
    expect(saved.get(SAVED_AT_HEADER)).toBe('2026-10-17T20:15:00.000Z');
    expect(saved.get('Content-Type')).toBe('application/json');
    const served = headersForServingSaved(saved);
    expect(served.get(FROM_CACHE_HEADER)).toBe('1');
    expect(readCacheMark(served)).toEqual({ fromCache: true, savedAt: '2026-10-17T20:15:00.000Z' });
  });

  it('treats live responses and bad timestamps as unmarked', () => {
    expect(readCacheMark(new Headers({ [SAVED_AT_HEADER]: '2026-10-17T20:15:00.000Z' }))).toEqual({ fromCache: false, savedAt: null });
    expect(readCacheMark(new Headers({ [FROM_CACHE_HEADER]: '1', [SAVED_AT_HEADER]: 'yesterday-ish' }))).toEqual({
      fromCache: true,
      savedAt: null,
    });
  });

  it('answers an unsaved offline read with the standard error envelope', () => {
    const body = offlineApiBody();
    expect(body.error.code).toBe('offline');
    expect(body.error.details).toEqual([]);
    expect(body.error.message).toMatch(/offline/);
  });
});

describe('messages from the page', () => {
  it('accepts only the skip-waiting message', () => {
    expect(isSkipWaitingMessage({ type: 'SKIP_WAITING' })).toBe(true);
    expect(isSkipWaitingMessage('SKIP_WAITING')).toBe(false);
    expect(isSkipWaitingMessage({ type: 'OTHER' })).toBe(false);
    expect(isSkipWaitingMessage(null)).toBe(false);
  });
});
