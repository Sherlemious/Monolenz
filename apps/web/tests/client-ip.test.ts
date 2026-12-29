import { describe, expect, it } from 'vitest';
import { getClientIp, normalizeIp } from '@/lib/server-api/client-ip';

describe('normalizeIp', () => {
  it.each([
    ['203.0.113.9', '203.0.113.9'],
    ['::ffff:203.0.113.9', '203.0.113.9'],
    ['2001:db8:1:2:3:4:5:6', '2001:db8:1:2::/64'],
    ['2001:0DB8:0001:0002::1', '2001:db8:1:2::/64'],
    ['2001:db8::1', '2001:db8:0:0::/64'],
    ['::1', '0:0:0:0::/64'],
  ])('%s becomes %s', (raw, expected) => expect(normalizeIp(raw)).toBe(expected));
});

describe('getClientIp', () => {
  const from = (headers: Record<string, string>) => getClientIp(new Request('http://localhost', { headers }));

  it('trusts the Cloudflare header over anything the visitor can send', async () => {
    expect(await from({ 'cf-connecting-ip': '203.0.113.9', 'x-forwarded-for': '1.1.1.1' })).toBe('203.0.113.9');
    expect(await from({ 'x-forwarded-for': '1.1.1.1, 2.2.2.2' })).toBe('1.1.1.1');
    expect(await from({})).toBe('unknown');
  });
});
