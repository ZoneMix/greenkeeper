'use client';

import { useEffect, useRef } from 'react';
import { useOnline } from '@/hooks/useOnline';
import { announce } from '@/lib/announce';
import { Icon } from '../ui/Icon';

/** Header badge shown only while offline: icon, word and dashed outline, never colour alone. */
export function ConnectionStatus() {
  const online = useOnline();
  const previous = useRef(online);

  useEffect(() => {
    if (previous.current === online) return;
    previous.current = online;
    announce(online ? 'Back online.' : "You're offline. Saved data is shown where there is some; changes won't be saved.");
  }, [online]);

  if (online) return null;
  return (
    <span className="tag tag-attention net-status" title="No connection: showing data saved on this device">
      <Icon name="offline" size="sm" />
      Offline
    </span>
  );
}
