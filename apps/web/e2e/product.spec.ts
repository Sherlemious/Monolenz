import { readFile } from 'node:fs/promises';
import { PASSWORD, call, createAccount, expect, signIn, test, unique } from './fixtures';

const JOB = 'Babbage & Co is hiring a programmer who knows Mathematics, Docker and Python. '.repeat(5);

test('share a resume, see the visit, then turn the link off', async ({ page, request, browser }) => {
  const account = await createAccount(request);
  const resume = (await call(request, account, 'POST', '/resumes', { name: 'Secret plan for Globex' })).body.data;
  await signIn(page, account);
  await expect(page).toHaveURL(/\/dashboard/);
  await page.goto(`/dashboard/resumes/${resume.id}`);
  await page.getByLabel('Summary (optional)').fill('Writes programs for engines. Łukasz agrees.');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('Resume saved')).toBeVisible();
  await page.getByRole('button', { name: 'Share' }).click();
  await page.getByRole('button', { name: 'Create a public link' }).click();
  const link = await page.getByLabel('Public link').inputValue();

  const visitor = await (await browser.newContext()).newPage();
  const counted = visitor.waitForResponse((r) => r.url().endsWith('/api/v1/visits'));
  expect((await visitor.goto(link))?.status()).toBe(200);
  await counted;
  await expect(visitor.getByRole('heading', { name: 'Ada Lovelace' })).toBeVisible();
  await expect(visitor.getByText('Writes programs for engines.')).toBeVisible();
  await expect(visitor.getByText('Programmer')).toBeVisible();
  expect(await visitor.content()).not.toContain('Globex');
  await expect(visitor.locator('meta[name=robots]')).toHaveAttribute('content', /noindex/);
  await expect(visitor.getByRole('link', { name: 'Made with Monolenz' })).toBeVisible();
  const pdf = await request.get(`/api/v1/shared/${link.split('/').pop()}/pdf`);
  expect((await pdf.body()).subarray(0, 5).toString()).toBe('%PDF-');

  await page.goto('/dashboard/insights');
  const shared = page.getByRole('region', { name: 'Shared resumes' });
  await expect(shared.getByRole('listitem')).toHaveText(/Secret plan for Globex\s*1/);

  await page.goto(`/dashboard/resumes/${resume.id}`);
  await page.getByRole('button', { name: 'Shared' }).click();
  await page.getByRole('button', { name: 'Turn off the link' }).click();
  await expect(page.getByRole('button', { name: 'Create a public link' })).toBeVisible();
  expect((await visitor.goto(link))?.status()).toBe(404);
});

test('upgrade to Pro and use what it unlocks', async ({ page, request }) => {
  const account = await createAccount(request);
  const resume = (await call(request, account, 'POST', '/resumes', {})).body.data;
  await signIn(page, account);
  await expect(page).toHaveURL(/\/dashboard/);
  await page.goto(`/dashboard/resumes/${resume.id}`);
  await page.getByRole('button', { name: /^Modern/ }).click();
  await expect(page.getByText('You can preview this template.')).toBeVisible();
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await page.getByRole('button', { name: 'See plans' }).click();

  await expect(page).toHaveURL(/\/dashboard\/settings/);
  await page.getByRole('button', { name: '€9 per month' }).click();
  await expect(page.getByText('Welcome to Pro')).toBeVisible();
  await expect(page).toHaveURL(/\/dashboard\/settings$/);
  await expect(page.getByText('Renews on March 17, 2030.')).toBeVisible();
  await page.getByLabel(/Remove “Made with Monolenz”/).check();
  await expect(page.getByText('Badge removed from your public pages')).toBeVisible();
  await page.goto(`/${account.username}`);
  await expect(page.getByRole('heading', { name: 'Ada Lovelace' })).toBeVisible();
  await expect(page.getByText('Made with Monolenz')).toHaveCount(0);

  await page.goto(`/dashboard/resumes/${resume.id}`);
  await page.getByRole('button', { name: /^Modern/ }).click();
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('Resume saved')).toBeVisible();
});

