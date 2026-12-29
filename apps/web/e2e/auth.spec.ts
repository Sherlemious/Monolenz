import { PASSWORD, call, createAccount, expect, signIn, test, unique } from './fixtures';

test('sign up, claim a page and go live @mobile', async ({ page }) => {
  const username = unique('newbie');
  await page.goto('/signup');
  await page.getByLabel('Email').fill(`${username}@example.com`);
  const password = page.getByLabel('Password', { exact: true });
  await password.fill(PASSWORD);

  await page.getByRole('button', { name: 'Show password' }).click();
  await expect(password).toHaveAttribute('type', 'text');
  await page.getByRole('button', { name: 'Hide password' }).click();
  await expect(password).toHaveAttribute('type', 'password');

  await page.getByRole('button', { name: 'Sign up' }).click();
  await expect(page.getByRole('heading', { name: 'Claim your page' })).toBeVisible();
  await page.getByLabel('Your name').fill('Grace Hopper');
  await page.getByLabel('Username').fill(username);
  await expect(page.getByText('Nice, it’s available.')).toBeVisible();
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByLabel('Short bio').fill('I write compilers.');
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByRole('button', { name: 'Create my page' }).click();
  await expect(page.getByRole('heading', { name: /You’re live, Grace/ })).toBeVisible();

  await page.goto(`/${username}`);
  await expect(page.getByRole('heading', { name: 'Grace Hopper' })).toBeVisible();
  await expect(page.getByText('I write compilers.')).toBeVisible();
});

test('sign in, sign out and protected pages', async ({ page, request }) => {
  const account = await createAccount(request);
  await page.goto('/dashboard/resumes');
  await expect(page).toHaveURL(/\/login/);

  await signIn(page, account, 'wrong-password');
  await expect(page.getByRole('alert').filter({ hasText: /password/i })).toBeVisible();

  await signIn(page, account);
  await expect(page).toHaveURL(/\/dashboard/);
  await page.getByText(account.email).first().click();
  await page.getByText('Sign out').click();
  await expect(page).not.toHaveURL(/\/dashboard/);
  await page.goto('/dashboard');
  await expect(page).toHaveURL(/\/login/);
});

test('repeated wrong passwords are blocked in the login form', async ({ page, request }) => {
  const account = await createAccount(request);
  for (let i = 0; i < 10; i++) {
    const response = await request.post('/api/v1/auth/login', { data: { email: account.email, password: 'wrong' } });
    expect(response.status()).toBe(401);
  }
  const blocked = await request.post('/api/v1/auth/login', { data: { email: account.email, password: PASSWORD } });
  expect(blocked.status()).toBe(429);
  expect(Number(blocked.headers()['retry-after'])).toBeGreaterThan(0);

  // The form goes through a server action, which must see the same visitor address.
  await signIn(page, account);
  await expect(page.getByRole('alert').filter({ hasText: /too many/i })).toBeVisible();
});

test('a visitor elsewhere can still sign in while someone else is blocked', async ({
  request,
  playwright,
  baseURL,
}) => {
  const account = await createAccount(request);
  for (let i = 0; i < 11; i++) {
    await request.post('/api/v1/auth/login', { data: { email: account.email, password: 'wrong' } });
  }
  const elsewhere = await playwright.request.newContext({
    baseURL,
    extraHTTPHeaders: { 'x-forwarded-for': '10.0.0.1' },
  });
  const response = await elsewhere.post('/api/v1/auth/login', { data: { email: account.email, password: PASSWORD } });
  expect(response.status()).toBe(200);
  await elsewhere.dispose();
});

test('password reset says so when email is unavailable, and never shows a link', async ({ page, request }) => {
  const account = await createAccount(request);
  const response = await request.post('/api/v1/auth/forgot-password', { data: { email: account.email } });
  expect(response.status()).toBe(503);
  expect(await response.text()).not.toContain('token=');

  await page.goto('/forgot-password');
  await page.getByLabel('Email').fill(account.email);
  await page.locator('form button[type=submit]').click();
  await expect(page.getByText(/temporarily unavailable/i)).toBeVisible();
  await expect(page.locator('a[href*="token="]')).toHaveCount(0);

  await page.goto('/reset-password?token=not-a-real-token');
  await page
    .getByLabel('New password')
    .or(page.getByLabel('Password', { exact: true }))
    .first()
    .fill('N3w-password!');
  await page.getByLabel(/confirm/i).fill('N3w-password!');
  await page.locator('form button[type=submit]').click();
  await expect(page.getByText(/invalid|expired/i)).toBeVisible();
});

test('change password, then delete the account', async ({ page, request }) => {
  const account = await createAccount(request);
  await signIn(page, account);
  await expect(page).toHaveURL(/\/dashboard/);
  await page.goto('/dashboard/settings');
  await page.getByLabel('Current password').fill(PASSWORD);
  await page.getByLabel('New password', { exact: true }).fill('N3w-password!');
  await page.getByLabel('Confirm new password').fill('N3w-password!');
  await page.getByRole('button', { name: /update password/i }).click();
  await expect(page.getByText('Password updated')).toBeVisible();

  await page.getByLabel('Password', { exact: true }).fill('N3w-password!');
  await page.getByLabel('Type delete to confirm').fill('delete');
  await page.getByRole('button', { name: /delete account/i }).click();
  await expect(page).not.toHaveURL(/\/dashboard/);
  const gone = await request.post('/api/v1/auth/login', { data: { email: account.email, password: 'N3w-password!' } });
  expect(gone.status()).toBe(401);
  expect((await page.goto(`/${account.username}`))?.status()).toBe(404);
  expect((await call(request, account, 'GET', '/resumes')).status).toBeGreaterThanOrEqual(400);
});
