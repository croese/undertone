/**
 * M4a acceptance: a lesson is read, its try-it finished, and the course map shows it done; a backup
 * carries that progress into a fresh browser.
 */
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';

const LESSON = '/course/introduction-to-intervals';

async function finishTryIt(page: Page) {
  const tryIt = page.getByRole('region', { name: 'Try it' });
  await tryIt.getByRole('button', { name: 'Start' }).click();
  for (let i = 0; i < 5; i++) {
    await tryIt.getByRole('group', { name: 'Answers' }).getByRole('button').first().click();
    const next = tryIt.getByRole('button', { name: /^(Next|Finish)$/ });
    if (await next.isVisible()) await next.click();
  }
  await expect(tryIt.getByText(/Lesson complete/)).toBeVisible();
}

test('lessons: open a lesson, finish its try-it, see it done on the course map', async ({
  page,
}) => {
  await page.goto('/course');
  await page.getByRole('link', { name: '5.1 Introduction to intervals' }).click();
  await expect(
    page.getByRole('heading', { level: 1, name: 'Introduction to intervals' }),
  ).toBeVisible();
  await expect(page.getByText('Started', { exact: true })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Interval explorer' })).toBeVisible();

  await finishTryIt(page);
  await expect(page.getByText('Done', { exact: true })).toBeVisible();

  await page.getByRole('link', { name: 'Course', exact: true }).first().click();
  await expect(page.getByText(/1 of \d+ lessons done/)).toBeVisible();
});

test('backup: download, then restore into a fresh browser', async ({ page, browser }) => {
  await page.goto(LESSON);
  await finishTryIt(page);

  await page.goto('/');
  await expect(page.getByTestId('backup-reminder')).toBeVisible();
  await page.goto('/settings');
  const downloading = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download backup' }).click();
  const download = await downloading;
  expect(download.suggestedFilename()).toMatch(/^undertone-backup-.*\.json$/);
  const path = await download.path();
  await page.goto('/');
  await expect(page.getByTestId('backup-reminder')).toBeHidden();

  const fresh = await browser.newContext();
  const other = await fresh.newPage();
  await other.goto('/course');
  await expect(other.getByText(/0 of \d+ lessons done/)).toBeVisible();
  await other.goto('/settings');
  await other.getByLabel('Restore from a file…').setInputFiles(path);
  const restore = other.getByRole('group', { name: 'Restore backup' });
  await expect(restore).toContainText('1 session');
  await other.getByLabel(/Replace everything here/).check();
  await other.getByRole('button', { name: 'Replace my progress' }).click();
  await expect(other.getByText(/now the backup’s/)).toBeVisible();

  await other.goto('/course');
  await expect(other.getByText(/1 of \d+ lessons done/)).toBeVisible();
  await fresh.close();
});