test('import a resume from text and complete what is missing', async ({ page, request }) => {
  const account = await createAccount(request);
  await signIn(page, account);
  await expect(page).toHaveURL(/\/dashboard/);
  await page.goto('/dashboard/profile/import');
  await expect(page.getByLabel('Resume file')).toBeEnabled();
  await page.getByLabel('Resume file').setInputFiles({
    name: 'cv.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('Analyst at Difference Ltd since March 2018. '.repeat(5)),
  });

  await expect(page.getByLabel(/Mathematics.*already in your profile/)).not.toBeChecked();
  await expect(page.getByText('Someone Else')).toHaveCount(0); // the profile already has a name
  const add = page.getByRole('button', { name: 'Add 2 entries' });
  await expect(add).toBeDisabled();
  await page.getByLabel('Start date (missing)').fill('2016-05-01');
  await add.click();
  await expect(page).toHaveURL(/\/dashboard\/profile\/edit/);

  const profile = (await call(request, account, 'GET', '/profiles/me')).body.data;
  expect(profile).toMatchObject({ display_name: 'Ada Lovelace', location: 'London' });
  const { blocks } = (await call(request, account, 'GET', '/profiles/me/versions/latest')).body.data;
  expect(blocks).toHaveLength(4);
  expect(JSON.stringify(blocks)).toMatch(/2018-03-01/);
  expect(JSON.stringify(blocks)).toMatch(/2016-05-01/);
});

test('import a PDF made by Monolenz itself', async ({ page, request }) => {
  const account = await createAccount(request);
  const resume = (await call(request, account, 'POST', '/resumes', {})).body.data;
  await call(request, account, 'PUT', `/resumes/${resume.id}`, { summary: 'Programs engines. '.repeat(10) });
  const pdf = await request.get(`/api/v1/resumes/${resume.id}/pdf`, {
    headers: { authorization: `Bearer ${account.token}` },
  });
  await signIn(page, account);
  await expect(page).toHaveURL(/\/dashboard/);
  await page.goto('/dashboard/profile/import');
  await expect(page.getByLabel('Resume file')).toBeEnabled();
  const sent = page.waitForRequest((r) => r.url().endsWith('/import/text'));
  await page
    .getByLabel('Resume file')
    .setInputFiles({ name: 'cv.pdf', mimeType: 'application/pdf', buffer: await pdf.body() });
  const { text } = (await sent).postDataJSON() as { text: string };
  expect(text).toContain('Ada Lovelace');
  expect(text).toContain('Analytical Engines');
});

