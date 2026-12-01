import type { Metadata } from 'next';
import Link from 'next/link';
import { RetryButton } from '@/components/pwa/RetryButton';
import { PageHead, Section } from '@/components/ui/Layout';
import { Notice } from '@/components/ui/Notice';

export const metadata: Metadata = { title: 'Offline', robots: { index: false } };

/**
 * Precached by the service worker and shown in place of any page it has no saved copy
 * of while there is no connection. Static: it must render without the API.
 */
export default function OfflinePage() {
  return (
    <>
      <PageHead
        eyebrow="No connection"
        title="You're offline"
        lede="GreenKeeper can't reach the server right now, and this page hasn't been saved on this device yet."
      />
      <Section id="offline" title="What still works" note="Nothing is lost: your data lives on the server.">
        <Notice icon="offline">
          <p>
            Pages you have opened before still open, showing the data saved on this device with a note saying how old it is.
          </p>
          <p>Changes can’t be saved while you’re offline. Nothing is queued, so try again once you’re back online.</p>
        </Notice>
        <div className="cluster">
          <RetryButton />
          <Link className="btn btn-quiet" href="/">
            Go to Today
          </Link>
        </div>
      </Section>
    </>
  );
}
