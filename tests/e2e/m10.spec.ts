/**
 * M10 acceptance: harmonic dictation: the lesson, then the drill answered with the keyboard, with MIDI and on a phone with
 * the piano dock on show.
 */
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { notesOutsideStaves } from './staves';

const HIDE_DOCK = '[data-keyboard-dock]{display:none !important}';
const overflow = (page: Page) =>
  page.locator('main').evaluate((m) => m.scrollWidth - m.clientWidth);

async function start(page: Page, tier: number) {
  await page.goto(`/drills/harmony.dictation?mode=hear&tier=${String(tier)}&questions=1`);
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(page.getByRole('heading', { name: /^After the cadence, write/ })).toBeVisible();
  const entry = page.getByRole('group', { name: 'Your bass line', exact: true });
  await expect(entry.locator('.vf-notehead')).toHaveCount(1);
  await page.evaluate(() => document.fonts.ready);
  return entry;
}

test('the lesson loads, fits a phone, and tries the drill', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/course');
  await page.getByRole('link', { name: 'Extra: Harmonic dictation' }).click();
  await page.addStyleTag({ content: HIDE_DOCK });
  await expect(page.getByRole('heading', { name: 'Try it', exact: true })).toBeVisible();
  await expect(page.locator('.vf-stave').first()).toBeVisible();
  await expect.poll(() => overflow(page)).toBeLessThanOrEqual(0);
  await page.locator('main').screenshot({ path: test.info().outputPath('lesson-phone.png') });
  await page.setViewportSize({ width: 1100, height: 900 });
  await page.evaluate(() => document.fonts.ready);
  await page.locator('main').screenshot({ path: test.info().outputPath('lesson.png') });
  expect(await notesOutsideStaves(page)).toEqual([]);
  const tryIt = page.getByRole('region', { name: 'Try it', exact: true });
  await tryIt.getByRole('button', { name: 'Start' }).click();
  await expect(tryIt.getByRole('group', { name: 'Your bass line', exact: true })).toBeVisible();
});

for (const [tier, options] of [3, 5, 10, 9].entries())
  test(`level ${String(tier + 1)}: notes and numerals from the keyboard, then marked`, async ({
    page,
  }) => {
    const entry = await start(page, tier);
    await page.addStyleTag({ content: HIDE_DOCK });
    await expect(
      page.getByRole('group', { name: 'Numeral for chord 2' }).getByRole('button'),
    ).toHaveCount(options);
    await entry.focus();
    // A bass that no progression has: 2 7 2 (and one more) in letters; the numerals all the second button.
    for (const k of ['d', '2', 'b', '2', 'd', '2']) await page.keyboard.press(k);
    await expect(entry.locator('.vf-notehead')).toHaveCount(4);
    await page.locator('main').screenshot({ path: test.info().outputPath('question.png') });
    await page.keyboard.press('Enter');
    const feedback = page.getByRole('region', { name: 'Feedback' });
    await expect(feedback).toContainText('Not quite');
    await expect(feedback).toContainText(/Chord \d: /);
    await expect(feedback).toContainText(/The progression: I – .* in the bass, ending with an? /i);
    await expect(feedback.getByRole('img', { name: /^Correct answer/ })).toBeVisible();
    await expect(feedback.getByRole('img', { name: /^Your answer/ })).toBeVisible();
    await expect(feedback.locator('.vf-stave').first()).toBeVisible();
    await expect(feedback.getByText('✗', { exact: false }).nth(1)).toBeVisible();
    expect(await notesOutsideStaves(page)).toEqual([]);
    await page.locator('main').screenshot({ path: test.info().outputPath('feedback.png') });
  });

test('the bass line played on a MIDI keyboard, with numerals by mouse', async ({ page, midi }) => {
  const entry = await start(page, 0);
  await entry.focus();
  const numerals = page.getByRole('group', { name: /^Numeral for chord/ });
  for (const note of [41, 43, 48]) {
    await midi.tap(note);
    await numerals.getByRole('button').nth(1).click();
  }
  await expect(entry.locator('.vf-notehead')).toHaveCount(4);
  await page.getByRole('button', { name: /^Check/ }).click();
  await expect(page.getByRole('region', { name: 'Feedback' })).toBeVisible();
});

