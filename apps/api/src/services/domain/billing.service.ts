import { HTTP_STATUS_CODES } from '@monolenz/types/api';
import {
  PLAN_LIMITS,
  type BillingInterval,
  type BillingOffer,
  type BillingOverview,
  type BillingPrice,
  type Plan,
  type PlanLimits,
} from '@monolenz/types/entities/billing';
import { prisma } from '../../config/prisma';
import { Logger } from '../../utils/logger';
import { ServiceError } from '../base.service';
import { isLlmConfigured } from '../external/llm.client';
import {
  StripeError,
  stripeRequest,
  verifyStripeSignature,
  type StripePrice,
  type StripeSubscription,
} from '../external/stripe.client';

const logger = new Logger('BillingService');

/** past_due keeps access while Stripe retries the card; it becomes canceled or unpaid if that fails. */
const PRO_STATUSES = new Set(['active', 'trialing', 'past_due']);
const PRICE_CACHE_MS = 10 * 60_000;

let priceCache: { key: string; expires: number; prices: BillingPrice[] } | undefined;

function priceIds(): Partial<Record<BillingInterval, string>> {
  return {
    month: process.env.STRIPE_PRICE_MONTHLY?.trim() || undefined,
    year: process.env.STRIPE_PRICE_YEARLY?.trim() || undefined,
  };
}

/**
 * Billing switches on only once everything it needs is set. Without the webhook
 * secret we would take money and never hear about renewals or cancellations.
 */
export function isBillingEnabled(): boolean {
  const { month, year } = priceIds();
  return Boolean(process.env.STRIPE_SECRET_KEY && process.env.STRIPE_WEBHOOK_SECRET && (month || year));
}

function requireBilling() {
  if (!isBillingEnabled()) {
    throw new ServiceError('Upgrades are not available yet.', null, HTTP_STATUS_CODES.SERVICE_UNAVAILABLE);
  }
}

export async function getPlan(userId: string): Promise<Plan> {
  if (!isBillingEnabled()) return 'pro';
  const user = await prisma.users.findUnique({
    where: { id: userId },
    select: { role: true, subscriptions: { select: { status: true } } },
  });
  if (user?.role === 'admin') return 'pro';
  return user?.subscriptions && PRO_STATUSES.has(user.subscriptions.status) ? 'pro' : 'free';
}

export async function getLimits(userId: string): Promise<PlanLimits> {
  return PLAN_LIMITS[await getPlan(userId)];
}

/** Prices are read from Stripe, so the site can never show a different one than it charges. */
async function loadPrices(): Promise<BillingPrice[]> {
  const ids = priceIds();
  const key = `${ids.month}:${ids.year}`;
  if (priceCache && priceCache.key === key && priceCache.expires > Date.now()) return priceCache.prices;

  const intervals = (['month', 'year'] as const).filter((interval) => ids[interval]);
  const prices = await Promise.all(
    intervals.map(async (interval) => {
      const price = await stripeRequest<StripePrice>('GET', `/prices/${ids[interval]}`);
      if (!price.active || price.unit_amount === null || price.recurring?.interval !== interval) {
        logger.error('Stripe price is inactive, has no amount or has another interval', { interval, price: price.id });
        return null;
      }
      return { interval, amount: price.unit_amount, currency: price.currency };
    })
  );
  const usable = prices.filter((price): price is BillingPrice => price !== null);
  priceCache = { key, expires: Date.now() + PRICE_CACHE_MS, prices: usable };
  return usable;
}

export async function getOffer(): Promise<BillingOffer> {
  if (!isBillingEnabled()) return { enabled: false, prices: [] };
  // A Stripe outage must not take the pricing page or account settings down with it.
  const prices = await loadPrices().catch(() => []);
  return { enabled: true, prices };
}

export async function getOverview(userId: string): Promise<BillingOverview> {
  const [offer, plan, subscription, ai, shared] = await Promise.all([
    getOffer(),
    getPlan(userId),
    prisma.subscriptions.findUnique({ where: { user_id: userId } }),
    prisma.usage_counters.findUnique({
      where: { user_id_feature_period: { user_id: userId, feature: 'ai', period: currentPeriod() } },
    }),
    prisma.resumes.count({ where: { profile_id: userId, share_slug: { not: null } } }),
  ]);
  return {
    ...offer,
    plan,
    limits: PLAN_LIMITS[plan],
    subscription: subscription && {
      status: subscription.status,
      interval: subscription.interval as BillingInterval | null,
      current_period_end: subscription.current_period_end?.toISOString() ?? null,
      cancel_at_period_end: subscription.cancel_at_period_end,
    },
    ai_available: isLlmConfigured(),
    usage: { ai: ai?.count ?? 0, shared_resumes: shared },
  };
}

