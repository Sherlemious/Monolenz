import { signWebhook } from './fake-services';
import { PASSWORD, call, createAccount, expect, test, unique } from './fixtures';

test('search returns public fields only', async ({ request }) => {
  const account = await createAccount(request);
  await call(request, account, 'PUT', '/profiles/me', { phone: '+4915112345678' });
  const response = await request.get(`/api/v1/profiles/search?query=${account.username}`);
  const text = await response.text();
  expect(text).toContain(account.username);
  expect(text).not.toMatch(/4915112345678|"phone"|deleted_at|linkedin_url/);
});

test('every private route needs a valid session', async ({ request }) => {
  const id = '00000000-0000-4000-8000-000000000000';
  const routes = [
    ['GET', '/profiles/me'],
    ['PUT', '/profiles/me'],
    ['POST', '/profiles'],
    ['POST', '/profiles/me/versions'],
    ['GET', '/resumes'],
    ['POST', '/resumes'],
    ['POST', `/resumes/${id}/duplicate`],
    ['GET', '/applications'],
    ['POST', '/applications'],
    ['DELETE', `/applications/${id}`],
    ['GET', '/auth/account'],
    ['PUT', '/auth/account'],
    ['GET', '/auth/export'],
    ['POST', '/auth/change-email'],
    ['POST', '/auth/resend-verification'],
    ['POST', '/auth/sign-out-everywhere'],
    ['GET', '/billing'],
    ['POST', '/billing/checkout'],
    ['POST', '/billing/portal'],
    ['POST', '/billing/sync'],
    ['GET', '/cover-letters'],
    ['POST', '/cover-letters/generate'],
    ['GET', `/cover-letters/${id}/pdf`],
    ['POST', '/import/text'],
    ['POST', '/import/json-resume'],
    ['GET', '/insights'],
    ['PUT', '/profiles/me/badge'],
    ['PUT', `/resumes/${id}/share`],
  ] as const;
  for (const [method, path] of routes) {
    for (const token of ['', 'garbage']) {
      const { status } = await call(request, { token }, method, path, method === 'GET' ? undefined : {});
      expect(status, `${method} ${path}`).toBe(401);
    }
  }
});

test("one person cannot reach another person's resumes or applications", async ({ request }) => {
  const [ann, bob] = [await createAccount(request), await createAccount(request)];
  const resume = (await call(request, ann, 'POST', '/resumes', { name: 'Private' })).body.data;
  const application = (await call(request, ann, 'POST', '/applications', { company: 'Acme', role: 'Dev' })).body.data;
  for (const [method, path, data] of [
    ['GET', `/resumes/${resume.id}`],
    ['PUT', `/resumes/${resume.id}`, { name: 'x' }],
    ['POST', `/resumes/${resume.id}/duplicate`, {}],
    ['DELETE', `/resumes/${resume.id}`],
    ['PUT', `/applications/${application.id}`, { role: 'x' }],
    ['DELETE', `/applications/${application.id}`],
  ] as const) {
    expect((await call(request, bob, method, path, data)).status, `${method} ${path}`).toBe(404);
  }
  expect((await call(request, bob, 'GET', '/resumes')).body.data).toEqual([]);
  expect((await call(request, ann, 'GET', '/resumes')).body.data).toHaveLength(1);
});

test('bad and oversized input is rejected cleanly', async ({ request }) => {
  const account = await createAccount(request);
  expect((await call(request, account, 'POST', '/applications', { company: '' })).status).toBe(422);
  expect((await call(request, account, 'GET', '/resumes/not-an-id')).status).toBeLessThan(500);
  expect((await call(request, account, 'PUT', '/profiles/me', { username: 'admin' })).status).toBe(422);
  const huge = { bio: 'x'.repeat(1_200_000) };
  expect((await call(request, account, 'PUT', '/profiles/me', huge)).status).toBe(413);
  const malformed = await request.fetch('/api/v1/auth/login', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    data: Buffer.from('{oops'),
  });
  expect(malformed.status()).toBeLessThan(500);
});

test('sign-ups from one address are limited', async ({ request }) => {
  const register = () =>
    request.post('/api/v1/auth/register', { data: { email: `${unique('bulk')}@example.com`, password: PASSWORD } });
  for (let i = 0; i < 10; i++) expect((await register()).status()).toBeLessThan(300);
  expect((await register()).status()).toBe(429);
});

test('webhooks need a valid signature, and internal jobs their secret', async ({ request }) => {
  const payload = JSON.stringify({ type: 'invoice.paid', data: { object: {} } });
  const post = (signature: string) =>
    request.post('/api/v1/billing/webhook', { data: payload, headers: { 'stripe-signature': signature } });
  expect((await post(signWebhook(payload, 'wrong'))).status()).toBe(400);
  expect((await post(signWebhook(payload))).status()).toBe(200);

  const run = (secret: string) =>
    request.post('/api/v1/internal/daily', { headers: { authorization: `Bearer ${secret}` } });
  expect((await run('wrong')).status()).toBe(404);
  expect((await run('e2e-cron')).status()).toBe(200);
});
