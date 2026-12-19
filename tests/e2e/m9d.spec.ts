/**
 * M9d acceptance: serialism and minimalism (book ch. 34–35): the lessons, the tone-row tool with a row played on a MIDI
 * keyboard, the process and phase players following their sound, and the three drills.
 */
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { notesOutsideStaves } from './staves';

const HIDE_DOCK = '[data-keyboard-dock]{display:none !important}';
const LESSONS = [
  'twelve-tone-technique',
  'determining-row-forms',
  'writing-row-forms',
  'twelve-tone-matrix',
  'rows-in-music',
  'serialism-beyond-twelve-tones',
  'additive-process',
  'phase-shifting',
];

for (const id of LESSONS)
  test(`lesson: ${id} loads, fits a phone, and has a try-it`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`/course/${id}`);
    await page.addStyleTag({ content: HIDE_DOCK });
    await expect(page.getByRole('heading', { name: 'Try it', exact: true })).toBeVisible();
    if (id !== 'phase-shifting') await expect(page.locator('.vf-stave').first()).toBeVisible();
    const overflow = () => page.locator('main').evaluate((m) => m.scrollWidth - m.clientWidth);
    await expect.poll(overflow).toBeLessThanOrEqual(0);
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

test('Sandbox: a row played on a MIDI keyboard, and a form from its matrix', async ({
  page,
  midi,
}) => {
  await page.goto('/sandbox');
  await page.getByRole('tab', { name: 'Tone rows' }).click();
  const tool = page.getByRole('region', { name: 'Tone rows' });
  await expect(tool.getByTestId('row-form')).toContainText('P₄ (prime)');
  await tool.getByRole('button', { name: 'Play one in' }).click();
  for (const pc of [0, 3, 1, 8, 7, 10, 2, 11, 9, 4, 6, 5]) {
    await midi.send([0x90, 60 + pc, 90]);
    await midi.send([0x80, 60 + pc, 0]);
  }
  await expect(tool.getByTestId('row-form')).toContainText('P₀ (prime): 0, 3, 1, 8');
  await tool.getByRole('button', { name: 'RI₅', exact: true }).click();
  await expect(tool.getByTestId('row-form')).toContainText('0, 11, 1, 8, 6, 3, 7, 10, 9, 4, 2, 5');
  const download = page.waitForEvent('download');
  await tool.getByRole('button', { name: /Save as MIDI/ }).click();
  expect((await download).suggestedFilename()).toMatch(/RI5.*\.mid$/i);
  await page.addStyleTag({ content: HIDE_DOCK });
  await page.locator('main').screenshot({ path: test.info().outputPath('sandbox.png') });
});

test('Sandbox tab on a phone: rows', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/sandbox?tab=rows');
  await page.addStyleTag({ content: HIDE_DOCK });
  await expect(page.getByTestId('row-form')).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  const overflow = () => page.locator('main').evaluate((m) => m.scrollWidth - m.clientWidth);
  await expect.poll(overflow).toBeLessThanOrEqual(0);
  await page.locator('main').screenshot({ path: test.info().outputPath('tab-rows.png') });
  await page.addStyleTag({ content: '*{letter-spacing:.06em !important}' });
  await expect.poll(overflow).toBeLessThanOrEqual(0);
});

test('the process player follows its sound, version by version', async ({ page }) => {
  await page.goto('/course/additive-process');
  const player = page.getByRole('region', { name: 'Process player' }).first();
  await player.getByRole('combobox').selectOption('1');
  await player.getByRole('button', { name: '▶ Play' }).click();
  const now = player.locator('li[aria-current="true"]');
  await expect(now).toContainText('EG');
  await expect(now).toContainText('EGAD');
  await player.getByRole('button', { name: '■ Stop' }).click();
  await expect(now).toHaveCount(0);
});

test('the phase player slides one step ahead', async ({ page }) => {
  await page.goto('/course/phase-shifting');
  const player = page.getByRole('region', { name: 'Phase player' }).first();
  await player.getByRole('slider').fill('220');
  await player.getByRole('button', { name: /whole cycle/ }).click();
  const status = player.locator('p[role="status"]');
  await expect(status).toContainText('speeding up', { timeout: 10_000 });
  await page.addStyleTag({ content: HIDE_DOCK });
  await player.screenshot({ path: test.info().outputPath('sliding.png') });
  await expect(status).toContainText('is 1 step ahead', { timeout: 10_000 });
  await expect(player.getByRole('row', { name: /^2nd/ }).getByRole('cell').first()).toHaveText('D');
  await player.getByRole('button', { name: '■ Stop' }).click();
});

const CHOICES = [
  ['rows.forms', 'read', 0, /Which kind of form/],
  ['rows.forms', 'read', 1, /Which kind of form/],
  ['rows.forms', 'read', 2, /Which form is under it/],
  ['rows.forms', 'hear', 0, /series of 5 notes/],
  ['minimalism.processes', 'read', 0, /Three versions/],
  ['minimalism.processes', 'hear', 0, /each played twice/],
  ['minimalism.processes', 'read', 1, /How many notes ahead/],
  ['minimalism.processes', 'read', 2, /How many notes ahead/],
] as const;
for (const [id, mode, tier, heading] of CHOICES)
  test(`drill: ${id}, ${mode}, level ${String(tier + 1)}`, async ({ page }) => {
    await page.goto(`/drills/${id}?mode=${mode}&tier=${String(tier)}&questions=1`);
    await page.addStyleTag({ content: HIDE_DOCK });
    await page.getByRole('button', { name: 'Start' }).click();
    await expect(page.getByRole('heading', { name: heading })).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    await page.locator('main').screenshot({ path: test.info().outputPath('question.png') });
    await page.keyboard.press('1');
    await expect(page.getByRole('region', { name: 'Feedback' })).toContainText(/Yes|It’s/);
    expect(await notesOutsideStaves(page)).toEqual([]);
    await page.locator('main').screenshot({ path: test.info().outputPath('feedback.png') });
  });

