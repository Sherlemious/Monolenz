'use client';

import { useEffect } from 'react';

/** Counts one visit for the page's owner. No cookie, no identifier; see insights.service.ts for what is stored. */
export function VisitBeacon({ target }: { target: { username: string } | { slug: string } }) {
  const body = JSON.stringify(target);
  useEffect(() => {
    void fetch('/api/v1/visits', {
      method: 'POST',
      keepalive: true,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...JSON.parse(body), referrer: document.referrer.slice(0, 2000) || undefined }),
    }).catch(() => undefined);
  }, [body]);
  return null;
}
