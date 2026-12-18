/**
 * M8c acceptance: accompanimental textures and contrast between sections (book ch. 14 and 15): a pattern on the
 * staff and the step grid, the pattern player (patterns, mutes, tempo), the section comparison, and the two
 * drills.
 */
import { expect, test } from './fixtures';

/** Element screenshots draw the staves only with the keyboard dock out of the way. */
const HIDE_DOCK = '[data-keyboard-dock]{display:none !important}';

test('lesson: a pattern on the staff and the step grid', async ({ page }) => {
  await page.goto('/course/texture');
  await page.addStyleTag({ content: HIDE_DOCK });
  const example = page.locator('figure').filter({ hasText: 'One of the simplest accompaniments' });
  await expect(example.getByRole('img').first()).toHaveAccessibleName(
    /Repeated quarter-note chords over I V vi IV in C major/,
  );
  const grid = example.getByRole('table', { name: /step by step/ });
  await expect(grid.getByRole('row')).toHaveCount(3);
  await expect(grid.getByRole('cell', { name: 'beat 1: plays' }).first()).toBeVisible();
  await example.screenshot({ path: test.info().outputPath('quarters.png') });
});

test('lesson: the pattern player switches patterns and mutes parts', async ({ page }) => {
  await page.goto('/course/the-son-clave');
  await page.addStyleTag({ content: HIDE_DOCK });
  const player = page.locator('figure').filter({ hasText: 'Try it: the pattern player' });
  await player.getByRole('button', { name: 'The 3–2 son clave' }).click();
  const grid = player.getByRole('table', { name: /son clave, step by step/ });
  await expect(grid).toBeVisible();
  // Two bars, one block of rows each.
  await expect(grid.getByRole('rowheader', { name: 'Bar 2' })).toBeVisible();
  await expect(grid.getByRole('rowheader', { name: 'Clave' })).toHaveCount(2);
  await player.getByRole('group', { name: 'Parts' }).getByRole('button', { name: 'Clave' }).click();
  await expect(grid.getByRole('rowheader', { name: 'Clave' })).toHaveCount(0);
  await player.getByRole('button', { name: '▶ Play' }).click();
  await expect(player.getByRole('button', { name: '■ Stop' })).toBeVisible();
  await player.screenshot({ path: test.info().outputPath('son-clave.png') });
});

test('lesson: a contrast example marks what changes', async ({ page }) => {
  await page.goto('/course/elements-of-music');
  const example = page.locator('figure').filter({ hasText: 'Dynamics: the same notes' });
  const table = example.getByRole('table');
  await expect(table.getByRole('row', { name: /Dynamics/ })).toContainText('loud (changed)');
  await example.screenshot({ path: test.info().outputPath('contrast.png') });
  const quiz = page.locator('figure').filter({ hasText: 'Two things change here' });
  await expect(quiz.getByRole('table')).toHaveCount(0);
  await quiz.getByRole('button', { name: 'Show what changes' }).click();
  await expect(quiz.getByRole('table').getByText('(changed)')).toHaveCount(2);
});

test('drill: name an accompaniment from the staff and grid', async ({ page }) => {
  await page.goto('/drills/texture.accompaniment?mode=read&tier=0&questions=1');
  await page.addStyleTag({ content: HIDE_DOCK });
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(page.getByRole('heading', { name: /Which pattern is it/ })).toBeVisible();
  await expect(page.getByRole('table', { name: /step by step/ })).toBeVisible();
  await page.getByRole('button', { name: 'Alberti bass', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Feedback' })).toBeVisible();
  await page.screenshot({ path: test.info().outputPath('texture-read.png'), fullPage: true });
});

test('drill: which element changed between two sections', async ({ page }) => {
  await page.goto('/drills/contrast.sections?mode=hear&tier=0&questions=1');
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(page.getByRole('heading', { name: /What changes in the second/ })).toBeVisible();
  await expect(page.getByRole('list', { name: 'Sections' }).first()).toContainText('Section 1');
  await page.getByRole('button', { name: 'Dynamics', exact: true }).click();
  const feedback = page.getByRole('region', { name: 'Feedback' });
  await expect(feedback).toContainText(/same in both|changes/i);
  await page.screenshot({ path: test.info().outputPath('contrast-hear.png'), fullPage: true });
});
