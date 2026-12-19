/**
 * M9b acceptance: jazz progressions and chord-scales (book ch. 31.8–31.11) and impressionism (ch. 32): the lessons,
 * the chord-scale explorer, the stack and polychord builders, and the three drills.
 */
import { expect, test } from './fixtures';

const HIDE_DOCK = '[data-keyboard-dock]{display:none !important}';
const LESSONS = [
  'jazz-progressions',
  'jazz-scales',
  'chord-scale-relationships',
  'harmonizing-bebop-scale',
  'impressionism',
  'pandiatonicism',
  'quartal-harmony',
  'polychords',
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

test('chord-scale explorer: from a chord to its scales', async ({ page }) => {
  await page.goto('/course/chord-scale-relationships');
  const widget = page.getByRole('region', { name: 'Chords and their scales' });
  await expect(widget).toContainText('D to F♯: E');
  await widget.getByRole('textbox', { name: 'Chord' }).fill('Fm7');
  const scales = widget.getByRole('group', { name: 'Scales that fit' });
  await expect(scales.getByRole('button')).toHaveText(['F Dorian', 'F natural minor']);
  await scales.getByRole('button', { name: 'F natural minor' }).click();
  await expect(widget).toContainText('Labels: 1, (2), ♭3, (4), 5, (♭6), ♭7, 1');
  await widget.getByRole('textbox', { name: 'Chord' }).fill('Cm13(#11)');
  await expect(widget).toContainText('No scale passes');
});

test('voicing player: a jazz blues on three lines', async ({ page }) => {
  await page.goto('/course/jazz-progressions');
  const widget = page.getByRole('region', { name: 'Guide tones and voicings' }).last();
  await expect(widget.locator('svg')).toHaveCount(3);
  await expect(widget).toContainText('D♭9(13)');
});

test('builders: stacks and polychords are named', async ({ page }) => {
  await page.goto('/course/quartal-harmony');
  const stack = page.getByRole('region', { name: 'Stacked chords' });
  await stack.getByRole('button', { name: '5ths' }).click();
  await expect(stack.getByRole('status')).toContainText('Quintal: D A E B');
  await page.goto('/course/polychords');
  const poly = page.getByRole('region', { name: 'Polychords' });
  await poly.getByRole('combobox', { name: 'Upper chord', exact: true }).selectOption('F♯');
  await expect(poly.getByRole('status')).toHaveText('F♯ over C: F♯ A♯ C♯ above C E G.');
});

const DRILLS = [
  ['jazz.progressions', 'read', 0, /Which progression is this/],
  ['jazz.progressions', 'hear', 2, /Which progression do you hear/],
  ['jazz.scales', 'read', 1, /Which scale is this/],
  ['jazz.scales', 'hear', 3, /Which scale\?/],
  ['impressionism.sonorities', 'read', 0, /How do these chords move/],
  ['impressionism.sonorities', 'read', 2, /Which polychord|built from/],
  ['impressionism.sonorities', 'hear', 2, /What kind of chord/],
] as const;
for (const [id, mode, tier, heading] of DRILLS)
  test(`drill: ${id}, ${mode}, level ${String(tier + 1)}`, async ({ page }) => {
    await page.goto(`/drills/${id}?mode=${mode}&tier=${String(tier)}&questions=1`);
    await page.addStyleTag({ content: HIDE_DOCK });
    await page.getByRole('button', { name: 'Start' }).click();
    await expect(page.getByRole('heading', { name: heading })).toBeVisible();
    await page.keyboard.press('1');
    await expect(page.getByRole('region', { name: 'Feedback' })).toContainText(/Yes|It's/);
    await page.evaluate(() => document.fonts.ready);
    await page.locator('main').screenshot({ path: test.info().outputPath('drill.png') });
  });

test('drill: write a scale that fits a chord', async ({ page }) => {
  await page.goto('/drills/jazz.scales?mode=write&tier=3&questions=1');
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(page.getByRole('heading', { name: /Write a scale that fits/ })).toBeVisible();
  await page.getByRole('button', { name: /^Check/ }).click();
  await expect(page.getByRole('region', { name: 'Feedback' })).toContainText('you gave 1');
});

test('drill: play a mode on a MIDI keyboard', async ({ page, midi }) => {
  await page.goto('/drills/jazz.scales?mode=play&tier=0&questions=1');
  await page.getByRole('button', { name: 'Start' }).click();
  const heading = page.getByRole('heading', { name: /^Play the / });
  await expect(heading).toBeVisible();
  const m = /^Play the (\S+) (\S+) .* from [A-G](\d)/.exec((await heading.textContent()) ?? '');
  const steps: Record<string, number[]> = {
    Ionian: [0, 2, 4, 5, 7, 9, 11, 12],
    Dorian: [0, 2, 3, 5, 7, 9, 10, 12],
    Phrygian: [0, 1, 3, 5, 7, 8, 10, 12],
    Lydian: [0, 2, 4, 6, 7, 9, 11, 12],
    Mixolydian: [0, 2, 4, 5, 7, 9, 10, 12],
    Aeolian: [0, 2, 3, 5, 7, 8, 10, 12],
    Locrian: [0, 1, 3, 5, 6, 8, 10, 12],
  };
  const root = 'C D EF G A B'.indexOf(m?.[1] ?? '') + 12 * (Number(m?.[3]) + 1);
  for (const s of steps[m?.[2] ?? ''] ?? []) {
    await midi.send([0x90, root + s, 90]);
    await midi.send([0x80, root + s, 0]);
  }
  await expect(page.getByRole('region', { name: 'Feedback' })).toContainText('Yes.');
});

test('drill: play a scale that fits a chord, of any length, ending on the top root', async ({
  page,
  midi,
}) => {
  await page.goto('/drills/jazz.scales?mode=play&tier=3&questions=1');
  await page.getByRole('button', { name: 'Start' }).click();
  const heading = page.getByRole('heading', { name: /^Play a scale that fits / });
  await expect(heading).toBeVisible();
  const m = /fits [A-G][♯♭]?(\S+), going up from ([A-G])([♯♭]?)(\d)/.exec(
    (await heading.textContent()) ?? '',
  );
  const [, suffix = '', letter = '', sign = '', octave = ''] = m ?? [];
  // Where the book's usual scale isn't the only one, one of the others.
  const scales: Record<string, number[]> = {
    Δ7: [0, 2, 4, 6, 7, 9, 11],
    'Δ7(♯11)': [0, 2, 4, 6, 7, 9, 11],
    'Δ7(♯5)': [0, 2, 4, 6, 8, 9, 11],
    m7: [0, 1, 3, 5, 7, 8, 10],
    'm7(♭5)': [0, 2, 3, 5, 6, 8, 10],
    'm9(♭5)': [0, 2, 3, 5, 6, 8, 10],
    '°7': [0, 2, 3, 5, 6, 8, 9, 11],
    mΔ7: [0, 2, 3, 5, 7, 9, 11],
    'm6/9': [0, 2, 3, 5, 7, 9, 11],
    '7': [0, 1, 3, 4, 6, 7, 9, 10],
    '9(♯11)': [0, 2, 4, 6, 7, 9, 10],
    '7(♯5)': [0, 1, 3, 4, 6, 8, 10],
    '7(♭5)': [0, 1, 3, 4, 6, 7, 9, 10],
    '7(♭9)': [0, 1, 3, 4, 6, 7, 9, 10],
    '7(♯9)': [0, 1, 3, 4, 6, 7, 9, 10],
    '7(♯11,♯9)': [0, 1, 3, 4, 6, 7, 9, 10],
    '7(♯9,♯5)': [0, 1, 3, 4, 6, 8, 10],
  };
  expect(scales[suffix], suffix).toBeDefined();
  const root =
    'C D EF G A B'.indexOf(letter) +
    (sign === '♯' ? 1 : sign === '♭' ? -1 : 0) +
    12 * (Number(octave) + 1);
  for (const s of [...(scales[suffix] ?? []), 12]) {
    await midi.send([0x90, root + s, 90]);
    await midi.send([0x80, root + s, 0]);
  }
  await expect(page.getByRole('region', { name: 'Feedback' })).toContainText('Yes.');
});
