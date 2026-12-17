/**
 * M7d acceptance: invention expositions and fugal answers (book ch. 30.7–30.8): the exposition widget with its
 * adjustments, subjects and answers in the fugue lesson, and the answer drill.
 */
import { expect, test } from './fixtures';

test('lesson: lay out an invention exposition, and turn the adjustments off', async ({ page }) => {
  await page.goto('/course/invention-expositions');
  const widget = page.getByRole('region', { name: 'Invention exposition' });
  await expect(
    widget.getByRole('img', {
      name: /An invention exposition in C major.*Upper \(treble clef\): sixteenth rest, E4 sixteenth, F4 sixteenth/,
    }),
  ).toBeVisible();
  await expect(
    widget.getByText(/In bar 3 the bass lands on G3 \(5̂\) instead of E3 \(3̂\)/),
  ).toBeVisible();
  await widget.getByRole('button', { name: 'Bass lands on 5̂, then 1̂' }).click();
  await expect(
    widget.getByText(/In bar 3 the bass lands on E3 \(3̂\), which isn’t in V/),
  ).toBeVisible();
  await widget.screenshot({ path: test.info().outputPath('invention-c-major.png') });

  await widget.getByRole('button', { name: 'd minor' }).click();
  await expect(widget.getByText(/uses the raised 6th and 7th/).first()).toBeVisible();
  await widget.getByRole('button', { name: 'Raised 6th and 7th under V' }).click();
  await expect(widget.getByText(/keeps the key’s own 6th and 7th/).first()).toBeVisible();
  await widget.screenshot({ path: test.info().outputPath('invention-d-minor.png') });
});

test('lesson: a tonal answer, its changed note and the real answer it doesn’t use', async ({
  page,
}) => {
  await page.goto('/course/fugue-analysis');
  const example = page.getByRole('img', {
    name: /The head is G–D.*Tonal answer \(treble clef\): D5 quarter, G5 quarter \(expected\).*Real answer \(not used\)/,
  });
  await expect(example).toBeVisible();
  await expect(
    page.getByText(/It's tonal: the subject's head, G4–D5, has 5̂ \(D\)/).first(),
  ).toBeVisible();
  await page
    .locator('figure')
    .filter({ has: example })
    .screenshot({ path: test.info().outputPath('tonal-answer.png') });
  const bach = page.locator('figure').filter({ hasText: 'BWV 847' });
  await expect(bach.getByRole('img')).toHaveAccessibleName(
    /Subject \(treble clef\): eighth rest, C5 sixteenth/,
  );
  await expect(bach).not.toContainText("couldn't be drawn");
  await bach.screenshot({ path: test.info().outputPath('bwv-847.png') });

  // "Your turn": the subject alone, until the answer is asked for.
  const quiz = page.locator('figure').filter({
    has: page.getByRole('img', { name: /\be minor/i }),
  });
  await expect(quiz.getByRole('img')).toHaveAccessibleName(/^A fugue subject in e minor/);
  await expect(quiz.getByRole('img')).not.toHaveAccessibleName(/answer/i);
  await expect(quiz.getByText(/It's tonal/)).toHaveCount(0);
  await quiz.getByRole('button', { name: 'Show the answer' }).click();
  await expect(quiz.getByRole('img')).toHaveAccessibleName(/Tonal answer/);
  await expect(quiz.getByText(/It's tonal: the subject's head/)).toBeVisible();
  await expect(quiz.getByText(/the opening B \(5̂\) is answered by E/)).toBeVisible();
});

test('drill: real or tonal, by eye', async ({ page }) => {
  await page.goto('/drills/fugue.answers?mode=read&tier=1&questions=1');
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(page.getByRole('heading', { name: /Is the answer real or tonal\?/ })).toBeVisible();
  await page.getByRole('button', { name: 'Real', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Feedback' })).toContainText(/It's (real|tonal)/);
  await page.screenshot({ path: test.info().outputPath('fugue-read.png'), fullPage: true });
});

test('drill: write an answer', async ({ page }) => {
  await page.goto('/drills/fugue.answers?mode=write&tier=0&questions=1');
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(page.getByRole('heading', { name: /Write its answer/ })).toBeVisible();
  await page.getByRole('button', { name: /^Check/ }).click();
  await expect(page.getByRole('region', { name: 'Feedback' })).toContainText(
    'Nothing was written.',
  );
  await page.screenshot({ path: test.info().outputPath('fugue-write.png'), fullPage: true });
});
