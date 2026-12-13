/**
 * M2b acceptance (PLAN §9 M2): name notes with the letter keys, write a key signature, and sight-read a
 * pattern on the (fake) MIDI keyboard. Answers don't have to be right; each session must finish and
 * be scheduled for review.
 */
import { expect, test } from './fixtures';

test('note naming: answer with the letter keys, and see the time target', async ({ page }) => {
  await page.goto('/drills/notes.treble?mode=read&questions=2');
  await page.getByRole('button', { name: 'Start' }).click();
  for (const name of ['Next', 'Finish']) {
    await expect(page.getByText('Name this note (or press its letter key).')).toBeVisible();
    await page.keyboard.press('e');
    await expect(page.getByRole('region', { name: 'Feedback' })).toBeVisible();
    await page.getByRole('button', { name }).click();
  }
  await expect(page.getByText(/Typical answer time: .* \(target 4 s\)/)).toBeVisible();
  await expect(page.getByTestId('next-review')).toBeVisible();
});

test('key signature: write one with the keyboard', async ({ page }) => {
  await page.goto('/drills/key-signatures.major?mode=write&questions=1');
  await page.getByRole('button', { name: 'Start' }).click();
  const entry = page.getByRole('group', { name: 'Your key signature' });
  await entry.focus();
  for (const key of ['b', 'b', 'e']) await page.keyboard.press(key);
  await expect(page.getByRole('img', { name: /Your key signature: B♭ E♭/ })).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('region', { name: 'Feedback' })).toBeVisible();
  await page.getByRole('button', { name: 'Finish' }).click();
  await expect(page.getByTestId('next-review')).toBeVisible();
});

test('sight-reading: play the note on the MIDI keyboard', async ({ page, midi }) => {
  await page.goto('/drills/sight-reading.notes?mode=play&questions=2');
  await expect(page.getByRole('link', { name: '● MIDI: 1 device' })).toBeVisible();
  await page.getByRole('button', { name: 'Start' }).click();
  for (const name of ['Next', 'Finish']) {
    await expect(page.getByText(/Play the 1 note /)).toBeVisible();
    await midi.tap(64);
    await expect(page.getByRole('region', { name: 'Feedback' })).toBeVisible();
    await page.getByRole('button', { name }).click();
  }
  await expect(page.getByTestId('next-review')).toBeVisible();
});
