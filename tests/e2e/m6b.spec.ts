/**
 * M6b acceptance: melodic dictation (written with its rhythm, and played back), and the chromatic-harmony
 * lessons and drills (book ch. 19–21).
 */
import { expect, test } from './fixtures';

test('melodic dictation: write a melody with its rhythm, then play one back', async ({ page }) => {
  await page.goto('/drills/melody.dictation?mode=hear&tier=2&questions=1');
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(page.getByRole('heading', { name: /A cadence sets the key/ })).toBeVisible();
  const entry = page.getByRole('group', { name: 'Your melody' });
  await entry.click();
  for (const k of ['c', 'd', 'e']) await page.keyboard.press(k);
  await expect(entry.getByRole('img', { name: /Your melody/ })).toBeVisible();
  await page.keyboard.press('Enter');
  const feedback = page.getByRole('region', { name: 'Feedback' });
  await expect(feedback.getByRole('img', { name: /^Correct answer/ })).toBeVisible();
  await page.screenshot({ path: test.info().outputPath('melody.png'), fullPage: true });
  await page.getByRole('button', { name: 'Finish' }).click();

  await page.goto('/drills/melody.dictation?mode=play&questions=1');
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(page.getByRole('heading', { name: /play back the melody/ })).toBeVisible();
});