test('check keywords, draft a letter, edit it and download it', async ({ page, request }) => {
  const account = await createAccount(request);
  const resume = (await call(request, account, 'POST', '/resumes', { name: 'Main' })).body.data;
  await signIn(page, account);
  await expect(page).toHaveURL(/\/dashboard/);
  await page.goto(`/dashboard/resumes/${resume.id}`);
  await page.getByRole('button', { name: 'Check keywords' }).click();
  await page.getByLabel('Job description').fill(JOB);
  await expect(page.getByRole('heading', { name: 'On this resume (1)' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Not in your profile (2)' })).toBeVisible();
  await page.keyboard.press('Escape');

  await page.getByRole('link', { name: 'Write a cover letter' }).click();
  await page.getByLabel('Job description').fill(JOB);
  await page.getByRole('button', { name: 'Write a draft' }).click();
  await expect(page).toHaveURL(/\/dashboard\/letters\/[0-9a-f-]+/);
  await page.getByLabel('Letter', { exact: true }).fill('My own words');
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'PDF' }).click();
  expect((await readFile(await (await download).path())).subarray(0, 5).toString()).toBe('%PDF-');
  await page.reload();
  await expect(page.getByLabel('Letter', { exact: true })).toHaveValue('My own words');
});

test('changing the password signs other browsers out, but not this one', async ({ page, request, browser }) => {
  const account = await createAccount(request);
  const other = await (await browser.newContext()).newPage();
  await signIn(page, account);
  await expect(page).toHaveURL(/\/dashboard/);
  await signIn(other, account);
  await expect(other).toHaveURL(/\/dashboard/);

  await page.goto('/dashboard/settings');
  await page.getByLabel('Current password').fill(PASSWORD);
  await page.getByLabel('New password', { exact: true }).fill('N3w-password!');
  await page.getByLabel('Confirm new password').fill('N3w-password!');
  await page.getByRole('button', { name: /update password/i }).click();
  await expect(page.getByText('Password updated')).toBeVisible();
  await page.goto('/dashboard/resumes');
  await expect(page.getByRole('heading', { name: 'Resumes' })).toBeVisible();

  await other.goto('/dashboard/resumes');
  await expect(other).toHaveURL(/\/login/);
  await expect(other.getByText('This session has ended.')).toBeVisible();
});

test('download everything as one file', async ({ page, request }) => {
  const account = await createAccount(request);
  await signIn(page, account);
  await expect(page).toHaveURL(/\/dashboard/);
  await page.goto('/dashboard/settings');
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download my data' }).click();
  const text = await readFile(await (await download).path(), 'utf8');
  expect(text).toContain('Analytical Engines');
  expect(text).not.toContain('password');
});

test('visitors see real prices, and links that do not work say so @mobile', async ({ page, request }) => {
  await page.goto('/');
  const pricing = page.locator('#pricing');
  await expect(pricing.getByText('€9', { exact: true })).toBeVisible();
  await expect(pricing.getByText('or €90 per year')).toBeVisible();

  await page.goto('/verify-email?token=nope');
  await page.getByRole('button', { name: 'Confirm my email' }).click();
  await expect(page.getByText(/invalid|expired|not work/i)).toBeVisible();
  expect((await page.goto('/r/doesnotexist1234567'))?.status()).toBe(404);
  expect(await (await request.get('/robots.txt')).text()).toContain('Disallow: /dashboard');
  expect((await request.get('/sitemap.xml')).status()).toBe(200);
});

test('the landing page demo follows the chosen job, and the chosen address survives sign-up @mobile', async ({
  page,
  request,
}) => {
  const taken = await createAccount(request);
  await page.goto('/');
  const lead = page.getByText('Support Team Lead');
  await expect(lead.locator('xpath=ancestor::*[@data-on][1]')).toHaveAttribute('data-on', 'false');
  await page.getByText('Engineering manager', { exact: true }).first().click();
  await expect(lead.locator('xpath=ancestor::*[@data-on][1]')).toHaveAttribute('data-on', 'true');
  // The page hides sideways overflow, so look at what sticks out instead.
  const outside = await page.evaluate(() =>
    [...document.querySelectorAll('main *, header *, footer *')]
      .filter((element) => element.getBoundingClientRect().right > window.innerWidth + 1)
      .map((element) => element.outerHTML.slice(0, 80))
  );
  expect(outside).toEqual([]);

  const address = page.getByLabel('Choose your page address').first();
  const submit = page.getByRole('button', { name: 'Create my page' }).first();
  await address.fill('ab');
  await submit.click();
  await expect(page.getByText(/at least 3 characters/)).toBeVisible();
  await address.fill(taken.username);
  await submit.click();
  await expect(page.getByText(`${taken.username} is taken.`)).toBeVisible();

  const username = unique('fresh');
  await address.fill(username);
  await submit.click();
  await expect(page).toHaveURL(/\/signup/);
  await expect(page.getByText(username)).toBeVisible();
  await page.getByLabel('Email').fill(`${username}@example.com`);
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign up' }).click();
  await expect(page.getByLabel('Username')).toHaveValue(username);
  await page.getByLabel('Your name').fill('Grace Hopper');
  await expect(page.getByLabel('Username')).toHaveValue(username);
});
