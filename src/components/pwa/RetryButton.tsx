'use client';

import { Icon } from '../ui/Icon';

/** Loads the current address again; the service worker tries the network first. */
export function RetryButton() {
  return (
    <button type="button" className="btn btn-primary" onClick={() => window.location.reload()}>
      <Icon name="refresh" />
      Try again
    </button>
  );
}
