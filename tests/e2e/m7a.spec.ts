/**
 * M7a acceptance: four-part writing (book ch. 26–27): the live voice-leading checker in the Sandbox and in
 * the lessons, chorale examples with their mistakes marked, and the four-part drills.
 */
import { expect, test } from './fixtures';

test('Sandbox checker: chords played in get voices, and parallels are found', async ({
  page,
  midi,
}) => {
  await page.goto('/sandbox?tab=voices');
  const checker = page.getByRole('region', { name: 'Voice-leading checker' });
  await page.getByRole('group', { name: 'Four-part writing' }).focus();
  // I – IV with the bass and tenor in parallel 5ths (C3–G3 to F3–C4).
  await midi.chord([48, 55, 64, 72]);
  await midi.chord([53, 60, 65, 69]);
  await expect(checker.getByRole('listitem').first()).toContainText(
    'Error: Parallel 5ths between the bass and tenor from chord 1 to chord 2',
  );
  await expect(
    checker.getByRole('img', {
      name: /soprano C5, alto E4, tenor G3 \(wrong\), bass C3 \(wrong\)/,
    }),
  ).toBeVisible();
  await page.screenshot({ path: test.info().outputPath('sandbox-checker.png'), fullPage: true });

  // Clear, and play I – IV with the tenor holding C: no errors.
  await checker.getByRole('button', { name: 'Clear' }).click();
  await page.getByRole('group', { name: 'Four-part writing' }).focus();
  await midi.chord([48, 60, 64, 67]);
  await midi.chord([53, 60, 65, 69]);
  await expect(checker.getByText('No errors or warnings in 2 chords.')).toBeVisible();
});

test('lesson: chorale examples with their mistakes marked, and a progression to fix', async ({
  page,
}) => {
  await page.goto('/course/objectionable-parallels');
  await expect(
    page.getByRole('img', { name: /Parallel 5ths: bass and tenor go from C–G to F–C/ }),
  ).toBeVisible();
  const widget = page.getByRole('region', { name: 'Fix the parallel 5ths and octaves.' });
  await expect(widget.getByText('4 errors, 0 warnings.')).toBeVisible();
  await page.screenshot({ path: test.info().outputPath('lesson.png'), fullPage: true });
});

test('drills: realize over a given bass, and find the error', async ({ page }) => {
  await page.goto('/drills/voice-leading.realize?mode=write&tier=0&questions=1');
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(
    page.getByRole('heading', { name: /Write it in four parts above the bass given/ }),
  ).toBeVisible();
  await expect(page.getByRole('group', { name: 'Your four parts' })).toBeVisible();
  await page.getByRole('button', { name: /^Check/ }).click();
  const feedback = page.getByRole('region', { name: 'Feedback' });
  await expect(feedback).toContainText('Chord 1 (I) has no tenor or alto or soprano.');
  await page.screenshot({ path: test.info().outputPath('realize.png'), fullPage: true });

  await page.goto('/drills/voice-leading.errors?mode=read&tier=0&questions=1');
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(
    page.getByRole('heading', { name: /One rule is broken. Which one\?/ }),
  ).toBeVisible();
  await page.getByRole('group', { name: 'Answers' }).getByRole('button').first().click();
  await expect(page.getByRole('region', { name: 'Feedback' })).toContainText('Fixed: the');
  await page.screenshot({ path: test.info().outputPath('find-error.png'), fullPage: true });
});
