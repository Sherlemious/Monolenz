import { readFile } from 'node:fs/promises';
import { createAccount, expect, signIn, test } from './fixtures';

test.beforeEach(async ({ page }) => {
  page.on('dialog', (dialog) => dialog.accept());
});

test('edit content, publish it, then restore the earlier version', async ({ page, request }) => {
  const account = await createAccount(request);
  await signIn(page, account);
  await expect(page).toHaveURL(/\/dashboard/);
  await page.goto('/dashboard/profile/edit?tab=content&section=skill');

  const sections = page.getByRole('navigation', { name: 'Sections' });
  await expect(sections.getByRole('button', { name: /Skills/ })).toBeVisible();
  await page.getByRole('button', { name: 'Add Skill' }).first().click();
  await page.getByLabel('Skill Name').fill('Punch cards');
  await page.getByLabel('Category').fill('Hardware');
  await page.getByRole('button', { name: /Save changes/ }).click();
  await expect(page.getByText('Saved. Your public page is up to date.')).toBeVisible();

  await page.goto(`/${account.username}`);
  await expect(page.getByText('Punch cards')).toBeVisible();
  await expect(page.getByText('Analytical Engines')).toBeVisible();

  await page.goto('/dashboard/profile/history');
  await page.getByRole('button', { name: /Saved changes.*2 entries/ }).click();
  await page.getByRole('button', { name: 'Restore this version' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Restore', exact: true }).click();
  await expect(page.getByRole('dialog')).toBeHidden();

  await page.goto(`/${account.username}`);
  await expect(page.getByText('Analytical Engines')).toBeVisible();
  await expect(page.getByText('Punch cards')).toHaveCount(0);
});

test('missing required fields are explained instead of saved', async ({ page, request }) => {
  const account = await createAccount(request);
  await signIn(page, account);
  await expect(page).toHaveURL(/\/dashboard/);
  await page.goto('/dashboard/profile/edit?tab=content&section=project');
  await page.getByRole('button', { name: 'Add Project' }).first().click();
  await page.getByRole('button', { name: /Save changes/ }).click();
  await expect(page.getByText('Please fix validation errors before saving')).toBeVisible();
});

test('export the profile as JSON Resume', async ({ page, request }) => {
  const account = await createAccount(request);
  await signIn(page, account);
  await expect(page).toHaveURL(/\/dashboard/);
  await page.goto('/dashboard/profile');
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export' }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe(`${account.username}-resume.json`);
  const resume = JSON.parse(await readFile(await file.path(), 'utf8'));
  expect(resume.basics.name).toBe('Ada Lovelace');
  expect(resume.work[0]).toMatchObject({ name: 'Analytical Engines', position: 'Programmer', startDate: '2020-01-01' });
  expect(resume.skills[0].name).toBe('Mathematics');
});

test('public pages work without an account @mobile', async ({ page, request }) => {
  const account = await createAccount(request);
  await page.goto(`/${account.username}`);
  await expect(page.getByRole('heading', { name: 'Ada Lovelace' })).toBeVisible();
  await expect(page.getByText('Analytical Engines')).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow, 'horizontal overflow').toBeLessThanOrEqual(0);
  expect((await page.goto('/nobody-by-this-name'))?.status()).toBe(404);
  expect((await page.goto('/'))?.status()).toBe(200);
});
