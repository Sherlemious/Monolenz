import { randomInt, randomUUID } from 'node:crypto';
import { test as base, expect, type APIRequestContext, type Page } from '@playwright/test';

export { expect };
export const PASSWORD = 'Passw0rd!x';

export const unique = (prefix: string) => `${prefix}-${randomUUID().slice(0, 8)}`;
export const randomIp = () => `10.${randomInt(256)}.${randomInt(256)}.${randomInt(1, 255)}`;

/** Each test comes from its own address (rate limits are per address) and stays off the internet. */
export const test = base.extend<{ problems: string[] }>({
  extraHTTPHeaders: async ({}, use) => use({ 'x-forwarded-for': randomIp() }),
  problems: [
    async ({ page }, use) => {
      const problems: string[] = [];
      page.on('pageerror', (error) => problems.push(error.message));
      await page.route(/^https?:\/\/(?!localhost)/, (route) => route.abort());
      await use(problems);
      expect(problems, 'uncaught errors in the page').toEqual([]);
    },
    { auto: true },
  ],
});

export interface Account {
  email: string;
  username: string;
  token: string;
}

export async function call(
  request: APIRequestContext,
  account: Pick<Account, 'token'>,
  method: string,
  path: string,
  data?: unknown
) {
  const response = await request.fetch(`/api/v1${path}`, {
    method,
    data,
    headers: { authorization: `Bearer ${account.token}` },
  });
  const text = await response.text();
  return { status: response.status(), body: text ? JSON.parse(text) : null, headers: response.headers() };
}

/** Account with a profile and two entries, created over the API to keep UI tests focused. */
export async function createAccount(request: APIRequestContext): Promise<Account> {
  const username = unique('ada');
  const email = `${username}@example.com`;
  const registered = await request.post('/api/v1/auth/register', { data: { email, password: PASSWORD } });
  expect(registered.status(), await registered.text()).toBeLessThan(300);
  const { token } = (await registered.json()).data;
  const account = { email, username, token };

  const profile = await call(request, account, 'POST', '/profiles', { username, display_name: 'Ada Lovelace' });
  expect(profile.status, JSON.stringify(profile.body)).toBeLessThan(300);
  const version = await call(request, account, 'POST', '/profiles/me/versions', {
    creations: [
      {
        block_type: 'work_experience',
        data: { company_name: 'Analytical Engines', position_title: 'Programmer', start_date: '2020-01-01' },
      },
      { block_type: 'skill', data: { name: 'Mathematics', category: 'technical' } },
    ],
  });
  expect(version.status, JSON.stringify(version.body)).toBeLessThan(300);
  return account;
}

export async function signIn(page: Page, { email }: Pick<Account, 'email'>, password = PASSWORD) {
  await page.goto('/login');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
}
