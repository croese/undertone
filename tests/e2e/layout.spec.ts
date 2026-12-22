/**
 * Every page fits a narrow window: nothing makes the whole page scroll sideways. On a phone's width that's every lesson,
 * and the first question of every drill in each mode and level (PR 31 review: one lesson stood for all, and 18 were
 * too wide). Wide staves and tables scroll in their own boxes.
 */
import { readdirSync, readFileSync } from 'node:fs';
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
  // Bare URLs in the footnotes.
  '/course/ranges-and-melody',
  '/course/sentences',
  '/sandbox',
  '/settings',
  '/nowhere',
];
const LINKS = ['Home', 'Practice', 'Drills', 'Weak spots', 'Course', 'Sandbox', 'Settings'];

const overflow = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

/** Open every deeper dive, then wait for the text, the font and every staff: a page not yet drawn would pass. */
async function drawn(page: Page) {
  await expect(page.getByText('Loading the lesson…')).toHaveCount(0);
  await page.evaluate(async () => {
    for (const d of document.querySelectorAll('details')) d.open = true;
    await document.fonts.ready;
  });
  await expect(
    page.locator('figure[role="img"] > div[aria-hidden="true"]:not(:has(svg))'),
  ).toHaveCount(0);
  // A staff that fails to draw leaves a message in its place.
  await expect(page.getByText("The staff couldn't be drawn")).toHaveCount(0);
  // Labels are placed, and staves that follow their box drawn again, in the frames after.
  await page.evaluate(
    () =>
      new Promise((done) => {
        requestAnimationFrame(() => requestAnimationFrame(done));
      }),
  );
}

for (const width of [360, 390, 600, 768, 1000])
  test(`every page fits ${String(width)} px, with every link in sight`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    for (const path of PAGES) {
      await page.goto(path);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      await drawn(page);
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

test('a wide table in a lesson scrolls in its own box, and is still a table', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/course/identifying-intervals');
  const tables = page.getByRole('table');
  await expect(tables).not.toHaveCount(0);
  await drawn(page);
  await expect(tables.first().getByRole('columnheader').first()).toBeVisible();
  const scrolls = await tables.evaluateAll((all) =>
    all.some((t) => {
      const box = t.parentElement;
      if (!box || box.scrollWidth <= box.clientWidth) return false;
      box.scrollLeft = 1000;
      return box.scrollLeft > 0;
    }),
  );
  expect(scrolls).toBe(true);
});

/** Every kind of boxed table: Markdown's (ProseTable), a widget's own (ContrastExample), and a step grid (StepGrid). */
for (const lesson of ['identifying-intervals', 'contrast-in-a-rondo', 'the-son-clave'])
  test(`a boxed table has 16 px of space above and below: ${lesson}`, async ({ page }) => {
    await page.goto(`/course/${lesson}`);
    const tables = page.getByRole('table');
    await expect(tables).not.toHaveCount(0);
    await drawn(page);
    // Margins don't collapse through a scrolling box, so the box's and the table's add up (issue 33).
    const space = await tables.evaluateAll((all) =>
      all.map((t) => {
        const box = t.parentElement;
        if (!box) return [];
        const [outer, inner] = [getComputedStyle(box), getComputedStyle(t)];
        return [
          parseFloat(outer.marginTop) + parseFloat(inner.marginTop),
          parseFloat(outer.marginBottom) + parseFloat(inner.marginBottom),
        ];
      }),
    );
    for (const s of space) expect(s).toEqual([16, 16]);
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

/** Picks the drills' questions, from 0 to 1. Try others with LAYOUT_SEED=0.1 npx playwright test layout */
const SEED = Number(process.env.LAYOUT_SEED ?? 0.5);
/** Some drills open twelve or more pages in one test, and GitHub's runners are slow. */
const MANY_PAGES = 120_000;
const PHONE = { width: 390, height: 844 };

const CONTENT = 'src/content';
for (const chapter of readdirSync(`${CONTENT}/lessons`).sort())
  test(`every lesson fits a phone: ${chapter}`, async ({ page }) => {
    test.setTimeout(MANY_PAGES);
    await page.setViewportSize(PHONE);
    const lessons = readdirSync(`${CONTENT}/lessons/${chapter}`).filter((f) => f.endsWith('.mdx'));
    expect(lessons.length).toBeGreaterThan(0);
    for (const file of lessons) {
      const id = file.replace('.mdx', '');
      await page.goto(`/course/${id}`);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      await expect(page.getByRole('heading', { level: 1 })).not.toHaveText('Lesson not found');
      await drawn(page);
      expect.soft(await overflow(page), id).toBeLessThanOrEqual(0);
    }
  });

interface DrillFile {
  id: string;
  modes: string[];
  tiers: unknown[];
}
for (const file of readdirSync(`${CONTENT}/drills`).sort()) {
  const drill = JSON.parse(readFileSync(`${CONTENT}/drills/${file}`, 'utf8')) as DrillFile;
  test(`every first question fits a phone: ${drill.id}`, async ({ page }) => {
    test.setTimeout(MANY_PAGES);
    await page.setViewportSize(PHONE);
    // The same questions every time: the session's seed comes from Math.random.
    await page.addInitScript((r) => {
      Math.random = () => r;
    }, SEED);
    for (const mode of drill.modes)
      for (const tier of drill.tiers.keys()) {
        await page.goto(`/drills/${drill.id}?mode=${mode}&tier=${String(tier)}&questions=1`);
        await page.getByRole('button', { name: 'Start' }).click();
        await expect(page.getByRole('progressbar', { name: 'Session progress' })).toBeVisible();
        await drawn(page);
        const where = `${mode}, level ${String(tier + 1)}`;
        expect.soft(await overflow(page), where).toBeLessThanOrEqual(0);
      }
  });
}
