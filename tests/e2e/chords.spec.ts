/**
 * M3a acceptance: write a triad with the keyboard (Enter right after the last letter must check all
 * of it), answer functional-hearing and cadence questions, and use the Sandbox's circle of fifths and
 * chord ladder.
 */
import { expect, test } from './fixtures';

test('chord writing: a triad typed and checked at once is checked whole', async ({ page }) => {
  await page.goto('/drills/triads.quality?mode=write&questions=1');
  await page.getByRole('button', { name: 'Start' }).click();
  await page.getByRole('group', { name: 'Your answer' }).focus();
  for (const key of ['c', 'e', 'g']) await page.keyboard.press(key);
  await page.keyboard.press('Enter');
  const feedback = page.getByRole('region', { name: 'Feedback' });
  await expect(feedback).toBeVisible();
  // Either right (C major) or wrong with all three notes in "Yours".
  if ((await feedback.getAttribute('data-result')) === 'wrong') {
    await expect(
      feedback.getByRole('img', { name: /^Your answer\. .*C\d.* E\d.* G\d/ }),
    ).toBeVisible();
  }
  await page.getByRole('button', { name: 'Finish' }).click();
  await expect(page.getByTestId('next-review')).toBeVisible();
});

test('functional hearing and cadences: answer with the buttons', async ({ page }) => {
  for (const url of [
    '/drills/roman.hearing?mode=hear',
    '/drills/scale-degrees.hearing?mode=hear',
    '/drills/cadences?mode=read',
  ]) {
    await page.goto(`${url}&questions=1`);
    await page.getByRole('button', { name: 'Start' }).click();
    if (!url.includes('cadences')) {
      await expect(page.getByRole('button', { name: '▶ Without the cadence' })).toBeVisible();
    }
    await page.getByRole('group', { name: 'Answers' }).getByRole('button').first().click();
    await expect(page.getByRole('region', { name: 'Feedback' })).toBeVisible();
    await page.getByRole('button', { name: 'Finish' }).click();
    await expect(page.getByTestId('next-review')).toBeVisible();
  }
});

test('Sandbox: the circle of fifths sets the key for the chord ladder', async ({ page }) => {
  await page.goto('/sandbox?tab=circle');
  await page.getByRole('button', { name: /^A major, 3 sharps/ }).click();
  await expect(page.getByLabel('Key', { exact: true })).toHaveValue('A-major');
  await page.getByRole('tab', { name: 'Chord ladder' }).click();
  await expect(page.getByRole('button', { name: /^V: E, major triad/ })).toBeVisible();
});
