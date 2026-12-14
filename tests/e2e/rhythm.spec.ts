/**
 * M5a acceptance: the rhythm drills draw rhythms (in the prompt and in the answer buttons) and answer with the
 * buttons; a chapter 4 lesson plays its examples and runs the metronome.
 */
import { expect, test } from './fixtures';

test('rhythm drills: read and hear questions answered with the buttons', async ({ page }) => {
  for (const url of [
    '/drills/rhythm.meter?mode=read',
    '/drills/rhythm.meter?mode=hear',
    '/drills/rhythm.time-signatures?mode=read',
    '/drills/rhythm.notation-errors?mode=read',
    '/drills/rhythm.tuplets?mode=read',
    '/drills/rhythm.hearing?mode=hear',
  ]) {
    await page.goto(`${url}&questions=1`);
    await page.getByRole('button', { name: 'Start' }).click();
    const answers = page.getByRole('group', { name: 'Answers' });
    if (url.includes('rhythm.hearing')) {
      // The options are notated rhythms.
      await expect(answers.getByRole('img', { name: /^[ABC]\. Rhythm in \d+\/\d+/ })).toHaveCount(
        3,
      );
    } else if (url.includes('mode=read')) {
      await expect(page.getByRole('img', { name: /^Question\. Rhythm/ })).toBeVisible();
    }
    await answers.getByRole('button').first().click();
    const feedback = page.getByRole('region', { name: 'Feedback' });
    await expect(feedback).toBeVisible();
    await expect(feedback.getByRole('img', { name: /^Correct answer/ })).toBeVisible();
    await page.getByRole('button', { name: 'Finish' }).click();
    await expect(page.getByTestId('next-review')).toBeVisible();
  }
});

test('meter lesson: examples play, and the metronome starts and stops', async ({ page }) => {
  await page.goto('/course');
  await page.getByRole('link', { name: '4.4 Meter' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Meter' })).toBeVisible();
  await page.getByRole('button', { name: /^Play: 6\/8 is compound duple/ }).click();
  const metronome = page.getByRole('region', { name: 'Metronome' });
  await metronome.getByRole('button', { name: 'Start' }).click();
  await metronome.getByRole('button', { name: 'Stop' }).click();
  await expect(metronome.getByRole('button', { name: 'Start' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Try it' })).toBeVisible();
});
