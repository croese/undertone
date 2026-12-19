/**
 * M9a acceptance: jazz chords, symbols and voicings (book ch. 31.1–31.7): the lessons, the symbol reader, the
 * guide-tone voicer, the two drills in each mode, and the Live Namer's "Jazz chords" switch.
 */
import { expect, test } from './fixtures';

const HIDE_DOCK = '[data-keyboard-dock]{display:none !important}';
const LESSONS = [
  'jazz-chord-basics',
  'chord-symbol-specifics',
  'altered-dominants',
  'jazz-chord-labels',
  'writing-jazz-chords',
  'analyzing-jazz-chords',
  'jazz-voicings',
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
    // The lesson's own content: the app's navigation bar is wider than a phone on every page (roadmap: mobile).
    await expect
      .poll(() => page.locator('main').evaluate((m) => m.scrollWidth - m.clientWidth))
      .toBeLessThanOrEqual(0);
    // Other systems' fonts are wider (Linux CI overflowed where macOS didn't): still fits with wider text.
    const wide = await page.addStyleTag({ content: '*{letter-spacing:.06em !important}' });
    await expect
      .poll(() => page.locator('main').evaluate((m) => m.scrollWidth - m.clientWidth))
      .toBeLessThanOrEqual(0);
    await wide.evaluate((e) => {
      (e as Element).remove();
    });
    await page.setViewportSize({ width: 1100, height: 900 });
    await page.evaluate(() => document.fonts.ready);
    await page.locator('main').screenshot({ path: test.info().outputPath(`${id}.png`) });
    expect(errors).toEqual([]);
  });

test('symbol reader: type a symbol and see its notes', async ({ page }) => {
  await page.goto('/course/altered-dominants');
  const widget = page.getByRole('region', { name: 'Jazz chord symbols' });
  await widget.getByRole('textbox', { name: 'Symbol' }).fill('Ab7(#9,#5)');
  await expect(widget.getByRole('status')).toContainText('Read as A♭7(♯9,♯5).');
  await expect(widget.getByRole('row', { name: /♯9 sharp 9th B$/ })).toBeVisible();
  await widget.getByRole('textbox', { name: 'Symbol' }).fill('A7alt');
  await expect(widget.getByRole('status')).toContainText('which 5th and 9th');
});

test('drill: jazz chord symbols, read and heard', async ({ page }) => {
  await page.goto('/drills/jazz.chords?mode=read&tier=2&questions=1');
  await page.addStyleTag({ content: HIDE_DOCK });
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(page.getByRole('heading', { name: /Which chord symbol fits/ })).toBeVisible();
  await expect(page.locator('.vf-stave').first()).toBeVisible();
  await page.keyboard.press('1');
  await expect(page.getByRole('region', { name: 'Feedback' })).toContainText(/ is .*\(1\)/);
  await page.evaluate(() => document.fonts.ready);
  await page.locator('main').screenshot({ path: test.info().outputPath('read.png') });
  await page.goto('/drills/jazz.chords?mode=hear&tier=0&questions=1');
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(page.getByRole('heading', { name: /What type of chord/ })).toBeVisible();
  await expect(page.getByRole('button', { name: 'm9', exact: true })).toBeVisible();
});

test('drill: play a jazz chord on a MIDI keyboard', async ({ page, midi }) => {
  await page.goto('/drills/jazz.chords?mode=play&tier=0&questions=1');
  await page.getByRole('button', { name: 'Start' }).click();
  const heading = page.getByRole('heading', { name: /^Play / });
  await expect(heading).toBeVisible();
  const symbol = /^Play (\S+):/.exec((await heading.textContent()) ?? '')?.[1] ?? '';
  const root =
    new Map(Object.entries({ C: 48, D: 50, E: 52, F: 53, G: 55, A: 57, B: 59 })).get(
      symbol.charAt(0),
    ) ?? 0;
  const type = symbol.slice(1);
  const offsets = {
    '9': [0, 4, 7, 10, 14],
    Δ9: [0, 4, 7, 11, 14],
    m9: [0, 3, 7, 10, 14],
    'm9(♭5)': [0, 3, 6, 10, 14],
    mΔ9: [0, 3, 7, 11, 14],
  }[type];
  expect(offsets, symbol).toBeDefined();
  await midi.chord((offsets ?? []).map((o) => root + o));
  await expect(page.getByRole('region', { name: 'Feedback' })).toContainText('Yes.');
});

test('drill: write guide tones through ii–V–I', async ({ page }) => {
  await page.goto('/drills/jazz.voicings?mode=write&tier=0&questions=1');
  await page.addStyleTag({ content: HIDE_DOCK });
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(page.getByRole('heading', { name: /Add the 3rd and 7th/ })).toBeVisible();
  await expect(page.locator('.vf-stave').first()).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await page.locator('main').screenshot({ path: test.info().outputPath('write.png') });
  await page.getByRole('button', { name: /^Check/ }).click();
  const feedback = page.getByRole('region', { name: 'Feedback' });
  await expect(feedback).toContainText(/missing the (major|minor) 3rd/);
  await expect(feedback).toContainText('The guide tones are');
  await page.evaluate(() => document.fonts.ready);
  await page.locator('main').screenshot({ path: test.info().outputPath('write-feedback.png') });
});

test('Live Namer: jazz chords only with the switch on, and it is remembered', async ({
  page,
  midi,
}) => {
  await page.goto('/sandbox');
  const namer = page.getByTestId('namer');
  const hold = async () => {
    for (const n of [48, 52, 58, 62, 69]) await midi.send([0x90, n, 100]);
  };
  await hold();
  await expect(namer).toContainText('not a triad or seventh chord');
  const toggle = page.getByRole('checkbox', { name: /Jazz chords/ });
  await toggle.check();
  await expect(namer.getByTestId('chord-symbol')).toHaveText('C9(13)');
  await expect(namer).toContainText('often just written C13');
  await page.evaluate(() => document.fonts.ready);
  await page.locator('main').screenshot({ path: test.info().outputPath('namer.png') });
  await page.reload();
  await expect(toggle).toBeChecked();
});
