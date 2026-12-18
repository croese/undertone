/**
 * M8c acceptance: accompanimental textures and contrast between sections (book ch. 14 and 15): a pattern on the
 * staff and the step grid, the pattern player (patterns, mutes, tempo), the section comparison, and the two
 * drills.
 */
import { expect, test } from './fixtures';

/** Element screenshots draw the staves only with the keyboard dock out of the way. */
const HIDE_DOCK = '[data-keyboard-dock]{display:none !important}';

test('lesson: a pattern on the staff and the step grid', async ({ page }) => {
  await page.goto('/course/texture');
  await page.addStyleTag({ content: HIDE_DOCK });
  const example = page.locator('figure').filter({ hasText: 'One of the simplest accompaniments' });
  await expect(example.getByRole('img').first()).toHaveAccessibleName(
    /Repeated quarter-note chords over I V vi IV in C major/,
  );
  const grid = example.getByRole('table', { name: /step by step/ });
  await expect(grid.getByRole('row')).toHaveCount(3);
  await expect(grid.getByRole('cell', { name: 'beat 1: plays' }).first()).toBeVisible();
  await example.screenshot({ path: test.info().outputPath('quarters.png') });
});

test('lesson: the pattern player switches patterns and mutes parts', async ({ page }) => {
  await page.goto('/course/the-son-clave');
  await page.addStyleTag({ content: HIDE_DOCK });
  const player = page.locator('figure').filter({ hasText: 'Try it: the pattern player' });
  await player.getByRole('button', { name: 'The 3–2 son clave' }).click();
  const grid = player.getByRole('table', { name: /son clave, step by step/ });
  await expect(grid).toBeVisible();
  // Two bars, one block of rows each.
  await expect(grid.getByRole('rowheader', { name: 'Bar 2' })).toBeVisible();
  await expect(grid.getByRole('rowheader', { name: 'Clave' })).toHaveCount(2);
  await player.getByRole('group', { name: 'Parts' }).getByRole('button', { name: 'Clave' }).click();
  await expect(grid.getByRole('rowheader', { name: 'Clave' })).toHaveCount(0);
  await player.getByRole('button', { name: '▶ Play' }).click();
  await expect(player.getByRole('button', { name: '■ Stop' })).toBeVisible();
  await player.screenshot({ path: test.info().outputPath('son-clave.png') });
});

test('lesson: a contrast example marks what changes', async ({ page }) => {
  await page.goto('/course/elements-of-music');
  const example = page.locator('figure').filter({ hasText: 'Dynamics: the same notes' });
  const table = example.getByRole('table');
  await expect(table.getByRole('row', { name: /Dynamics/ })).toContainText('loud (changed)');
  await example.screenshot({ path: test.info().outputPath('contrast.png') });
  const quiz = page.locator('figure').filter({ hasText: 'Two things change here' });
  await expect(quiz.getByRole('table')).toHaveCount(0);
  await quiz.getByRole('button', { name: 'Show what changes' }).click();
  await expect(quiz.getByRole('table').getByText('(changed)')).toHaveCount(2);
});

