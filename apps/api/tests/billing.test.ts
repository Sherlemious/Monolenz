import { createHmac, randomUUID } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { authService, billingService, prisma } from '../src/core';
import { PASSWORD, createPerson, createUser, resumes, save, skill, type Person } from './fixtures';

const SECRET = 'whsec_test';

/** Just enough of Stripe to answer what the service asks, with its state in our hands. */
function fakeStripe() {
  const subscriptions = new Map<string, Record<string, unknown>>();
  const sessions = new Map<string, Record<string, unknown>>();
  const calls: { method: string; path: string; form: URLSearchParams; key: string | null }[] = [];
  const state = { subscriptions, sessions, calls, down: false };

  vi.stubGlobal('fetch', async (url: string, init: RequestInit = {}) => {
    if (state.down) throw new TypeError('fetch failed');
    const path = new URL(url).pathname.replace('/v1', '');
    const method = init.method ?? 'GET';
    const form = new URLSearchParams(String(init.body ?? ''));
    calls.push({ method, path, form, key: new Headers(init.headers).get('idempotency-key') });
    const id = path.split('/').pop()!;
    if (path.startsWith('/prices/')) {
      const year = id.includes('year');
      return Response.json({
        id,
        active: true,
        unit_amount: year ? 9000 : 900,
        currency: 'eur',
        recurring: { interval: year ? 'year' : 'month', interval_count: 1 },
      });
    }
    if (path === '/customers') return Response.json({ id: `cus_${form.get('metadata[user_id]')}` });
    if (path === '/checkout/sessions') return Response.json({ url: 'https://checkout.test/pay' });
    if (path === '/billing_portal/sessions') return Response.json({ url: 'https://portal.test' });
    if (path.startsWith('/checkout/sessions/')) return Response.json(sessions.get(id) ?? {});
    const subscription = subscriptions.get(id);
    if (!subscription) return Response.json({ error: { code: 'resource_missing' } }, { status: 404 });
    if (method === 'DELETE') subscription.status = 'canceled';
    return Response.json(subscription);
  });
  return state;
}

function event(type: string, object: Record<string, unknown>, { secret = SECRET, age = 0 } = {}) {
  const payload = JSON.stringify({ type, data: { object } });
  const t = Math.floor(Date.now() / 1000) - age;
  const v1 = createHmac('sha256', secret).update(`${t}.${payload}`).digest('hex');
  return [payload, `t=${t},v1=${v1}`] as const;
}

let stripe: ReturnType<typeof fakeStripe>;

