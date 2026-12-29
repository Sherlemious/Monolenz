'use client';

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { cleanUrl, getPostHog, initPostHog } from '@/lib/analytics/posthog';

export function PostHogPageview(): null {
  const pathname = usePathname();

  useEffect(() => {
    initPostHog();
  }, []);

  useEffect(() => {
    const posthog = getPostHog();
    if (pathname && posthog && posthog.__loaded) {
      posthog.capture('$pageview', { $current_url: cleanUrl(window.location.origin + pathname) });
    }
  }, [pathname]);

  return null;
}

interface PostHogProviderProps {
  children: React.ReactNode;
}

export function PostHogProvider({ children }: PostHogProviderProps) {
  return (
    <>
      <PostHogPageview />
      {children}
    </>
  );
}
