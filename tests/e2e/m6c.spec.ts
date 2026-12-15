/**
 * M6c acceptance: the modulation lessons (book ch. 22–23), the pivot-chord finder, key changes in the
 * progression builder, and the modulation drills.
 */
import { expect, test } from './fixtures';

test('pivot-chord finder: choose keys and a pivot, then open it in the progression builder', async ({
  page,
}) => {
  await page.goto('/course/diatonic-pivot-chords');
  const finder = page.getByRole('region', { name: 'Pivot-chord finder' });
  await expect(finder.getByTestId('relation')).toContainText(
    'G major is the dominant (V) of C major',
  );
  await expect(finder.getByRole('list', { name: 'The pivot' })).toContainText('C: I G: vi=ii V7 I');
  await expect(finder.getByRole('img', { name: /C: I G: vi=ii V7 I/ })).toBeVisible();
  await page.screenshot({ path: test.info().outputPath('finder.png'), fullPage: true });

  await finder.getByRole('link', { name: 'Open it in the progression builder' }).click();
  await expect(page).toHaveURL(/\/sandbox\?tab=progression/);
  await expect(page.getByRole('textbox', { name: 'Progression' })).toHaveValue(
    'C: I G: vi=ii V7 I',
  );
  await expect(page.getByRole('button', { name: 'Play ii' })).toContainText(
    'pivot: vi in C major = ii in G major',
  );
  await expect(page.getByRole('heading', { name: 'Add a chord in G major' })).toBeVisible();
  await page.screenshot({ path: test.info().outputPath('builder.png'), fullPage: true });
});

test('enharmonic lessons: V7 = Ger+6 and the diminished seventh in four keys', async ({ page }) => {
  await page.goto('/course/v7-and-german-sixth-pivots');
  const finder = page.getByRole('region', { name: 'Pivot-chord finder' });
  await finder
    .getByRole('group', { name: /^Enharmonic pivots/ })
    .getByRole('button', { name: /^V7 in C major = Ger\+6 in b minor/ })
    .click();
  await expect(finder.getByRole('list', { name: 'The pivot' })).toContainText('C: I b: V7=Ger+6');
  await page.screenshot({ path: test.info().outputPath('enharmonic.png'), fullPage: true });

  await page.goto('/course/diminished-seventh-pivots');
  await expect(page.getByRole('img', { name: /E♯–G♯–B–D/ })).toBeVisible();
  await page.screenshot({ path: test.info().outputPath('dim7.png'), fullPage: true });
});

test('modulation drill: find the pivot, then hear where it went', async ({ page }) => {
  await page.goto('/drills/modulation.pivot?mode=read&tier=1&questions=1');
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(page.getByRole('heading', { name: /modulate/ })).toBeVisible();
  await page.screenshot({ path: test.info().outputPath('drill-read.png'), fullPage: true });
  await page.getByRole('group', { name: 'Answers' }).getByRole('button').first().click();
  await expect(page.getByRole('region', { name: 'Feedback' })).toBeVisible();
  await page.screenshot({ path: test.info().outputPath('drill-feedback.png'), fullPage: true });

  await page.goto('/drills/modulation.pivot?mode=hear&questions=1');
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(page.getByRole('heading', { name: /where does it go/ })).toBeVisible();
});
