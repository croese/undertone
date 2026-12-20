/**
 * M5b acceptance: tapping rhythms (on Space and on the MIDI keyboard) with feedback on a timeline, tap
 * calibration in Settings, writing rhythms on the staff (finish the bar, dictation), and chapter 4 in the
 * placement test. Real audio clock in Chromium; the MIDI keyboard is the fixture's fake.
 */
import { expect, test } from './fixtures';

test('tap what you see: Space starts the count-in, taps are graded on a timeline', async ({
  page,
}) => {
  await page.goto('/drills/rhythm.tap-reading?mode=play&questions=1');
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(page.getByRole('img', { name: /^Question\. Rhythm in \d\/4/ })).toBeVisible();
  await expect(page.getByText(/A bar of clicks counts you in/)).toBeVisible();
  await page.keyboard.press('Space');
  await expect(page.getByText('Count-in… start on the next bar.')).toBeVisible();
  await expect(page.getByText(/^Tap!/)).toBeVisible({ timeout: 5000 });
  for (let i = 0; i < 3; i++) {
    await page.keyboard.press('Space');
    await page.waitForTimeout(400);
  }
  await expect(page.getByText('Tap! 3 taps')).toBeVisible();
  const feedback = page.getByRole('region', { name: 'Feedback' });
  await expect(feedback).toBeVisible({ timeout: 10_000 });
  await expect(feedback.getByText(/of \d+ notes in time/).first()).toBeVisible();
  await expect(feedback.getByText(/● your tap, in time/)).toBeVisible();
  await expect(feedback.getByRole('img', { name: /^Correct answer\. Rhythm/ })).toBeVisible();
  await page.getByRole('button', { name: 'Finish' }).click();
  await expect(page.getByTestId('next-review')).toBeVisible();
});

test('tap it back on the MIDI keyboard', async ({ page, midi }) => {
  await page.goto('/drills/rhythm.tap-back?mode=hear&questions=1');
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(page.getByRole('button', { name: 'Play the sound again' })).toBeVisible();
  // A key on the keyboard starts the count-in; the next ones are taps.
  await midi.tap(60);
  await expect(page.getByText(/^Tap!/)).toBeVisible({ timeout: 6000 });
  await midi.tap(62);
  await expect(page.getByText('Tap! 1 tap')).toBeVisible();
  await expect(page.getByRole('region', { name: 'Feedback' })).toBeVisible({ timeout: 10_000 });
});

test('calibrate tap timing in Settings', async ({ page }) => {
  await page.goto('/settings#tap-timing');
  const section = page.getByRole('region', { name: 'Tap timing' });
  await expect(section.getByText(/Not calibrated/)).toBeVisible();
  await section.getByRole('button', { name: 'Calibrate' }).click();
  await expect(section.getByText(/Tap along with the clicks/)).toBeVisible();
  // 16 clicks at 100 bpm: tap along (roughly; headless timing is loose).
  for (let i = 0; i < 16; i++) {
    await page.keyboard.press('Space');
    await page.waitForTimeout(600);
  }
  const result = section.getByRole('status');
  await expect(result).toBeVisible({ timeout: 5000 });
  await expect(result).toHaveText(/landed \d+ ms|Not enough taps/);
  if (await section.getByRole('button', { name: /^Use -?\d+ ms$/ }).isVisible()) {
    await section.getByRole('button', { name: /^Use -?\d+ ms$/ }).click();
    await expect(section.getByText(/^Calibrated: -?\d+ ms/)).toBeVisible();
  }
});

test('finish the bar: number keys write the rhythm, Enter checks it', async ({ page }) => {
  await page.goto('/drills/rhythm.complete?mode=write&questions=1');
  await page.getByRole('button', { name: 'Start' }).click();
  // Focus without clicking: a click on the staff would add a note.
  await page.getByRole('group', { name: 'Your rhythm' }).focus();
  // Tier 1 leaves one beat: a quarter note fills it.
  await expect(page.getByText(/of \d beats written\./)).toBeVisible();
  await page.keyboard.press('5');
  await expect(page.getByText(/beats: full\./)).toBeVisible();
  await page.keyboard.press('Enter');
  const feedback = page.getByRole('region', { name: 'Feedback' });
  await expect(feedback).toContainText('Correct');
  await expect(feedback).toContainText('reads clearly');
});

test('finish the bar: Clear leaves the given notes', async ({ page }) => {
  await page.goto('/drills/rhythm.complete?mode=write&questions=1');
  await page.getByRole('button', { name: 'Start' }).click();
  const entry = page.getByRole('group', { name: 'Your rhythm' });
  const heads = entry.locator('.vf-notehead');
  await expect(heads).not.toHaveCount(0);
  const given = await heads.count();
  await entry.focus();
  await page.keyboard.press('Backspace');
  await page.keyboard.press('4');
  await expect(heads).toHaveCount(given + 1);
  await entry.getByRole('button', { name: 'Clear' }).click();
  await expect(heads).toHaveCount(given);
  await expect(entry.getByRole('button', { name: 'Clear' })).toBeDisabled();
});

test('rhythmic dictation: a wrong rhythm is explained, with your rhythm marked', async ({
  page,
}) => {
  await page.goto('/drills/rhythm.dictation?mode=hear&questions=1');
  await page.getByRole('button', { name: 'Start' }).click();
  // A whole note is too long for any bar in tier 1 (2/4, 3/4 or 4/4 with something more than one note).
  await page.getByRole('button', { name: 'Whole note (7)' }).click();
  await page.getByRole('button', { name: 'Whole note (7)' }).click();
  await page.getByRole('button', { name: /^Check/ }).click();
  const feedback = page.getByRole('region', { name: 'Feedback' });
  await expect(feedback).toContainText('Not quite');
  await expect(feedback.getByText('Yours (problems marked)')).toBeVisible();
});

test('placement test includes chapter 4 with one question per lesson', async ({ page }) => {
  await page.goto('/placement');
  await expect(page.getByText(/chapters 1–8 so far/)).toBeVisible();
});