for (const [width, tier] of [
  [390, 0],
  [390, 2],
  [600, 2],
] as const)
  test(`with the piano on show, ${String(width)} px wide, level ${String(tier + 1)}: fits, and one press on Check is enough`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 844 });
    const entry = await start(page, tier);
    await expect(page.getByRole('region', { name: 'Piano', exact: true })).toBeInViewport();
    await entry.focus();
    await page.keyboard.press('d');
    await expect(entry.locator('.vf-notehead')).toHaveCount(2);
    const wide = await page.addStyleTag({ content: '*{letter-spacing:.06em !important}' });
    await expect.poll(() => overflow(page)).toBeLessThanOrEqual(0);
    await wide.evaluate((e) => {
      (e as Element).remove();
    });
    await expect.poll(() => overflow(page)).toBeLessThanOrEqual(0);
    await page.screenshot({ path: test.info().outputPath('question.png') });
    const toEnd = () =>
      page.evaluate(() => {
        const s = document.scrollingElement ?? document.body;
        s.scrollTop = s.scrollHeight;
        return s.scrollHeight - s.clientHeight - s.scrollTop;
      });
    await expect.poll(toEnd).toBeLessThanOrEqual(1);
    const check = page.getByRole('button', { name: /^Check/ });
    const before = await check.boundingBox();
    if (!before) throw new Error('no Check button');
    await page.mouse.move(before.x + before.width / 2, before.y + before.height / 2);
    await page.mouse.down();
    await expect(entry).not.toHaveAttribute('data-focused');
    expect(await check.boundingBox()).toEqual(before);
    await page.mouse.up();
    await expect(page.getByRole('region', { name: 'Feedback' })).toBeVisible();
    await expect.poll(() => overflow(page)).toBeLessThanOrEqual(0);
    await page.addStyleTag({ content: HIDE_DOCK });
    await page.locator('main').screenshot({ path: test.info().outputPath('feedback.png') });
  });

test('Clear leaves the given note, and the line goes on from it', async ({ page }) => {
  const entry = await start(page, 1);
  await entry.focus();
  for (const k of ['f', 'g']) await page.keyboard.press(k);
  await expect(entry.locator('.vf-notehead')).toHaveCount(3);
  await entry.getByRole('button', { name: 'Clear' }).click();
  await expect(entry.locator('.vf-notehead')).toHaveCount(1);
  await expect(entry.getByRole('button', { name: 'Clear' })).toBeDisabled();
  // A click on the given note doesn't select it. The staff may be drawn again just then, which replaces the note: try again.
  await expect(async () => {
    await entry.locator('.vf-notehead').click({ force: true, timeout: 1000 });
  }).toPass({ timeout: 10_000 });
  await expect(entry).toContainText('Click the staff, type A–G');
  await entry.focus();
  await page.keyboard.press('g');
  await expect(entry.locator('.vf-notehead')).toHaveCount(2);
});

for (const [name, tier, label] of [
  ['notes only', 0, 'Your answer'],
  ['with rhythm', 2, 'Your melody'],
] as const)
  test(`melodic dictation, ${name}: Clear leaves the given note`, async ({ page }) => {
    await page.goto(`/drills/melody.dictation?mode=hear&tier=${String(tier)}&questions=1`);
    await page.getByRole('button', { name: 'Start' }).click();
    const entry = page.getByRole('group', { name: label, exact: true });
    const heads = entry.locator('.vf-notehead');
    await expect(heads).toHaveCount(1);
    await entry.focus();
    for (const k of ['f', 'g']) await page.keyboard.press(k);
    await expect(heads).toHaveCount(3);
    await entry.getByRole('button', { name: 'Clear' }).click();
    await expect(heads).toHaveCount(1);
    await expect(entry.getByRole('button', { name: 'Clear' })).toBeDisabled();
  });
