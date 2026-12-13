import { expect, test } from './fixtures';

test('every page loads without errors, and the fake MIDI device is found', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Welcome to Undertone' })).toBeVisible();
  await expect(page.getByRole('link', { name: '● MIDI: 1 device' })).toBeVisible();
  for (const [link, heading] of [
    ['Practice', 'Practice today'],
    ['Drills', 'Drills'],
    ['Sandbox', 'Sandbox'],
    ['Settings', 'Settings'],
  ]) {
    await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: link }).click();
    await expect(
      page.getByRole('heading', { level: 1, name: heading, exact: false }),
    ).toBeVisible();
  }
  expect(errors).toEqual([]);
});

test('playing the fake MIDI keyboard names a chord in the Sandbox', async ({ page, midi }) => {
  await page.goto('/sandbox');
  await expect(page.getByRole('link', { name: '● MIDI: 1 device' })).toBeVisible();
  await midi.send([0x90, 60, 100]);
  await midi.send([0x90, 64, 100]);
  await midi.send([0x90, 67, 100]);
  await expect(page.getByTestId('chord-symbol')).toHaveText('C');
});
