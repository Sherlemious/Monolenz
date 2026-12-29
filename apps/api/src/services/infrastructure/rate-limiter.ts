import crypto from 'crypto';
import { HTTP_STATUS_CODES } from '@monolenz/types/api';
import { prisma } from '../../config/prisma';
import { ServiceError } from '../base.service';

export interface RateLimitRule {
  /** Requests allowed per window. */
  max: number;
  windowMs: number;
}

const MINUTE = 60_000;

/** Limits for the endpoints worth abusing: credentials, outgoing email, paid calls and PDF rendering. */
export const RATE_LIMITS = {
  loginPerIp: { max: 30, windowMs: 15 * MINUTE },
  loginPerAccount: { max: 10, windowMs: 15 * MINUTE },
  registerPerIp: { max: 10, windowMs: 60 * MINUTE },
  forgotPerIp: { max: 10, windowMs: 60 * MINUTE },
  forgotPerAccount: { max: 5, windowMs: 60 * MINUTE },
  resetPerIp: { max: 10, windowMs: 15 * MINUTE },
  passwordPerUser: { max: 10, windowMs: 15 * MINUTE },
  tailorPerUser: { max: 15, windowMs: 15 * MINUTE },
  emailPerUser: { max: 5, windowMs: 60 * MINUTE },
  tokenPerIp: { max: 20, windowMs: 15 * MINUTE },
  billingPerUser: { max: 20, windowMs: 15 * MINUTE },
  sharedPdfPerIp: { max: 40, windowMs: 15 * MINUTE },
  visitPerIp: { max: 120, windowMs: 60 * MINUTE },
  exportPerUser: { max: 10, windowMs: 60 * MINUTE },
} as const satisfies Record<string, RateLimitRule>;

export type RateLimitName = keyof typeof RATE_LIMITS;

export class RateLimitError extends ServiceError {
  constructor(public readonly retryAfterSeconds: number) {
    const minutes = Math.ceil(retryAfterSeconds / 60);
    super(
      `Too many attempts. Try again in ${minutes} ${minutes === 1 ? 'minute' : 'minutes'}.`,
      null,
      HTTP_STATUS_CODES.TOO_MANY_REQUESTS
    );
  }
}

function storageKey(name: RateLimitName, subject: string): string {
  return crypto.createHash('sha256').update(`${name}:${subject}`).digest('hex');
}

/**
 * Count one attempt and throw once the window is used up.
 *
 * Lives in Postgres rather than in memory because each Workers isolate has its
 * own memory: an in-process counter resets constantly and is never shared. The
 * upsert is a single statement, so concurrent attempts cannot slip past it.
 */
export async function consumeRateLimit(name: RateLimitName, subject: string): Promise<void> {
  const { max, windowMs } = RATE_LIMITS[name];
  const rows = await prisma.$queryRaw<{ count: number; retry_after: number }[]>`
    INSERT INTO rate_limits AS r ("key", "count", "reset_at")
    VALUES (${storageKey(name, subject)}, 1, now() + ${windowMs}::int * interval '1 millisecond')
    ON CONFLICT ("key") DO UPDATE SET
      "count" = CASE WHEN r.reset_at <= now() THEN 1 ELSE r.count + 1 END,
      "reset_at" = CASE WHEN r.reset_at <= now() THEN EXCLUDED.reset_at ELSE r.reset_at END
    RETURNING r.count, ceil(extract(epoch FROM r.reset_at - now()))::int AS retry_after
  `;

  // Expired rows are harmless; sweep them now and then so the table stays small.
  if (Math.random() < 0.01) {
    await prisma.rate_limits.deleteMany({ where: { reset_at: { lt: new Date() } } });
  }

  const row = rows[0];
  if (row && row.count > max) {
    throw new RateLimitError(Math.max(1, row.retry_after));
  }
}

/** Forget earlier attempts, e.g. after a successful sign-in. */
export async function clearRateLimit(name: RateLimitName, subject: string): Promise<void> {
  await prisma.rate_limits.deleteMany({ where: { key: storageKey(name, subject) } });
}
