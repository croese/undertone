/**
 * M4b acceptance: the placement test runs and records a result; a custom set is made, run and kept after a
 * reload; Clear progress empties the course map.
 */
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';

/** Answer a choice question with its first option, then move on. */
async function answerFirst(page: Page, scope = page.locator('main')) {
  await scope.getByRole('group', { name: 'Answers' }).getByRole('button').first().click();
  const next = scope.getByRole('button', { name: /^(Next|Finish)$/ });
  if (await next.isVisible()) await next.click();
}

test('placement test: offered on a fresh Home, skips through to a result', async ({ page }) => {
  await page.goto('/');
  await page
    .getByRole('region', { name: 'New here?' })
    .getByRole('link', { name: 'Take the placement test' })
    .click();
  await page.getByRole('button', { name: 'Start the test' }).click();
  await expect(page.getByText(/Chapter 1: Basic Concepts \(1 of 26\)/)).toBeVisible();

  const skip = page.getByRole('button', { name: 'I don’t know this' });
  const results = page.getByRole('heading', { name: 'Placement test: results' });
  while (!(await results.isVisible())) {
    if (await skip.isVisible()) await skip.click();
  }
  await expect(page.getByText(/No lessons placed out this time/)).toBeVisible();

  await page.getByRole('link', { name: 'See the course' }).click();
  await expect(page.getByText(/Want to check again\?/)).toBeVisible();
  await page.goto('/');
  await expect(page.getByRole('region', { name: 'New here?' })).toHaveCount(0);
});

test('custom sets: make one from a drill page, run it, and find it after a reload', async ({
  page,
}) => {
  await page.goto('/drills/notes.treble');
  await page.getByRole('link', { name: 'Start a custom set with this drill' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'New set' })).toBeVisible();
  await page.getByLabel('Name', { exact: true }).fill('Treble warm-up');
  await page.getByLabel('Questions per block').selectOption('5');
  await page.getByRole('button', { name: 'Add block' }).click();
  await page.getByRole('button', { name: 'Save set' }).click();

  await expect(page.getByRole('heading', { level: 1, name: 'Treble warm-up' })).toBeVisible();
  await page.getByRole('button', { name: 'Start' }).click();
  for (let i = 0; i < 5; i++) await answerFirst(page);
  await expect(page.getByText(/Next review:/)).toBeVisible(); // the block is saved
  await page.getByRole('button', { name: 'Finish' }).click();
  await expect(page.getByRole('heading', { name: 'Treble warm-up: done' })).toBeVisible();

  await page.goto('/sets');
  await page.reload();
  await expect(page.getByRole('link', { name: 'Treble warm-up' })).toBeVisible();
  await page.goto('/drills');
  await expect(page.getByText(/Read: 1 of \d+ tiers started/).first()).toBeVisible();
});

test('clear progress: a finished lesson is no longer done', async ({ page }) => {
  await page.goto('/course/introduction-to-intervals');
  const tryIt = page.getByRole('region', { name: 'Try it' });
  await tryIt.getByRole('button', { name: 'Start' }).click();
  for (let i = 0; i < 5; i++) await answerFirst(page, tryIt);
  await expect(tryIt.getByText(/Lesson complete/)).toBeVisible();

  await page.goto('/settings');
  await page.getByRole('button', { name: /^Clear progress/ }).click();
  await page.getByRole('button', { name: 'Clear my progress' }).click();
  await expect(page.getByText('Progress cleared. Your settings are as they were.')).toBeVisible();
  await page.goto('/course');
  await expect(page.getByText(/0 of \d+ lessons done/)).toBeVisible();
});
