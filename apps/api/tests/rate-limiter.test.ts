import { describe, expect, it } from 'vitest';
import { RATE_LIMITS, RateLimitError, clearRateLimit, consumeRateLimit, prisma } from '../src/core';
import { unique } from './fixtures';

const { max } = RATE_LIMITS.loginPerAccount;

async function use(subject: string, times: number) {
  for (let i = 0; i < times; i++) await consumeRateLimit('loginPerAccount', subject);
}

describe('rate limiter', () => {
  it('allows the quota, then blocks with a wait time', async () => {
    const subject = unique('ip');
    await use(subject, max);
    const error = await consumeRateLimit('loginPerAccount', subject).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(RateLimitError);
    expect(error).toMatchObject({ statusCode: 429 });
    expect((error as RateLimitError).retryAfterSeconds).toBeGreaterThan(0);
    expect((error as RateLimitError).retryAfterSeconds).toBeLessThanOrEqual(15 * 60);
  });

  it('counts subjects and rules separately', async () => {
    const subject = unique('ip');
    await use(subject, max);
    await expect(consumeRateLimit('loginPerAccount', unique('ip'))).resolves.toBeUndefined();
    await expect(consumeRateLimit('registerPerIp', subject)).resolves.toBeUndefined();
  });

  it('cannot be outrun by simultaneous requests', async () => {
    const subject = unique('ip');
    const results = await Promise.allSettled(
      Array.from({ length: max * 3 }, () => consumeRateLimit('loginPerAccount', subject))
    );
    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(max);
  });

  it('starts over when the window ends or the limit is cleared', async () => {
    const subject = unique('ip');
    await use(subject, max);
    await clearRateLimit('loginPerAccount', subject);
    await use(subject, max);
    await expect(consumeRateLimit('loginPerAccount', subject)).rejects.toThrow(RateLimitError);

    await prisma.rate_limits.updateMany({ where: { count: { gt: max } }, data: { reset_at: new Date(0) } });
    await expect(consumeRateLimit('loginPerAccount', subject)).resolves.toBeUndefined();
  });

  it('does not store who was limited', async () => {
    const subject = `${unique('ip')}:someone@example.com`;
    await consumeRateLimit('loginPerAccount', subject);
    const rows = await prisma.rate_limits.findMany();
    expect(JSON.stringify(rows)).not.toContain('someone@example.com');
    expect(rows.every((row) => /^[0-9a-f]{64}$/.test(row.key))).toBe(true);
  });
});
