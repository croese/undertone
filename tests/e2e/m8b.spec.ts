/**
 * M8b acceptance: phrases in combination and form in popular music (book ch. 13 and 12): the phrase diagram
 * (a phrase a row, a timeline that follows playback), the pop-form sketch with its chord chart, and the two
 * drills.
 */
import { expect, test } from './fixtures';

/** Element screenshots draw the staves only with the keyboard dock out of the way. */
const HIDE_DOCK = '[data-keyboard-dock]{display:none !important}';

test('lesson: a parallel period, a phrase a row, with letters, cadences and a timeline', async ({
  page,
}) => {
  await page.goto('/course/periods');
  await page.addStyleTag({ content: HIDE_DOCK });
  const example = page.locator('figure').filter({ hasText: 'A parallel period: both phrases' });
  await expect(example.getByRole('img').first()).toHaveAccessibleName(/\[a\]/);
  await expect(example.getByRole('img').first()).toHaveAccessibleName(/\[a′\]/);
  await expect(example.getByRole('list', { name: 'Cadences' })).toContainText('HC');
  await expect(example.getByRole('list', { name: 'Parallel period' })).toContainText('Consequent');
  await expect(example.getByText(/begin alike, so it’s a parallel period/)).toBeVisible();
  await example.screenshot({ path: test.info().outputPath('period.png') });
});

test('lesson: elided phrases share a bar', async ({ page }) => {
  await page.goto('/course/elision');
  await page.addStyleTag({ content: HIDE_DOCK });
  const example = page.locator('figure').filter({ hasText: 'Two four-bar phrases, seven bars' });
  await expect(example.getByRole('list', { name: 'Phrase 2' })).toBeVisible();
  await expect(example.getByRole('img').first()).toHaveAccessibleName(/\[IAC · b\]/);
  await example.screenshot({ path: test.info().outputPath('elision.png') });
});

test('lesson: a pop sketch plays a section from the timeline', async ({ page }) => {
  await page.goto('/course/aaba-form');
  await page.addStyleTag({ content: HIDE_DOCK });
  const sketch = page.locator('figure').filter({ hasText: 'An original 32-bar AABA tune' });
  await expect(sketch.getByRole('table', { name: 'Chords' }).getByRole('row')).toHaveCount(8);
  await sketch.getByRole('button', { name: /Play B \(bridge\)/ }).click();
  await expect(sketch.getByText(/B \(bridge\): It ends on V, not I, so it’s open/)).toBeVisible();
  await expect(sketch.getByText(/Now playing: B \(bridge\)/)).toBeVisible();
  await sketch.screenshot({ path: test.info().outputPath('pop-sketch.png') });
});

test('drill: name the form of some phrases by eye', async ({ page }) => {
  await page.goto('/drills/phrase.forms?mode=read&tier=1&questions=1');
  await page.addStyleTag({ content: HIDE_DOCK });
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(page.getByRole('heading', { name: /what do these 2 phrases make/ })).toBeVisible();
  await page.getByRole('button', { name: 'Parallel period', exact: true }).click();
  const feedback = page.getByRole('region', { name: 'Feedback' });
  await expect(feedback).toContainText(/2 phrases, ending/);
  await expect(feedback.getByRole('list', { name: 'Cadences' })).toBeVisible();
  await page.screenshot({ path: test.info().outputPath('phrase-read.png'), fullPage: true });
});

test('drill: name a pop form by ear, with a timeline of numbered sections', async ({ page }) => {
  await page.goto('/drills/form.pop?mode=hear&tier=0&questions=1');
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(page.getByRole('heading', { name: /Listen to the whole song/ })).toBeVisible();
  await expect(page.getByRole('list', { name: 'Sections' }).first()).toContainText('1');
  await page.getByRole('button', { name: 'AABA', exact: true }).click();
  const feedback = page.getByRole('region', { name: 'Feedback' });
  await expect(feedback).toContainText(/(By their chords|12 bars)/);
  await page.screenshot({ path: test.info().outputPath('pop-hear.png'), fullPage: true });
});

test('drill: open or closed, from the chords', async ({ page }) => {
  await page.goto('/drills/form.pop?mode=read&tier=2&questions=1');
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(
    page.getByRole('heading', { name: /is this section .* open or closed/ }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Open', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Feedback' })).toContainText(/It ends on/);
});
