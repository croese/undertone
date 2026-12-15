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

test('chromatic lessons: the borrow palette, N6 in a cadence and the augmented-sixth builder', async ({
  page,
}) => {
  await page.goto('/course/mode-mixture');
  const palette = page.getByRole('region', { name: 'Borrowed chords' });
  await palette
    .getByRole('group', { name: 'Borrowed from c minor' })
    .getByRole('button', { name: '♭VI (A♭)' })
    .click();
  await expect(palette.getByRole('list', { name: 'Where it comes from' })).toContainText(
    'From c minor: A♭ (♭6̂), E♭ (♭3̂).',
  );
  await page.screenshot({ path: test.info().outputPath('mixture.png'), fullPage: true });

  await page.goto('/course/neapolitan-chord');
  const n6 = page.getByRole('region', { name: 'The Neapolitan sixth' });
  await n6.getByRole('button', { name: 'Through the cadential ⁶₄' }).click();
  await expect(n6.getByRole('img', { name: /i – N6 – i6\/4 – V – i/ })).toBeVisible();
  await page.screenshot({ path: test.info().outputPath('neapolitan.png'), fullPage: true });

  await page.goto('/course/augmented-sixth-chords');
  const builder = page.getByRole('region', { name: 'Augmented sixth chords' });
  await builder.getByRole('button', { name: 'German (Ger+6)' }).click();
  await builder.getByRole('button', { name: 'Hear it as V⁷ of ♭II' }).click();
  await expect(builder.getByRole('img', { name: /F7 as V7 of ♭II \(B♭\)/ })).toBeVisible();
  await page.screenshot({ path: test.info().outputPath('aug6.png'), fullPage: true });
  await expect(page.getByRole('region', { name: 'Try it' })).toBeVisible();
});
