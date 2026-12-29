export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || 'https://monolenz.sherlemious.com').replace(/\/$/, '');

export const OG_IMAGE = { url: '/logos/social/og-image.png', width: 1200, height: 630, alt: 'Monolenz' };

const name = process.env.NEXT_PUBLIC_LEGAL_NAME?.trim();
const address = process.env.NEXT_PUBLIC_LEGAL_ADDRESS?.trim();
const email = process.env.NEXT_PUBLIC_SUPPORT_EMAIL?.trim();

/**
 * Who runs this site. Until all three are set, the legal pages answer 404 and nothing links
 * to them: a policy that names nobody would be worse than none.
 */
export const LEGAL = name && address && email ? { name, address, email } : null;
