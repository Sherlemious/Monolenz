import { createHmac } from 'node:crypto';
import { createServer, type Server } from 'node:http';

export const FAKE_PORT = 3211;
export const FAKE_ORIGIN = `http://localhost:${FAKE_PORT}`;
export const WEBHOOK_SECRET = 'whsec_e2e';

export function signWebhook(payload: string, secret = WEBHOOK_SECRET): string {
  const time = Math.floor(Date.now() / 1000);
  return `t=${time},v1=${createHmac('sha256', secret).update(`${time}.${payload}`).digest('hex')}`;
}

const LETTER = 'Dear hiring team,\n\nI programmed the first engine and would like to program yours. '.padEnd(
  200,
  'Yes. '
);

/** Answers like the AI provider would, depending on which of our prompts it gets. */
function aiReply(prompt: string): unknown {
  if (prompt.includes('cover letters')) return { title: 'Programmer at Babbage', body: LETTER };
  return {
    profile: { display_name: 'Someone Else', location: 'London' },
    work_experience: [
      { company_name: 'Difference Ltd', position_title: 'Analyst', start_date: '2018-03' },
      { company_name: 'Undated Ltd', position_title: 'Clerk' },
    ],
    skill: [{ name: 'Mathematics', category: 'technical' }],
  };
}

/** Local stand-ins for Stripe and the AI provider, so tests cover the real requests without the real services. */
export async function startFakeServices(): Promise<Server> {
  const sessions = new Map<string, { user: string; success: string }>();
  const active = new Set<string>();
  const subscription = (user: string) => ({
    id: `sub_${user}`,
    status: active.has(user) ? 'active' : 'canceled',
    customer: `cus_${user}`,
    cancel_at_period_end: false,
    metadata: { user_id: user },
    items: { data: [{ current_period_end: 1_900_000_000, price: { id: 'm', recurring: { interval: 'month' } } }] },
  });

  const server = createServer(async (request, response) => {
    let body = '';
    for await (const chunk of request) body += chunk;
    const url = new URL(request.url!, FAKE_ORIGIN);
    const send = (value: unknown, status = 200) =>
      response.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(value));

    if (url.pathname === '/ai/chat/completions') {
      const content = JSON.stringify(aiReply(JSON.parse(body).messages[0].content));
      return send({ choices: [{ message: { role: 'assistant', content } }] });
    }
    // Stands for Stripe's payment page: paying succeeds at once and sends the buyer back.
    if (url.pathname.startsWith('/pay/')) {
      const session = sessions.get(url.pathname.slice(5))!;
      active.add(session.user);
      return response
        .writeHead(303, { location: session.success.replace('{CHECKOUT_SESSION_ID}', url.pathname.slice(5)) })
        .end();
    }

    const form = new URLSearchParams(body);
    const path = url.pathname.replace('/v1', '');
    const id = path.split('/').pop()!;
    if (path.startsWith('/prices/')) {
      const interval = id === 'price_y' ? 'year' : 'month';
      const unit_amount = interval === 'year' ? 9000 : 900;
      return send({ id, active: true, unit_amount, currency: 'eur', recurring: { interval, interval_count: 1 } });
    }
    if (path === '/customers') return send({ id: `cus_${form.get('metadata[user_id]')}` });
    if (path === '/checkout/sessions') {
      const user = form.get('client_reference_id')!;
      sessions.set(`cs_${user}`, { user, success: form.get('success_url')! });
      return send({ id: `cs_${user}`, url: `${FAKE_ORIGIN}/pay/cs_${user}` });
    }
    if (path.startsWith('/checkout/sessions/')) {
      const { user } = sessions.get(id)!;
      return send({ id, client_reference_id: user, subscription: `sub_${user}` });
    }
    if (path.startsWith('/subscriptions/')) {
      const user = id.replace('sub_', '');
      if (request.method === 'DELETE') active.delete(user);
      return send(subscription(user));
    }
    return send({ error: { code: 'resource_missing' } }, 404);
  });
  await new Promise<void>((resolve, reject) => server.once('error', reject).listen(FAKE_PORT, resolve));
  return server;
}
