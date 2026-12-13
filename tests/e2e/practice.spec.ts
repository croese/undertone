/**
 * M3b acceptance: mistakes become weak spots with a narrowed, practice-only drill; MIDI export downloads
 * real .mid files (widgets and the Sandbox recorder); app playback goes to a MIDI output.
 */
import { readFile } from 'node:fs/promises';
import type { Download, Page } from '@playwright/test';
import { expect, test } from './fixtures';

async function midiBytes(download: Download): Promise<Buffer> {
  const path = await download.path();
  return readFile(path);
}

async function save(page: Page, name: string | RegExp): Promise<Download> {
  const downloading = page.waitForEvent('download');
  await page.getByRole('button', { name }).click();
  return downloading;
}

test('weak spots: a mistake becomes a weak spot with a targeted drill', async ({ page }) => {
  // Always pick the first answer (m2): most of these questions are something else.
  await page.goto('/drills/intervals.seconds-thirds?mode=read&questions=10');
  await page.getByRole('button', { name: 'Start' }).click();
  for (let i = 0; i < 10; i++) {
    await page.getByRole('group', { name: 'Answers' }).getByRole('button').first().click();
    await page.getByRole('button', { name: i === 9 ? 'Finish' : 'Next' }).click();
  }
  await expect(page.getByText('Mistakes (expected → your answer)')).toBeVisible();

  await page.getByRole('link', { name: 'Weak spots' }).click();
  const practise = page.getByRole('link', { name: /^Practise / }).first();
  await expect(practise).toBeVisible();
  await expect(page.getByRole('img', { name: /^Mistakes per week/ }).first()).toBeVisible();
  await practise.click();

  await expect(page.getByTestId('targeted')).toContainText('Only these two come up');
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(page.getByRole('group', { name: 'Answers' }).getByRole('button')).toHaveCount(2);
});

test('MIDI export: the chord ladder and the Sandbox recorder save .mid files', async ({
  page,
  midi,
}) => {
  await page.goto('/sandbox?tab=ladder');
  const ladder = await save(page, 'Save as MIDI: Diatonic triads in C major');
  expect(ladder.suggestedFilename()).toBe('diatonic-triads-in-c-major.mid');
  expect((await midiBytes(ladder)).subarray(0, 4).toString('latin1')).toBe('MThd');

  await page.getByRole('tab', { name: 'Live Namer' }).click();
  await page.getByRole('button', { name: /Record/ }).click();
  await midi.tap(60);
  await midi.chord([64, 67]);
  await expect(page.getByText('Recording: 3 notes')).toBeVisible();
  await page.getByRole('button', { name: /Stop/ }).click();
  const take = await save(page, 'Save as MIDI: Sandbox take 1');
  expect(take.suggestedFilename()).toBe('sandbox-take-1.mid');
  const bytes = await midiBytes(take);
  // Three note-ons (0x90) for C4, E4 and G4.
  const ons = [...bytes].flatMap((b, i) => (b === 0x90 ? [bytes[i + 1]] : []));
  expect(ons).toEqual([60, 64, 67]);
});

test('MIDI output: drill sounds go to the chosen output', async ({ page, midi }) => {
  await page.goto('/settings');
  const out = page.getByRole('region', { name: 'MIDI output' });
  await out.getByLabel('Output device').selectOption('fake-synth');
  await out.getByLabel('MIDI output only').check();
  await out.getByRole('button', { name: /Send test note/ }).click();
  await expect.poll(async () => (await midi.sent()).length).toBeGreaterThanOrEqual(1);
  expect((await midi.sent())[0]).toEqual([0x90, 60, 90]);

  // Settings are saved; a hear question plays straight to MIDI (no click needed to start audio).
  await page.goto('/drills/intervals.seconds-thirds?mode=hear&questions=1');
  const before = (await midi.sent()).length;
  await page.getByRole('button', { name: 'Start' }).click();
  await expect
    .poll(async () => (await midi.sent()).slice(before).filter((m) => m[0] === 0x90).length)
    .toBeGreaterThanOrEqual(2);
});

test.describe('with a loopback port', () => {
  test.use({ loopbackPort: true });

  test("MIDI output to a loopback port: the app doesn't hear itself", async ({ page, midi }) => {
    await page.goto('/settings');
    const out = page.getByRole('region', { name: 'MIDI output' });
    await out.getByLabel('Output device').selectOption('iac-out');
    await out.getByLabel('MIDI output only').check();
    await expect(
      page.getByText(/except IAC Driver Bus 1, which is your MIDI output/),
    ).toBeVisible();
    const monitor = page.getByText('Play something: MIDI, the piano below, or your keyboard.');
    await expect(monitor).toBeVisible();

    await out.getByRole('button', { name: /Send test note/ }).click();
    await expect.poll(async () => (await midi.loopSent()).length).toBeGreaterThanOrEqual(2);
    await page.waitForTimeout(200); // the echo has come back by now
    await expect(monitor).toBeVisible(); // nothing heard

    // Chosen as the input on purpose: a warning, and exact echoes are still ignored.
    await page.getByLabel('Input device').selectOption('iac-in');
    await expect(page.getByRole('alert')).toContainText('also your MIDI output');
    const before = (await midi.loopSent()).length;
    await out.getByRole('button', { name: /Send test note/ }).click();
    await expect.poll(async () => (await midi.loopSent()).length).toBeGreaterThan(before + 1);
    await page.waitForTimeout(200);
    await expect(monitor).toBeVisible();

    // The monitor does show real playing.
    await page.getByLabel('Input device').selectOption('');
    await midi.tap(60);
    await expect(monitor).toBeHidden();
  });
});
