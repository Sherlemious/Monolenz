import crypto from 'crypto';
import { HTTP_STATUS_CODES } from '@monolenz/types/api';
import { ServiceError } from '../base.service';
import { Logger } from '../../utils/logger';

const logger = new Logger('Stripe');

/** Pinned so a change of the account's default version cannot change the replies we parse. */
const API_VERSION = '2025-02-24.acacia';
const SIGNATURE_TOLERANCE_SECONDS = 300;

type Params = { [key: string]: string | number | boolean | undefined | Params | Params[] };

export interface StripeSubscription {
  id: string;
  status: string;
  customer: string;
  cancel_at_period_end: boolean;
  /** On the subscription itself up to 2025-02, on its items in later API versions. */
  current_period_end?: number;
  metadata?: Record<string, string>;
  items: { data: { current_period_end?: number; price: { id: string; recurring?: { interval: string } | null } }[] };
}

export interface StripePrice {
  id: string;
  active: boolean;
  unit_amount: number | null;
  currency: string;
  recurring: { interval: string; interval_count: number } | null;
}

export class StripeError extends ServiceError {
  constructor(
    public readonly stripeStatus: number,
    public readonly code: string | undefined
  ) {
    super('The payment provider could not process this. Please try again.', null, HTTP_STATUS_CODES.BAD_GATEWAY);
  }
}

/** Stripe takes nested values as form fields: `line_items[0][price]=…`. */
function toForm(params: Params, prefix = '', form = new URLSearchParams()): URLSearchParams {
  for (const [key, value] of Object.entries(params)) {
    const name = prefix ? `${prefix}[${key}]` : key;
    if (value === undefined) continue;
    if (Array.isArray(value)) value.forEach((item, index) => toForm(item, `${name}[${index}]`, form));
    else if (typeof value === 'object') toForm(value, name, form);
    else form.append(name, String(value));
  }
  return form;
}

export async function stripeRequest<T>(
  method: 'GET' | 'POST' | 'DELETE',
  path: string,
  params?: Params,
  idempotencyKey?: string
): Promise<T> {
  const base = process.env.STRIPE_API_BASE?.trim() || 'https://api.stripe.com';
  let response: Response;
  try {
    response = await fetch(`${base}/v1${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${process.env.STRIPE_SECRET_KEY}`,
        'Stripe-Version': API_VERSION,
        ...(params ? { 'Content-Type': 'application/x-www-form-urlencoded' } : {}),
        ...(idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {}),
      },
      body: params ? toForm(params).toString() : undefined,
      signal: AbortSignal.timeout(20_000),
    });
  } catch (error) {
    logger.error('Stripe is unreachable', { path, error: error as Error });
    throw new StripeError(0, 'unreachable');
  }

  const body = (await response.json().catch(() => ({}))) as T & { error?: { code?: string; message?: string } };
  if (!response.ok) {
    logger.error('Stripe request failed', { path, status: response.status, detail: body.error?.message });
    throw new StripeError(response.status, body.error?.code);
  }
  return body;
}

/** Check that a webhook really comes from Stripe (https://docs.stripe.com/webhooks#verify-manually). */
export function verifyStripeSignature(payload: string, header: string | null, secret: string): boolean {
  const parts = (header ?? '').split(',').map((part) => part.trim().split('=') as [string, string]);
  const timestamp = Number(parts.find(([key]) => key === 't')?.[1]);
  if (!timestamp || Math.abs(Date.now() / 1000 - timestamp) > SIGNATURE_TOLERANCE_SECONDS) return false;

  const expected = Buffer.from(crypto.createHmac('sha256', secret).update(`${timestamp}.${payload}`).digest('hex'));
  return parts
    .filter(([key]) => key === 'v1')
    .some(([, value]) => {
      const given = Buffer.from(value ?? '');
      return given.length === expected.length && crypto.timingSafeEqual(given, expected);
    });
}
