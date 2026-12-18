/**
 * M8a acceptance: non-chord tones in a melody and motives (book ch. 10–11): labelled lesson examples, the
 * quiz reveal, the motive transformer, and the two drills.
 */
import { expect, test } from './fixtures';

/** Element screenshots draw the staves only with the keyboard dock out of the way. */
const HIDE_DOCK = '[data-keyboard-dock]{display:none !important}';

test('lesson: a melody with its non-chord tones labelled', async ({ page }) => {
  await page.goto('/course/non-chord-tones');
  await page.addStyleTag({ content: HIDE_DOCK });
  const example = page.locator('figure').filter({ hasText: 'three non-chord tones' });
  await expect(example.getByRole('img')).toHaveAccessibleName(/D5 quarter \[PT\]/);
  await expect(example.getByRole('img')).toHaveAccessibleName(/\[9–8\]/);
  await expect(example.getByText(/so it's a suspension \(9–8\)/)).toBeVisible();
  await example.screenshot({ path: test.info().outputPath('nct-example.png') });
});

test('lesson: "Your turn" hides the analysis until asked', async ({ page }) => {
  await page.goto('/course/incomplete-neighbours');
  await page.addStyleTag({ content: HIDE_DOCK });
  const quiz = page.locator('figure').filter({ hasText: 'Three non-chord tones.' });
  await expect(quiz.getByRole('img')).not.toHaveAccessibleName(/\[IN\]/);
  await expect(quiz.getByText(/incomplete neighbour\./)).toHaveCount(0);
  await quiz.getByRole('button', { name: 'Show the analysis' }).click();
  await expect(quiz.getByRole('img')).toHaveAccessibleName(/B4 quarter \[IN\]/);
  await expect(quiz.getByText(/B4 isn't in the chord: reached by leap/)).toBeVisible();
  await quiz.screenshot({ path: test.info().outputPath('nct-quiz.png') });
});

test('lesson: the motive transformer inverts Bach’s motive along the scale', async ({ page }) => {
  await page.goto('/course/melodic-alteration');
  await page.addStyleTag({ content: HIDE_DOCK });
  const widget = page.getByRole('region', { name: 'Motive transformer' });
  await widget
    .getByRole('group', { name: 'Alteration' })
    .getByRole('button', { name: 'Inversion' })
    .click();
  await expect(widget.getByRole('img')).toHaveAccessibleName(
    /Inversion \(treble clef\): sixteenth rest, C4 sixteenth, B3 sixteenth, A3 sixteenth, G3 sixteenth/,
  );
  await widget.screenshot({ path: test.info().outputPath('motive-transformer.png') });
});

test('drill: name a non-chord tone by eye', async ({ page }) => {
  await page.goto('/drills/nct.melody?mode=read&tier=3&questions=1');
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(page.getByRole('heading', { name: /What is the marked note/ })).toBeVisible();
  await page.getByRole('button', { name: 'Chord tone', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Feedback' })).toContainText(/(Yes\. |It's )/);
  await page.screenshot({ path: test.info().outputPath('nct-read.png'), fullPage: true });
});

test('drill: name a non-chord tone by ear', async ({ page }) => {
  await page.goto('/drills/nct.melody?mode=hear&tier=2&questions=1');
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(page.getByRole('heading', { name: /with one non-chord tone/ })).toBeVisible();
  await page.getByRole('button', { name: 'Passing tone', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Feedback' })).toBeVisible();
});

test('drill: write a non-chord tone in the gap', async ({ page }) => {
  await page.goto('/drills/nct.melody?mode=write&tier=1&questions=1');
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(page.getByRole('heading', { name: /in the gap/ })).toBeVisible();
  await page.getByRole('button', { name: /^Check/ }).click();
  await expect(page.getByRole('region', { name: 'Feedback' })).toContainText(
    'Nothing was written. For example:',
  );
  await page.screenshot({ path: test.info().outputPath('nct-write.png'), fullPage: true });
});

test('drill: name and write a motive’s alteration', async ({ page }) => {
  await page.goto('/drills/motive.alterations?mode=read&tier=1&questions=1');
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(page.getByRole('heading', { name: /How is it altered\?/ })).toBeVisible();
  await page.getByRole('button', { name: 'Inversion', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Feedback' })).toBeVisible();
  await page.screenshot({ path: test.info().outputPath('motive-read.png'), fullPage: true });

  await page.goto('/drills/motive.alterations?mode=write&tier=0&questions=1');
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(page.getByRole('heading', { name: /Write its/ })).toBeVisible();
  await page.getByRole('button', { name: /^Check/ }).click();
  await expect(page.getByRole('region', { name: 'Feedback' })).toContainText(
    'Nothing was written.',
  );
});