test('drill: name an accompaniment from the staff and grid', async ({ page }) => {
  await page.goto('/drills/texture.accompaniment?mode=read&tier=0&questions=1');
  await page.addStyleTag({ content: HIDE_DOCK });
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(page.getByRole('heading', { name: /Which pattern is it/ })).toBeVisible();
  await expect(page.getByRole('table', { name: /step by step/ })).toBeVisible();
  await page.getByRole('button', { name: 'Alberti bass', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Feedback' })).toBeVisible();
  await page.screenshot({ path: test.info().outputPath('texture-read.png'), fullPage: true });
});

test('drill: which element changed between two sections', async ({ page }) => {
  await page.goto('/drills/contrast.sections?mode=hear&tier=0&questions=1');
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(page.getByRole('heading', { name: /What changes in the second/ })).toBeVisible();
  await expect(page.getByRole('list', { name: 'Sections' }).first()).toContainText('Section 1');
  await page.getByRole('button', { name: 'Dynamics', exact: true }).click();
  const feedback = page.getByRole('region', { name: 'Feedback' });
  // Right or wrong (the question is random), the feedback names the change and what stayed.
  await expect(feedback).toContainText(/in the first section, .* in the second\./);
  await expect(feedback).toContainText('Everything else stays: ');
  await page.screenshot({ path: test.info().outputPath('contrast-hear.png'), fullPage: true });
});

/**
 * Read prompts draw their staves and timelines across the prompt (PR 22 review): in the prompt's flex column a
 * staff of parts or a timeline used to shrink to 0 px, and drew nothing.
 */
const drills: { drill: string; staff: boolean; timeline: boolean }[] = [
  { drill: 'texture.accompaniment?mode=read&tier=0', staff: true, timeline: true },
  { drill: 'nct.melody?mode=read&tier=3', staff: true, timeline: false },
  { drill: 'phrase.forms?mode=read&tier=1', staff: true, timeline: false },
  { drill: 'contrast.sections?mode=hear&tier=0', staff: false, timeline: true },
  { drill: 'form.pop?mode=read&tier=0', staff: false, timeline: true },
];
for (const { drill, staff, timeline } of drills)
  test(`drill prompt: ${drill.split('?')[0] ?? ''} draws ${[staff && 'staves', timeline && 'a timeline'].filter(Boolean).join(' and ')} across the prompt`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1200, height: 900 });
    await page.goto(`/drills/${drill}&questions=1`);
    await page.addStyleTag({ content: HIDE_DOCK });
    await page.getByRole('button', { name: 'Start' }).click();
    await expect(page.getByRole('heading', { level: 2 })).toBeVisible();
    if (staff) {
      const stave = page.locator('.vf-stave').first();
      await expect(stave).toBeVisible();
      const box = await page.getByRole('img', { name: /^Question/ }).boundingBox();
      expect(box?.width ?? 0).toBeGreaterThan(500);
    }
    if (timeline) {
      const box = await page.getByRole('figure', { name: 'Question' }).last().boundingBox();
      expect(box?.width ?? 0).toBeGreaterThan(500);
    }
    await page.screenshot({
      path: test.info().outputPath(`${drill.split('?')[0] ?? 'drill'}-prompt.png`),
      fullPage: true,
    });
  });

/**
 * Every staff in the ch. 14 lessons fits its box: the pattern player wraps to fewer bars a line, and on a phone
 * scales a bar too wide to fit (PR 22 reviews).
 */
for (const lesson of [
  'texture',
  'chorale-texture',
  'arpeggiated-accompaniments',
  'block-chord-accompaniments',
  'afterbeats-and-offbeats',
  'the-son-clave',
  'distinctive-bass-lines',
])
  // Desktop, and a phone, where even one bar of sixteenths is too wide and the drawing is scaled down.
  for (const width of [1280, 420])
    test(`lesson: ${lesson}: every staff fits its box at ${String(width)} px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(`/course/${lesson}`);
      await expect(page.locator('.vf-stave').first()).toBeVisible();
      // Players open on their first pattern; try each.
      for (const player of await page
        .locator('figure')
        .filter({ hasText: 'Try it: the pattern player' })
        .all())
        for (const choice of await player
          .getByRole('group', { name: 'Pattern' })
          .getByRole('button')
          .all()) {
          await choice.click();
          await expect(player.locator('.vf-stave').first()).toBeVisible();
        }
      const overflowing = await page.evaluate(() =>
        [...document.querySelectorAll('svg')]
          .filter((svg) => svg.querySelector('.vf-stave'))
          .map((svg) => {
            const box = svg.parentElement?.closest('figure')?.getBoundingClientRect();
            return { svg: svg.getBoundingClientRect().width, box: box?.width ?? 0 };
          })
          .filter(({ svg, box }) => svg > box + 0.5),
      );
      expect(overflowing).toEqual([]);
    });
