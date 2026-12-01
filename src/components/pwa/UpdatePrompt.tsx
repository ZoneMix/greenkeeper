'use client';

import { useEffect, useReducer, useRef } from 'react';
import { activateWaiting, registerServiceWorker, serviceWorkerEnabled, unregisterInDevelopment } from '@/lib/pwa/register';
import { initialUpdateState, isPromptVisible, updateReducer } from '@/lib/pwa/update-state';
import { Icon } from '../ui/Icon';

const MAIN_ID = 'main';

const wasControlledAtLoad = (): boolean =>
  typeof navigator !== 'undefined' && 'serviceWorker' in navigator && navigator.serviceWorker.controller !== null;

/**
 * Registers the service worker (production builds only) and, when a new version is
 * waiting, offers to reload into it. Nothing activates until the user says so.
 */
export function UpdatePrompt() {
  const [state, dispatch] = useReducer(updateReducer, undefined, () => initialUpdateState(wasControlledAtLoad()));
  const waiting = useRef<ServiceWorker | null>(null);

  useEffect(() => {
    const onError = (error: unknown): void => console.warn('[pwa] service worker registration failed', error);
    if (!serviceWorkerEnabled()) {
      unregisterInDevelopment(onError);
      return;
    }
    return registerServiceWorker({
      onWaiting: (worker) => {
        waiting.current = worker;
        dispatch({ type: 'waiting' });
      },
      onControllerChange: () => dispatch({ type: 'controllerchange' }),
      onError,
    });
  }, []);

  useEffect(() => {
    if (state.phase === 'reloading') window.location.reload();
  }, [state.phase]);

  function accept(): void {
    const worker = waiting.current;
    if (!worker || state.phase !== 'available') return;
    dispatch({ type: 'accept' });
    activateWaiting(worker);
  }

  function dismiss(): void {
    dispatch({ type: 'dismiss' });
    // The prompt is about to disappear; keep keyboard focus somewhere sensible.
    document.getElementById(MAIN_ID)?.focus();
  }

  const applying = state.phase === 'applying';
  return (
    <div className="toast-region" role="status" aria-live="polite">
      {isPromptVisible(state.phase) ? (
        <div className="toast">
          <Icon name="sparkle" />
          <p>{applying ? 'Updating GreenKeeper…' : 'A new version of GreenKeeper is available.'}</p>
          <div className="toast-actions">
            <button type="button" className="btn btn-primary btn-small" onClick={accept} aria-disabled={applying}>
              <Icon name="refresh" size="sm" />
              Reload
            </button>
            <button type="button" className="icon-btn" onClick={dismiss} aria-label="Dismiss update notice" title="Not now">
              <Icon name="close" />
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