async function ensureCustomer(userId: string): Promise<string> {
  const user = await prisma.users.findUniqueOrThrow({ where: { id: userId } });
  if (user.stripe_customer_id) return user.stripe_customer_id;
  const customer = await stripeRequest<{ id: string }>(
    'POST',
    '/customers',
    { email: user.email, metadata: { user_id: userId } },
    // Two clicks at once must end up with the same customer.
    `customer-${userId}`
  );
  await prisma.users.update({ where: { id: userId }, data: { stripe_customer_id: customer.id } });
  return customer.id;
}

/** Keeps receipts going to the right address. The account change stands even if this fails. */
export async function updateCustomerEmail(userId: string, email: string): Promise<void> {
  if (!isBillingEnabled()) return;
  const user = await prisma.users.findUnique({ where: { id: userId } });
  if (!user?.stripe_customer_id) return;
  await stripeRequest('POST', `/customers/${encodeURIComponent(user.stripe_customer_id)}`, { email }).catch(() =>
    logger.error('Could not update the email of a Stripe customer', { userId })
  );
}

export async function createCheckout(userId: string, interval: BillingInterval, siteUrl: string): Promise<string> {
  requireBilling();
  const price = priceIds()[interval];
  if (!price) throw new ServiceError('That billing period is not available.', null, HTTP_STATUS_CODES.BAD_REQUEST);

  const existing = await prisma.subscriptions.findUnique({ where: { user_id: userId } });
  if (existing && PRO_STATUSES.has(existing.status)) {
    throw new ServiceError('You are already on Pro.', null, HTTP_STATUS_CODES.CONFLICT);
  }

  const customer = await ensureCustomer(userId);
  const automaticTax = process.env.STRIPE_AUTOMATIC_TAX === 'true';
  const session = await stripeRequest<{ url: string }>('POST', '/checkout/sessions', {
    mode: 'subscription',
    customer,
    client_reference_id: userId,
    line_items: [{ price, quantity: 1 }],
    subscription_data: { metadata: { user_id: userId } },
    allow_promotion_codes: true,
    ...(automaticTax
      ? {
          automatic_tax: { enabled: true },
          customer_update: { address: 'auto', name: 'auto' },
          tax_id_collection: { enabled: true },
        }
      : {}),
    success_url: `${siteUrl}/dashboard/settings?checkout={CHECKOUT_SESSION_ID}`,
    cancel_url: `${siteUrl}/dashboard/settings`,
  });
  return session.url;
}

/** Stripe's own page for invoices, cards and cancelling. */
export async function createPortal(userId: string, siteUrl: string): Promise<string> {
  requireBilling();
  const user = await prisma.users.findUniqueOrThrow({ where: { id: userId } });
  if (!user.stripe_customer_id) {
    throw new ServiceError('There is no subscription to manage.', null, HTTP_STATUS_CODES.NOT_FOUND);
  }
  const session = await stripeRequest<{ url: string }>('POST', '/billing_portal/sessions', {
    customer: user.stripe_customer_id,
    return_url: `${siteUrl}/dashboard/settings`,
  });
  return session.url;
}

/**
 * Store what Stripe says about a subscription right now. Webhooks can arrive late,
 * twice or out of order, so they are only a signal to look; their content is not used.
 */
async function refreshSubscription(subscriptionId: string): Promise<void> {
  const subscription = await stripeRequest<StripeSubscription>(
    'GET',
    `/subscriptions/${encodeURIComponent(subscriptionId)}`
  );
  const user = await prisma.users.findUnique({
    where: { stripe_customer_id: subscription.customer },
    include: { subscriptions: true },
  });
  if (!user) {
    // Normal after an account was deleted: that cancels the subscription, which sends one more event.
    logger.warn('Subscription belongs to no account', { subscriptionId });
    return;
  }

  // An old, ended subscription must not overwrite the one that replaced it.
  const current = user.subscriptions;
  const live = PRO_STATUSES.has(subscription.status);
  if (current && current.stripe_subscription_id !== subscription.id && PRO_STATUSES.has(current.status)) {
    if (live) logger.error('Account has two live subscriptions', { userId: user.id, subscriptionId });
    return;
  }

  const item = subscription.items.data[0];
  const periodEnd = subscription.current_period_end ?? item?.current_period_end;
  const data = {
    stripe_subscription_id: subscription.id,
    status: subscription.status,
    interval: item?.price.recurring?.interval ?? null,
    current_period_end: periodEnd ? new Date(periodEnd * 1000) : null,
    cancel_at_period_end: subscription.cancel_at_period_end,
    updated_at: new Date(),
  };
  await prisma.subscriptions.upsert({
    where: { user_id: user.id },
    create: { user_id: user.id, ...data },
    update: data,
  });
}

