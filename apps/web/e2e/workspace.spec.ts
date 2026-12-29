import { readFile } from 'node:fs/promises';
import { call, createAccount, expect, signIn, test } from './fixtures';

test('build a resume, preview it, download it and duplicate it', async ({ page, request }) => {
  const account = await createAccount(request);
  await signIn(page, account);
  await expect(page).toHaveURL(/\/dashboard/);
  await page.goto('/dashboard/resumes');
  await page.getByRole('button', { name: 'Create your first resume' }).click();
  await expect(page).toHaveURL(/\/dashboard\/resumes\/[0-9a-f-]+/);
  await expect(page.getByRole('img', { name: /Resume page 1 of/ })).toBeVisible({ timeout: 30_000 });

  await page.goto('/dashboard/resumes');
  const items = page.getByRole('listitem').filter({ has: page.getByRole('button', { name: /^Duplicate/ }) });
  await expect(items).toHaveCount(1);
  const download = page.waitForEvent('download');
  await items.getByRole('button', { name: 'PDF' }).click();
  const pdf = await readFile(await (await download).path());
  expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');

  await page.getByRole('button', { name: /^Duplicate/ }).click();
  await expect(items).toHaveCount(2);
  await expect(page.getByRole('heading', { name: /\(copy\)$/ })).toBeVisible();
  await page.reload();
  await expect(items).toHaveCount(2);
});

test('track an application from saved to interviewing and export it', async ({ page, request }) => {
  const account = await createAccount(request);
  await signIn(page, account);
  await expect(page).toHaveURL(/\/dashboard/);
  await page.goto('/dashboard/applications');
  await page.getByRole('button', { name: 'Log application' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Role').fill('Analyst');
  await dialog.getByLabel('Company').fill('=Babbage & Co');
  await dialog.locator('button[type=submit]').click();
  await expect(page.getByText('Application added')).toBeVisible();

  await page.getByRole('button', { name: 'Move or edit Analyst at =Babbage & Co' }).click();
  // The board moves the card before the save finishes, so wait for the save itself.
  const saved = page.waitForResponse(
    (r) => r.request().method() !== 'GET' && r.url().includes('/api/v1/applications/')
  );
  await page.getByRole('menuitem', { name: 'Interviewing' }).click();
  expect((await saved).ok()).toBe(true);
  await expect(page.getByText('heard back from 1 of 1 (100%)')).toBeVisible();
  await page.reload();
  await expect(page.getByText('heard back from 1 of 1 (100%)')).toBeVisible();

  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export CSV' }).click();
  const file = await download;
  expect(file.suggestedFilename()).toMatch(/^applications-\d{4}-\d{2}-\d{2}\.csv$/);
  expect(await readFile(await file.path(), 'utf8')).toContain("Analyst,'=Babbage & Co,interviewing");
});

test('dashboard pages fit a phone @mobile', async ({ page, request }) => {
  const account = await createAccount(request);
  await signIn(page, account);
  await expect(page).toHaveURL(/\/dashboard/);
  const resume = (await call(request, account, 'POST', '/resumes', { name: 'Backend' })).body.data.id;
  const letter = (await call(request, account, 'POST', '/cover-letters', { title: 'Letter' })).body.data.id;
  for (const path of [
    '',
    '/profile',
    '/profile/edit',
    '/profile/history',
    '/profile/import',
    '/resumes',
    `/resumes/${resume}`,
    '/letters',
    `/letters/${letter}`,
    '/applications',
    '/insights',
    '/settings',
  ]) {
    await page.goto(`/dashboard${path}`);
    await expect(page.getByRole('heading').first()).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, `horizontal overflow on /dashboard${path}`).toBeLessThanOrEqual(0);
  }
});
