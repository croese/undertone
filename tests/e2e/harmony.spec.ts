/** M6a harmony: the progression builder in the Sandbox (typed, from the palette, played in; MIDI export). */
import { expect, test } from './fixtures';

test('Sandbox: build a progression, play a chord in, and save it as MIDI', async ({
  page,
  midi,
}) => {
  await page.goto('/sandbox?tab=progression');
  await page.getByLabel('Key', { exact: true }).selectOption('D-major');
  const input = page.getByRole('textbox', { name: 'Progression' });
  await input.fill('I IV');
  const chords = page.getByRole('list', { name: 'Chords' });
  await expect(chords.getByRole('button', { name: 'Play IV' })).toContainText('G');

  // After IV the flowchart goes on to ii, V or vii° (or home to I).
  await page
    .getByRole('group', { name: 'Seventh chords' })
    .getByRole('button', { name: 'V7 (usual next)' })
    .click();
  await page.getByLabel('Add each chord as I let go').check();
  await midi.chord([62, 66, 69]); // D F♯ A
  await expect(input).toHaveValue('I IV V7 I');
  await expect(page.getByTestId('flow')).toContainText('Every step follows the harmonic flowchart');
  await expect(page.locator('svg').first()).toBeVisible();

  const downloading = page.waitForEvent('download');
  await page.getByRole('button', { name: 'MIDI' }).click();
  expect((await downloading).suggestedFilename()).toBe('i-iv-v7-i-in-d-major.mid');
});
