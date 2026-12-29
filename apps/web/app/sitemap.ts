import type { MetadataRoute } from 'next';
import { LEGAL, SITE_URL } from '@/lib/site';

/** Our own pages only. We do not publish a list of our users' pages. */
export default function sitemap(): MetadataRoute.Sitemap {
  return ['', '/signup', '/login', ...(LEGAL ? ['/privacy', '/terms', '/imprint'] : [])].map((path) => ({
    url: `${SITE_URL}${path}`,
  }));
}
