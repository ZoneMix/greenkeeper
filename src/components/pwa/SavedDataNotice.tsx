'use client';

import { usePathname } from 'next/navigation';
import { useEffect, useSyncExternalStore } from 'react';
import { useOnline } from '@/hooks/useOnline';
import { clearSavedData, getLiveData, getSavedData, savedDataMessage, subscribeSavedData } from '@/lib/pwa/saved-data';
import { Notice } from '../ui/Notice';

/** Says so when the page's data came from this device's saved copies instead of the server. */
export function SavedDataNotice() {
  const saved = useSyncExternalStore(subscribeSavedData, getSavedData, getLiveData);
  const online = useOnline();
  const pathname = usePathname();

  // Each page loads its own data; start every page from a clean record.
  useEffect(() => {
    clearSavedData();
  }, [pathname]);

  const message = savedDataMessage(saved, online);
  return (
    <div className="saved-data" role="status" aria-live="polite">
      {message ? (
        <Notice tone="attention" icon="clock">
          <p>{message}</p>
        </Notice>
      ) : null}
    </div>
  );
}
