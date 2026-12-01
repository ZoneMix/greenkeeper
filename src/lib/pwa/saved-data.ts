// Tracks whether the data on screen came from the service worker's saved copies, so the
// layout can say "Showing saved data from <time>". api-client records every GET; the
// notice clears the record when the page changes.

import { APP_TIMEZONE } from '../domain/constants';
import { readCacheMark, type CacheMark } from './sw-routing';

type Listener = () => void;

export interface SavedDataState {
  /** True when at least one read on this page was answered from the device's cache. */
  readonly fromCache: boolean;
  /** The oldest save time among those reads, when known. */
  readonly savedAt: string | null;
}

const LIVE: SavedDataState = { fromCache: false, savedAt: null };

let entries: ReadonlyMap<string, CacheMark> = new Map();
let snapshot: SavedDataState = LIVE;
const listeners = new Set<Listener>();

export function summarize(marks: Iterable<CacheMark>): SavedDataState {
  let fromCache = false;
  let savedAt: string | null = null;
  for (const mark of marks) {
    if (!mark.fromCache) continue;
    fromCache = true;
    if (mark.savedAt !== null && (savedAt === null || Date.parse(mark.savedAt) < Date.parse(savedAt))) savedAt = mark.savedAt;
  }
  return fromCache ? { fromCache, savedAt } : LIVE;
}

function publish(next: ReadonlyMap<string, CacheMark>): void {
  entries = next;
  const summary = summarize(next.values());
  if (summary.fromCache === snapshot.fromCache && summary.savedAt === snapshot.savedAt) return;
  snapshot = summary;
  listeners.forEach((listener) => listener());
}

export function recordApiRead(url: string, headers: { get(name: string): string | null }): void {
  publish(new Map(entries).set(url, readCacheMark(headers)));
}

export function clearSavedData(): void {
  publish(new Map());
}

export function subscribeSavedData(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export const getSavedData = (): SavedDataState => snapshot;
export const getLiveData = (): SavedDataState => LIVE;

/** "Oct 17, 3:15 PM" in the lawn's own time zone. */
export function formatSavedAt(iso: string): string {
  return new Date(iso).toLocaleString('en-US', {
    timeZone: APP_TIMEZONE,
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

/** The notice text; null when everything on screen came live from the server. */
export function savedDataMessage(state: SavedDataState, online: boolean): string | null {
  if (!state.fromCache) return null;
  const from = state.savedAt ? ` from ${formatSavedAt(state.savedAt)}` : '';
  const why = online ? "The server isn't answering, so this page is showing saved data" : "You're offline. Showing saved data";
  return `${why}${from}. Changes can't be saved until the connection is back.`;
}
