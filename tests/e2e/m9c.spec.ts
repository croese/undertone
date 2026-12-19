/**
 * M9c acceptance: set theory (book ch. 33): the lessons, the set calculator in a lesson and in the Sandbox with MIDI
 * notes, the table of set classes, and the three drills with their number-entry answer.
 */
import { expect, test } from './fixtures';
import { notesOutsideStaves } from './staves';

const HIDE_DOCK = '[data-keyboard-dock]{display:none !important}';
const LESSONS = [
  'set-theory-introduction',
  'normal-form',
  'prime-form',
  'interval-vector',
  'forte-numbers',
  'set-transposition',
  'set-inversion',
];

for (const id of LESSONS)
  test(`lesson: ${id} loads, fits a phone, and has a try-it`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`/course/${id}`);
    await page.addStyleTag({ content: HIDE_DOCK });
    await expect(page.getByRole('heading', { name: 'Try it', exact: true })).toBeVisible();
    await expect(page.locator('.vf-stave').first()).toBeVisible();
    const overflow = () => page.locator('main').evaluate((m) => m.scrollWidth - m.clientWidth);
    await expect.poll(overflow).toBeLessThanOrEqual(0);
    // Other systems' fonts are wider (Linux CI overflowed where macOS didn't): still fits with wider text.
    const wide = await page.addStyleTag({ content: '*{letter-spacing:.06em !important}' });
    await expect.poll(overflow).toBeLessThanOrEqual(0);
    await wide.evaluate((e) => {
      (e as Element).remove();
    });
    await page.locator('main').screenshot({ path: test.info().outputPath(`${id}-phone.png`) });
    await page.setViewportSize({ width: 1100, height: 900 });
    await page.evaluate(() => document.fonts.ready);
    await page.locator('main').screenshot({ path: test.info().outputPath(`${id}.png`) });
    expect(await notesOutsideStaves(page)).toEqual([]);
    expect(errors).toEqual([]);
  });

test('set calculator: change a set on the clock, and invert it', async ({ page }) => {
  await page.goto('/course/set-inversion');
  const widget = page.getByRole('region', { name: 'Pitch-class sets' });
  await expect(widget).toContainText('T₅I of [1, 3, 4] = [1, 2, 4]');
  await widget.getByRole('button', { name: /^3, / }).click();
  await widget.getByRole('button', { name: /^2, / }).click();
  await expect(widget).toContainText('T₅I of [1, 2, 4] = [1, 3, 4]');
});

test('Sandbox: notes held on a MIDI keyboard become a set', async ({ page, midi }) => {
  await page.goto('/sandbox');
  await page.getByRole('tab', { name: 'Pitch-class sets' }).click();
  const tool = page.getByRole('region', { name: 'Set calculator' });
  await expect(tool).toContainText('hold them on your keyboard');
  for (const n of [59, 62, 63, 67]) await midi.send([0x90, n, 90]);
  for (const n of [59, 62, 63, 67]) await midi.send([0x80, n, 0]);
  for (const text of ['[11, 2, 3, 7]', '(0148)', '101310', '4–19'])
    await expect(tool.getByTestId('set-facts')).toContainText(text);
  await page.addStyleTag({ content: HIDE_DOCK });
  await page.locator('main').screenshot({ path: test.info().outputPath('sandbox.png') });
});

test('set class table: six-note sets that are Z-related', async ({ page }) => {
  await page.goto('/course/forte-numbers');
  const widget = page.getByRole('region', { name: 'Set classes', exact: true });
  await widget.getByRole('button', { name: '6 notes' }).click();
  await widget.getByRole('checkbox', { name: 'Z-related only' }).check();
  await expect(widget.getByRole('row')).toHaveCount(31);
});

for (const tab of ['namer', 'circle', 'ladder', 'progression', 'voices', 'counterpoint', 'sets'])
  test(`Sandbox tab on a phone: ${tab}`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`/sandbox?tab=${tab}`);
    await page.addStyleTag({ content: HIDE_DOCK });
    await expect(page.getByRole('tabpanel')).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    const overflow = () => page.locator('main').evaluate((m) => m.scrollWidth - m.clientWidth);
    await expect.poll(overflow).toBeLessThanOrEqual(0);
    await page.locator('main').screenshot({ path: test.info().outputPath(`tab-${tab}.png`) });
    await page.addStyleTag({ content: '*{letter-spacing:.06em !important}' });
    await expect.poll(overflow).toBeLessThanOrEqual(0);
  });

const NUMBERS = [
  ['sets.forms', 0, /Write these notes as numbers/, '01234'],
  ['sets.forms', 2, /normal form of these notes/, '026'],
  ['sets.forms', 4, /prime form of these notes/, '01te'],
  ['sets.classes', 1, /interval vector of this set/, '123456'],
  ['sets.operations', 1, /^What is T.+I of/, '024'],
] as const;
for (const [id, tier, heading, keys] of NUMBERS)
  test(`drill: ${id}, level ${String(tier + 1)}, typed numbers`, async ({ page }) => {
    await page.goto(`/drills/${id}?mode=read&tier=${String(tier)}&questions=1`);
    await page.addStyleTag({ content: HIDE_DOCK });
    await page.getByRole('button', { name: 'Start' }).click();
    await expect(page.getByRole('heading', { name: heading })).toBeVisible();
    await page.keyboard.type(keys);
    await page.locator('main').screenshot({ path: test.info().outputPath('question.png') });
    await page.keyboard.press('Enter');
    await expect(page.getByRole('region', { name: 'Feedback' })).toContainText(/Yes|It's| is \[/);
    await page.evaluate(() => document.fonts.ready);
    expect(await notesOutsideStaves(page)).toEqual([]);
    await page.locator('main').screenshot({ path: test.info().outputPath('feedback.png') });
  });

for (const [id, tier, heading] of [
  ['sets.classes', 2, /Which set class is this/],
  ['sets.classes', 3, /same interval vector/],
] as const)
  test(`drill: ${id}, level ${String(tier + 1)}`, async ({ page }) => {
    await page.goto(`/drills/${id}?mode=read&tier=${String(tier)}&questions=1`);
    await page.addStyleTag({ content: HIDE_DOCK });
    await page.getByRole('button', { name: 'Start' }).click();
    await expect(page.getByRole('heading', { name: heading })).toBeVisible();
    await page.keyboard.press('1');
    await expect(page.getByRole('region', { name: 'Feedback' })).toContainText(/Yes|It's/);
    await page.evaluate(() => document.fonts.ready);
    expect(await notesOutsideStaves(page)).toEqual([]);
    await page.locator('main').screenshot({ path: test.info().outputPath('drill.png') });
  });

test('drill: play a transposition on a MIDI keyboard', async ({ page, midi }) => {
  await page.goto('/drills/sets.operations?mode=play&tier=0&questions=1');
  await page.getByRole('button', { name: 'Start' }).click();
  const heading = page.getByRole('heading', { name: /^Play T/ });
  await expect(heading).toBeVisible();
  const [, sub = '', set = ''] =
    /^Play T([₀-₉]+) of \[([\d, ]+)\]/.exec((await heading.textContent()) ?? '') ?? [];
  const n = Number(sub.replace(/./g, (d) => String('₀₁₂₃₄₅₆₇₈₉'.indexOf(d))));
  for (const p of set.split(', ').map(Number)) {
    const note = 48 + ((p + n) % 12);
    await midi.send([0x90, note, 90]);
    await midi.send([0x80, note, 0]);
  }
  await expect(page.getByRole('region', { name: 'Feedback' })).toContainText('Yes: T');
});
