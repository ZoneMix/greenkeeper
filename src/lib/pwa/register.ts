// Registers /sw.js and reports when a new version is waiting or takes over. Browser only.

import { SKIP_WAITING } from './sw-routing';

export const SERVICE_WORKER_URL = '/sw.js';
/** How often a long-open tab checks for a new version when it comes back into view. */
const UPDATE_CHECK_INTERVAL_MS = 60 * 60 * 1000;

export interface RegistrationHandlers {
  readonly onWaiting: (worker: ServiceWorker) => void;
  readonly onControllerChange: () => void;
  readonly onError: (error: unknown) => void;
}

/** Only production builds register; `next dev` would cache stale chunks. */
export const serviceWorkerEnabled = (): boolean =>
  process.env.NODE_ENV === 'production' && typeof navigator !== 'undefined' && 'serviceWorker' in navigator;

function watchInstalling(registration: ServiceWorkerRegistration, onWaiting: (worker: ServiceWorker) => void): void {
  const worker = registration.installing;
  if (!worker) return;
  worker.addEventListener('statechange', () => {
    if (worker.state === 'installed' && registration.waiting === worker) onWaiting(worker);
  });
}

/** Registers the worker and wires its events. Returns a cleanup function. */
export function registerServiceWorker(handlers: RegistrationHandlers): () => void {
  const container = navigator.serviceWorker;
  let registration: ServiceWorkerRegistration | null = null;
  let lastCheck = Date.now();
  let stopped = false;

  const onControllerChange = (): void => handlers.onControllerChange();
  const onVisible = (): void => {
    if (document.visibilityState !== 'visible' || !registration) return;
    if (Date.now() - lastCheck < UPDATE_CHECK_INTERVAL_MS) return;
    lastCheck = Date.now();
    registration.update().catch(handlers.onError);
  };

  container.addEventListener('controllerchange', onControllerChange);
  document.addEventListener('visibilitychange', onVisible);

  container
    .register(SERVICE_WORKER_URL, { scope: '/', updateViaCache: 'none' })
    .then((reg) => {
      if (stopped) return;
      registration = reg;
      if (reg.waiting) handlers.onWaiting(reg.waiting);
      watchInstalling(reg, handlers.onWaiting);
      reg.addEventListener('updatefound', () => watchInstalling(reg, handlers.onWaiting));
    })
    .catch(handlers.onError);

  return () => {
    stopped = true;
    container.removeEventListener('controllerchange', onControllerChange);
    document.removeEventListener('visibilitychange', onVisible);
  };
}

/**
 * In `next dev`, removes a worker left behind by a production build on the same origin
 * (localhost), which would otherwise serve cached chunks over fresh dev code.
 */
export function unregisterInDevelopment(onError: (error: unknown) => void): void {
  if (process.env.NODE_ENV === 'production' || typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
  navigator.serviceWorker
    .getRegistrations()
    .then((registrations) => Promise.all(registrations.map((registration) => registration.unregister())))
    .catch(onError);
}

export function activateWaiting(worker: ServiceWorker): void {
  worker.postMessage({ type: SKIP_WAITING });
}
