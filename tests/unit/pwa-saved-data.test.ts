import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiClientError, api, networkErrorMessage } from '@/lib/api-client';
import {
  clearSavedData,
  getSavedData,
  recordApiRead,
  savedDataMessage,
  subscribeSavedData,
  summarize,
} from '@/lib/pwa/saved-data';
import { FROM_CACHE_HEADER, SAVED_AT_HEADER } from '@/lib/pwa/sw-routing';

const EARLY = '2026-10-17T15:00:00.000Z';
const LATE = '2026-10-17T20:15:00.000Z';
const fromCache = (savedAt: string) => new Headers({ [FROM_CACHE_HEADER]: '1', [SAVED_AT_HEADER]: savedAt });

afterEach(() => {
  clearSavedData();
  vi.unstubAllGlobals();
});

describe('saved data record', () => {
  it('reports the oldest saved time among cached reads', () => {
    expect(
      summarize([
        { fromCache: true, savedAt: LATE },
        { fromCache: false, savedAt: null },
        { fromCache: true, savedAt: EARLY },
      ]),
    ).toEqual({ fromCache: true, savedAt: EARLY });
    expect(summarize([{ fromCache: false, savedAt: null }])).toEqual({ fromCache: false, savedAt: null });
  });

  it('notifies on change, and a live answer replaces a saved one', () => {
    const listener = vi.fn();
    const unsubscribe = subscribeSavedData(listener);
    recordApiRead('/api/dashboard', fromCache(LATE));
    expect(getSavedData()).toEqual({ fromCache: true, savedAt: LATE });
    recordApiRead('/api/dashboard', new Headers());
    expect(getSavedData().fromCache).toBe(false);
    expect(listener).toHaveBeenCalledTimes(2);
    unsubscribe();
  });

  it('words the notice for offline and for an unresponsive server', () => {
    const state = { fromCache: true, savedAt: LATE };
    expect(savedDataMessage(state, false)).toBe(
      "You're offline. Showing saved data from Oct 17, 3:15 PM. Changes can't be saved until the connection is back.",
    );
    expect(savedDataMessage(state, true)).toMatch(/^The server isn't answering/);
    expect(savedDataMessage({ fromCache: true, savedAt: null }, false)).toBe(
      "You're offline. Showing saved data. Changes can't be saved until the connection is back.",
    );
    expect(savedDataMessage({ fromCache: false, savedAt: null }, false)).toBeNull();
  });
});

describe('api client offline behaviour', () => {
  it('says plainly that an offline write was not saved', async () => {
    vi.stubGlobal('navigator', { onLine: false });
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    const attempt = api.tasks.create({ title: 'Edge', category: 'mowing', scheduled_date: '2027-05-01' });
    await expect(attempt).rejects.toBeInstanceOf(ApiClientError);
    await expect(attempt).rejects.toThrow("You're offline, so this change was not saved.");
  });

  it('records reads the worker answered from its cache', async () => {
    const body = JSON.stringify({ data: { ok: true } });
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(body, { status: 200, headers: fromCache(EARLY) })));
    await api.settings.get();
    expect(getSavedData()).toEqual({ fromCache: true, savedAt: EARLY });
  });

  it('keeps the old wording when merely unreachable', () => {
    expect(networkErrorMessage('GET', false)).toBe('Could not reach Greenkeeper. Check that the app is running.');
    expect(networkErrorMessage('PATCH', false)).toMatch(/this change was not saved/);
    expect(networkErrorMessage('GET', true)).toMatch(/^You're offline/);
  });
});