/** Right after paying, so Pro is there when the person returns, even if the webhook is slower. */
export async function syncCheckout(userId: string, sessionId: string): Promise<void> {
  requireBilling();
  const session = await stripeRequest<{ client_reference_id: string | null; subscription: string | null }>(
    'GET',
    `/checkout/sessions/${encodeURIComponent(sessionId)}`
  );
  if (session.client_reference_id !== userId) {
    throw new ServiceError('Checkout not found', null, HTTP_STATUS_CODES.NOT_FOUND);
  }
  if (session.subscription) await refreshSubscription(session.subscription);
}

export async function handleWebhook(payload: string, signature: string | null): Promise<void> {
  requireBilling();
  if (!verifyStripeSignature(payload, signature, process.env.STRIPE_WEBHOOK_SECRET!)) {
    throw new ServiceError('Invalid signature', null, HTTP_STATUS_CODES.BAD_REQUEST);
  }
  const event = JSON.parse(payload) as {
    type: string;
    data: { object: { id: string; subscription?: string | null } };
  };
  if (event.type.startsWith('customer.subscription.')) {
    await refreshSubscription(event.data.object.id);
  } else if (event.type === 'checkout.session.completed' && event.data.object.subscription) {
    await refreshSubscription(event.data.object.subscription);
  }
}

/** Before an account is deleted: nobody may keep paying for an account that is gone. */
export async function cancelSubscriptionNow(userId: string): Promise<void> {
  const subscription = await prisma.subscriptions.findUnique({ where: { user_id: userId } });
  if (!subscription || subscription.status === 'canceled' || subscription.status === 'incomplete_expired') return;
  try {
    await stripeRequest('DELETE', `/subscriptions/${encodeURIComponent(subscription.stripe_subscription_id)}`);
  } catch (error) {
    if (error instanceof StripeError && error.stripeStatus === 404) return;
    throw new ServiceError(
      'Your subscription could not be cancelled, so the account was not deleted. Please try again in a few minutes.',
      error,
      HTTP_STATUS_CODES.BAD_GATEWAY
    );
  }
}

// ---------------------------------------------------------------------------
// Monthly allowances
// ---------------------------------------------------------------------------

function currentPeriod(): string {
  return new Date().toISOString().slice(0, 7);
}

export class UpgradeRequiredError extends ServiceError {
  constructor(message: string) {
    super(message, null, 402);
  }
}

/**
 * Run a paid-for AI action against the monthly allowance. The count goes up first, in one
 * statement, so parallel requests cannot exceed it, and comes back down if the action fails.
 */
export async function withAiAllowance<T>(userId: string, action: () => Promise<T>): Promise<T> {
  const plan = await getPlan(userId);
  const limit = PLAN_LIMITS[plan].aiPerMonth;
  const period = currentPeriod();
  const rows = await prisma.$queryRaw<{ count: number }[]>`
    INSERT INTO usage_counters AS u (user_id, feature, period, count)
    VALUES (${userId}::uuid, 'ai', ${period}, 1)
    ON CONFLICT (user_id, feature, period) DO UPDATE SET count = u.count + 1 WHERE u.count < ${limit}
    RETURNING count
  `;
  if (rows.length === 0) {
    throw new UpgradeRequiredError(
      plan === 'free'
        ? `You have used your ${limit} free AI actions this month. Upgrade to Pro for ${PLAN_LIMITS.pro.aiPerMonth} a month.`
        : `You have used all ${limit} AI actions for this month. They reset on the 1st.`
    );
  }
  try {
    return await action();
  } catch (error) {
    await prisma.usage_counters.updateMany({
      where: { user_id: userId, feature: 'ai', period, count: { gt: 0 } },
      data: { count: { decrement: 1 } },
    });
    throw error;
  }
}