beforeEach(() => {
  vi.stubEnv('STRIPE_SECRET_KEY', 'sk_test');
  vi.stubEnv('STRIPE_WEBHOOK_SECRET', SECRET);
  vi.stubEnv('STRIPE_PRICE_MONTHLY', 'price_month');
  vi.stubEnv('STRIPE_PRICE_YEARLY', 'price_year');
  stripe = fakeStripe();
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

async function subscribe(user: { id: string }, status = 'active') {
  await billingService.createCheckout(user.id, 'month', 'https://x.test');
  const id = `sub_${randomUUID()}`;
  stripe.subscriptions.set(id, {
    id,
    status,
    customer: `cus_${user.id}`,
    cancel_at_period_end: false,
    items: { data: [{ current_period_end: 1_900_000_000, price: { id: 'p', recurring: { interval: 'month' } } }] },
  });
  await billingService.handleWebhook(...event('customer.subscription.created', { id }));
  return id;
}

describe('plans', () => {
  it('gives everyone Pro limits until billing is fully set up', async () => {
    const user = await createUser();
    expect(await billingService.getPlan(user.id)).toBe('free');
    vi.stubEnv('STRIPE_WEBHOOK_SECRET', '');
    expect(await billingService.getPlan(user.id)).toBe('pro');
    expect(await billingService.getOffer()).toEqual({ enabled: false, prices: [] });
    await expect(billingService.createCheckout(user.id, 'month', 'https://x.test')).rejects.toMatchObject({
      statusCode: 503,
    });
  });

  it('shows the prices Stripe charges, and survives Stripe being down', async () => {
    expect((await billingService.getOffer()).prices).toEqual([
      { interval: 'month', amount: 900, currency: 'eur' },
      { interval: 'year', amount: 9000, currency: 'eur' },
    ]);
    vi.stubEnv('STRIPE_PRICE_MONTHLY', 'price_uncached');
    stripe.down = true;
    expect(await billingService.getOffer()).toEqual({ enabled: true, prices: [] });
  });
});

describe('subscribing', () => {
  it('goes from checkout to Pro and back', async () => {
    const user = await createUser();
    const id = await subscribe(user);
    const checkout = stripe.calls.find((call) => call.path === '/checkout/sessions')!.form;
    expect(checkout.get('line_items[0][price]')).toBe('price_month');
    expect(checkout.get('client_reference_id')).toBe(user.id);
    expect(checkout.get('success_url')).toContain('{CHECKOUT_SESSION_ID}');

    expect(await billingService.getOverview(user.id)).toMatchObject({
      plan: 'pro',
      subscription: { status: 'active', interval: 'month', current_period_end: '2030-03-17T17:46:40.000Z' },
    });
    await expect(billingService.createCheckout(user.id, 'year', 'https://x.test')).rejects.toMatchObject({
      statusCode: 409,
    });
    expect(await billingService.createPortal(user.id, 'https://x.test')).toBe('https://portal.test');

    stripe.subscriptions.get(id)!.status = 'canceled';
    await billingService.handleWebhook(...event('customer.subscription.deleted', { id }));
    expect(await billingService.getPlan(user.id)).toBe('free');
  });

  it.each([
    ['trialing', 'pro'],
    ['past_due', 'pro'],
    ['unpaid', 'free'],
    ['incomplete', 'free'],
  ])('treats a subscription that is %s as %s', async (status, plan) => {
    const user = await createUser();
    await subscribe(user, status);
    expect(await billingService.getPlan(user.id)).toBe(plan);
  });

  it('believes Stripe, not the order in which events arrive', async () => {
    const user = await createUser();
    const old = await subscribe(user);
    stripe.subscriptions.get(old)!.status = 'canceled';
    await billingService.handleWebhook(...event('customer.subscription.updated', { id: old, status: 'active' }));
    expect(await billingService.getPlan(user.id)).toBe('free');

    await subscribe(user);
    await billingService.handleWebhook(...event('customer.subscription.deleted', { id: old }));
    expect(await billingService.getPlan(user.id)).toBe('pro');
  });

  it('activates Pro on return from checkout, for the buyer only', async () => {
    const [ann, bob] = [await createUser(), await createUser()];
    const id = await subscribe(ann, 'incomplete');
    stripe.subscriptions.get(id)!.status = 'active';
    stripe.sessions.set('cs_1', { client_reference_id: ann.id, subscription: id });
    await expect(billingService.syncCheckout(bob.id, 'cs_1')).rejects.toMatchObject({ statusCode: 404 });
    await billingService.syncCheckout(ann.id, 'cs_1');
    expect(await billingService.getPlan(ann.id)).toBe('pro');
    expect(await billingService.getPlan(bob.id)).toBe('free');
  });

  it('rejects forged, altered and replayed webhooks', async () => {
    const [payload, signature] = event('customer.subscription.updated', { id: 'sub_x' });
    for (const [body, header] of [
      [payload, null],
      [payload, 't=1,v1=abc'],
      [payload.replace('sub_x', 'sub_y'), signature],
      event('customer.subscription.updated', { id: 'sub_x' }, { secret: 'other' }),
      event('customer.subscription.updated', { id: 'sub_x' }, { age: 900 }),
    ] as const) {
      await expect(billingService.handleWebhook(body, header)).rejects.toMatchObject({ statusCode: 400 });
    }
    expect(stripe.calls).toHaveLength(0);
  });

  it('cancels the subscription before deleting an account, or keeps the account', async () => {
    const user = await createUser();
    const id = await subscribe(user);
    stripe.down = true;
    await expect(authService.deleteAccount(user.id, PASSWORD)).rejects.toMatchObject({ statusCode: 502 });
    expect(await prisma.users.count({ where: { id: user.id } })).toBe(1);

    stripe.down = false;
    await authService.deleteAccount(user.id, PASSWORD);
    expect(stripe.subscriptions.get(id)!.status).toBe('canceled');
    expect(await prisma.users.count({ where: { id: user.id } })).toBe(0);
    // Stripe reports that cancellation too; there is nobody left to update.
    await expect(
      billingService.handleWebhook(...event('customer.subscription.deleted', { id }))
    ).resolves.toBeUndefined();
  });
});

describe('what a plan includes', () => {
  it('counts AI actions exactly, even in parallel, and gives failed ones back', async () => {
    const user = await createUser();
    const run = () => billingService.withAiAllowance(user.id, async () => 'done');
    await expect(
      billingService.withAiAllowance(user.id, async () => Promise.reject(new Error('model down')))
    ).rejects.toThrow('model down');
    expect((await billingService.getOverview(user.id)).usage.ai).toBe(0);

    const results = await Promise.allSettled(Array.from({ length: 8 }, run));
    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(3);
    await expect(run()).rejects.toMatchObject({ statusCode: 402 });
    await subscribe(user);
    await expect(run()).resolves.toBe('done');
  });

  async function personWithResumes(): Promise<{ person: Person; ids: string[] }> {
    const person = await createPerson();
    await save(person, { creations: [skill('SQL')] });
    const made = [await resumes.createMine({}, person.context), await resumes.createMine({}, person.context)];
    return { person, ids: made.map((resume) => resume.id) };
  }

  it('limits shared links and Pro templates, but never breaks a resume after a downgrade', async () => {
    const { person, ids } = await personWithResumes();
    await resumes.setShared(ids[0]!, true, person.context);
    await expect(resumes.setShared(ids[1]!, true, person.context)).rejects.toMatchObject({ statusCode: 402 });
    await expect(resumes.updateMine(ids[0]!, { template_id: 'modern' }, person.context)).rejects.toMatchObject({
      statusCode: 402,
    });

    const id = await subscribe(person);
    await resumes.setShared(ids[1]!, true, person.context);
    await resumes.updateMine(ids[0]!, { template_id: 'modern' }, person.context);
    stripe.subscriptions.get(id)!.status = 'canceled';
    await billingService.handleWebhook(...event('customer.subscription.deleted', { id }));
    await expect(
      resumes.updateMine(ids[0]!, { name: 'Still mine', template_id: 'modern' }, person.context)
    ).resolves.toMatchObject({ name: 'Still mine', template_id: 'modern' });
    await expect(resumes.renderPdf(ids[0]!, person.context)).resolves.toBeTruthy();
  });

  it('shows the badge again when Pro ends', async () => {
    const { person, ids } = await personWithResumes();
    await prisma.profiles.update({ where: { id: person.id }, data: { hide_badge: true } });
    const { share_slug } = await resumes.setShared(ids[0]!, true, person.context);
    expect((await resumes.getShared(share_slug!)).show_badge).toBe(true);
    await subscribe(person);
    expect((await resumes.getShared(share_slug!)).show_badge).toBe(false);
  });
});