const ROW = /^P[₀-₉]+ is ([\d, ]+)\. \S+(?: is)? (RI|[PIR])([₀-₉]+), in order/;
/** Starts an inversion question, and works out its answer. */
async function rowQuestion(page: Page, mode: string): Promise<number[]> {
  await page.goto(`/drills/rows.write?mode=${mode}&tier=1&questions=1`);
  await page.addStyleTag({ content: HIDE_DOCK });
  await page.getByRole('button', { name: 'Start' }).click();
  const heading = page.getByRole('heading', { name: ROW });
  await expect(heading).toBeVisible();
  const [, numbers = '', , sub = ''] = ROW.exec((await heading.textContent()) ?? '') ?? [];
  const row = numbers.split(', ').map(Number);
  const n = Number(sub.replace(/./g, (d) => String('₀₁₂₃₄₅₆₇₈₉'.indexOf(d))));
  return row.map((p) => ((row[0] ?? 0) + n - p + 24) % 12);
}

for (const [width, where] of [
  [1280, ''],
  [390, ' on a phone'],
] as const)
  for (const mode of ['read', 'write', 'play'] as const)
    test(`drill: rows.write, ${mode}, works out a form${where}`, async ({ page, midi }) => {
      // Tall enough not to scroll: at the end of a page, what's above can shrink without moving a button.
      await page.setViewportSize({ width, height: 1400 });
      const answer = await rowQuestion(page, mode);
      const main = page.locator('main');
      const fits = () =>
        expect
          .poll(() => main.evaluate((m) => m.scrollWidth - m.clientWidth))
          .toBeLessThanOrEqual(0);
      await page.evaluate(() => document.fonts.ready);
      await fits();
      if (mode === 'read') {
        await page.keyboard.type(answer.map((p) => (p === 10 ? 't' : p === 11 ? 'e' : p)).join(''));
        await main.screenshot({ path: test.info().outputPath('question.png') });
        await page.keyboard.press('Enter');
      } else {
        const entry = page.getByRole('group', { name: 'Your answer' }).first();
        if (mode === 'write') await entry.focus();
        for (const [i, p] of answer.entries()) {
          await midi.send([0x90, 60 + p, 90]);
          await midi.send([0x80, 60 + p, 0]);
          if (mode !== 'write') continue;
          // The note just written stays in view, all of it, on a staff that scrolls.
          const heads = entry.locator('.vf-notehead');
          await expect(heads).toHaveCount(i + 1);
          await expect
            .poll(() =>
              heads.last().evaluate((h) => {
                const box = h.closest('figure')?.firstElementChild?.getBoundingClientRect();
                const note = h.getBoundingClientRect();
                return !!box && note.left >= box.left && note.right <= box.right;
              }),
            )
            .toBe(true);
        }
        if (mode === 'write') {
          await fits();
          await main.screenshot({ path: test.info().outputPath('question.png') });
          // One press, as a hand does it: the staff loses the focus on the way down, and the button must still be
          // there on the way up.
          const check = page.getByRole('button', { name: /^Check/ });
          const before = await check.boundingBox();
          if (!before) throw new Error('no Check button');
          await page.mouse.move(before.x + before.width / 2, before.y + before.height / 2);
          await page.mouse.down();
          await expect(entry).not.toHaveAttribute('data-focused');
          expect(await check.boundingBox()).toEqual(before);
          await page.mouse.up();
        }
      }
      await expect(page.getByRole('region', { name: 'Feedback' })).toContainText('Yes: I');
      await fits();
      expect(await notesOutsideStaves(page)).toEqual([]);
      await main.screenshot({ path: test.info().outputPath('feedback.png') });
    });

// With the piano dock on show and the page at its end, whatever gets shorter when the staff loses the focus moves the
// button under the pointer (PR 28 review).
for (const width of [390, 600])
  for (const [drill, label] of [
    ['notes.treble', 'Your answer'],
    ['voice-leading.realize', 'Your four parts'],
    ['counterpoint.first', 'Your counterpoint'],
  ] as const)
    test(`one press on Check is enough: ${drill}, ${String(width)} px wide`, async ({ page }) => {
      await page.setViewportSize({ width, height: 844 });
      await page.goto(`/drills/${drill}?mode=write&tier=0&questions=1`);
      await page.getByRole('button', { name: 'Start' }).click();
      const entry = page.getByRole('group', { name: label, exact: true });
      await entry.focus();
      await page.keyboard.press('d');
      await expect(entry.locator('.vf-stave').first()).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      const dock = page.getByRole('region', { name: 'Piano', exact: true });
      await expect(dock).toBeInViewport();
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
    });
