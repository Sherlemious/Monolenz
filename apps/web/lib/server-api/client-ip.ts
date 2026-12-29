import { headers } from 'next/headers';

/** One household or server usually owns a whole IPv6 /64, so limit the network, not the address. */
export function normalizeIp(raw: string): string {
  const ip = raw.trim().toLowerCase();
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(ip);
  if (mapped?.[1]) return mapped[1];
  if (!ip.includes(':')) return ip;

  const [head = '', tail] = ip.split('::');
  const left = head ? head.split(':') : [];
  const right = tail ? tail.split(':') : [];
  const groups =
    tail === undefined ? left : [...left, ...Array(Math.max(0, 8 - left.length - right.length)).fill('0'), ...right];
  return `${groups
    .slice(0, 4)
    .map((group) => group.replace(/^0+(?=.)/, ''))
    .join(':')}::/64`;
}

/**
 * Address of the visitor. Server actions call our API in-process with a fresh
 * Request that has no client headers, so read the incoming request's instead.
 * Cloudflare always sets (and overwrites) cf-connecting-ip; x-forwarded-for is
 * only a fallback for local development, where nothing in front can be trusted.
 */
export async function getClientIp(request: Request): Promise<string> {
  let source: { get(name: string): string | null } = request.headers;
  try {
    source = await headers();
  } catch {
    // Outside a Next request scope.
  }
  const raw = source.get('cf-connecting-ip') ?? source.get('x-forwarded-for')?.split(',')[0];
  return raw?.trim() ? normalizeIp(raw) : 'unknown';
}
