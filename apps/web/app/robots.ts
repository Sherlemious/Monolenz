import type { MetadataRoute } from 'next';
import { SITE_URL } from '@/lib/site';

export default function robots(): MetadataRoute.Robots {
  return {
    // Shared resumes (/r/) stay crawlable on purpose: a crawler has to open one to see that it must not list it.
    rules: { userAgent: '*', allow: '/', disallow: ['/dashboard', '/api/'] },
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
