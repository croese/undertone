/**
 * M7b acceptance: non-chord tones in four parts (book ch. 28) and chromatic voice leading (ch. 29): examples
 * drawn with eighths, the "pick and place" menu, the embellish drill, and the chromatic rules in a lesson.
 */
import { expect, test } from './fixtures';

test('lesson: non-chord tones drawn as eighths, and added from the menu', async ({ page }) => {
  await page.goto('/course/ncts-in-four-parts');
  await expect(
    page.getByRole('img', { name: /A 4–3 suspension: the alto holds F4/ }),
  ).toBeVisible();
  const widget = page.getByRole('region', { name: /Select a note and add a non-chord tone/ });
  const staff = widget.getByRole('group', { name: /Select a note and add a non-chord tone/ });
  await staff.focus();
  // The cursor starts on the last chord; go to the first and select its soprano (C5, held into IV).
  for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('1');
  const menu = widget.getByRole('group', { name: /Non-chord tone for the soprano's C5/ });
  await menu.getByRole('button', { name: 'Upper neighbour (D5)' }).click();
  await expect(widget.getByRole('img', { name: /soprano C5 \(selected\) then D5/ })).toBeVisible();
  await expect(widget.getByText('No errors or warnings in 4 chords.')).toBeVisible();
  await page.screenshot({ path: test.info().outputPath('ncts-lesson.png'), fullPage: true });
});

test('drill: embellish a progression, the notes locked', async ({ page }) => {
  await page.goto('/drills/voice-leading.ncts?mode=write&tier=0&questions=1');
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(page.getByRole('heading', { name: /Add 2 non-chord tones/ })).toBeVisible();
  const entry = page.getByRole('group', { name: 'Your four parts' });
  await entry.focus();
  // Typing a letter adds nothing: the notes are given.
  const before = await entry.getByRole('img').getAttribute('aria-label');
  await page.keyboard.press('c');
  await expect(entry.getByRole('img')).toHaveAttribute('aria-label', before ?? '');
  await page.getByRole('button', { name: /^Check/ }).click();
  await expect(page.getByRole('region', { name: 'Feedback' })).toContainText(
    'You added 0 non-chord tones; 2 were asked for.',
  );
  await page.screenshot({ path: test.info().outputPath('embellish.png'), fullPage: true });
});

test('lesson: augmented sixths, with the Ger⁺⁶ 5ths marked', async ({ page }) => {
  await page.goto('/course/voice-leading-augmented-sixths');
  await expect(page.getByRole('img', { name: /Ger⁺⁶ straight to V: parallel 5ths/ })).toBeVisible();
  await page.screenshot({ path: test.info().outputPath('augmented-sixths.png'), fullPage: true });
});
