/** Every page fits a narrow window: nothing makes the whole page scroll sideways (the header did, on phones). */
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';

const PAGES = [
  '/',
  '/practice',
  '/placement',
  '/drills',
  '/drills/notes.treble',
  '/sets',
  '/sets/new',
  '/weak-spots',
  '/course',
  '/course/pitch-and-the-staff',
  '/sandbox',
  '/settings',
  '/nowhere',
];
const LINKS = ['Home', 'Practice', 'Drills', 'Weak spots', 'Course', 'Sandbox', 'Settings'];

const overflow = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

for (const width of [360, 390, 600, 768, 1000])
  test(`every page fits ${String(width)} px, with every link in sight`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    for (const path of PAGES) {
      await page.goto(path);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      await expect.poll(() => overflow(page), { message: path }).toBeLessThanOrEqual(0);
      // Linux's fonts are wider than macOS's.
      await page.addStyleTag({ content: '*{letter-spacing:.06em !important}' });
      await expect.poll(() => overflow(page), { message: `${path}, wide` }).toBeLessThanOrEqual(0);
    }
    await page.goto('/');
    const nav = page.getByRole('navigation', { name: 'Main' });
    for (const name of LINKS)
      await expect(nav.getByRole('link', { name })).toBeInViewport({ ratio: 1 });
  });

test('the header scrolls away on a phone, and stays on a wide window', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/course');
  const nav = page.getByRole('navigation', { name: 'Main' });
  const toEnd = () =>
    page.evaluate(() => {
      window.scrollTo(0, document.documentElement.scrollHeight);
    });
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await toEnd();
  await expect(nav).not.toBeInViewport();
  await page.setViewportSize({ width: 1100, height: 844 });
  await toEnd();
  await expect(nav).toBeInViewport();
});
