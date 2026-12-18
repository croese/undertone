/**
 * M8d acceptance: binary, ternary, sonata and rondo forms (book ch. 24 and 25): an original piece with its timeline
 * and score, a named work's timeline with its links, and the two drills, read and heard.
 */
import { expect, test } from './fixtures';

/** Element screenshots draw the staves only with the keyboard dock out of the way. */
const HIDE_DOCK = '[data-keyboard-dock]{display:none !important}';

test('lesson: a rounded binary piece, its timeline, score and explanation', async ({ page }) => {
  await page.goto('/course/rounded-binary');
  await page.addStyleTag({ content: HIDE_DOCK });
  const example = page.locator('figure').filter({ hasText: 'An original rounded binary' }).first();
  const sections = example.getByRole('list', { name: 'Sections' });
  await expect(sections.getByRole('listitem')).toHaveCount(4);
  await expect(sections.getByLabel(/A \(repeat\)/)).toHaveCount(1);
  await expect(example.getByRole('list', { name: 'Keys' })).toContainText('C');
  await expect(example.getByRole('list', { name: 'Phrases' })).toContainText('a′ PAC');
  await expect(example.getByText(/In full: two-reprise continuous rounded binary\./)).toBeVisible();
  await expect(example.locator('.vf-stave').first()).toBeVisible();
  await example.getByRole('button', { name: '▶ Play the piece' }).click();
  await expect(example.getByRole('button', { name: '■ Stop' })).toBeVisible();
  await example.getByRole('button', { name: '■ Stop' }).click();
  await page.waitForTimeout(1200);
  await example.screenshot({ path: test.info().outputPath('rounded-binary.png') });
});

test('lesson: a quiz piece numbers its phrases as played until "Show the form"', async ({
  page,
}) => {
  await page.goto('/course/rounded-binary-or-ternary');
  await page.addStyleTag({ content: HIDE_DOCK });
  const quiz = page.locator('figure').filter({ hasText: 'Rounded binary or ternary?' });
  // No sections, repeats or "again" give the form away: eight numbered phrases, written out as played.
  const phrases = quiz.getByRole('list', { name: 'Phrases' });
  await expect(phrases.getByRole('listitem')).toHaveCount(8);
  await expect(phrases).not.toContainText('again');
  await expect(quiz.getByRole('list', { name: 'Sections' })).toHaveCount(0);
  await expect(quiz.locator('.vf-stave').first()).toBeVisible();
  await page.waitForTimeout(1200);
  await quiz.screenshot({ path: test.info().outputPath('quiz.png') });
  await quiz.getByRole('button', { name: 'Show the form' }).click();
  await expect(quiz.getByRole('list', { name: 'Sections' })).toBeVisible();
  await expect(quiz.getByRole('list', { name: 'Phrases' })).toContainText('a′ PAC');
  await expect(quiz.getByText(/rounded binary\./)).toBeVisible();
});

test('lesson: a quiz about a binary piece’s halves numbers its sections (PR 23 follow-up)', async ({
  page,
}) => {
  await page.goto('/course/sectional-and-continuous');
  const quiz = page.locator('figure').filter({ hasText: 'Listen to section 1' });
  // The caption's "section 1" is on the timeline and the score, with its repeat.
  await expect(quiz.getByRole('list', { name: 'Sections' })).toContainText('1 again');
  await expect(quiz.getByRole('list', { name: 'Phrases' })).toHaveCount(0);
  await expect(quiz.getByRole('button', { name: 'Show the form' })).toBeVisible();
});

test('lesson: the first binary piece shows what its text describes (PR 23 follow-up)', async ({
  page,
}) => {
  await page.goto('/course/binary-and-ternary');
  const first = page.locator('figure').filter({ hasText: 'each half is played twice' });
  // Sections, phrases, keys and cadences at once, not a quiz.
  await expect(
    first.getByRole('list', { name: 'Sections' }).getByLabel(/A \(repeat\)/),
  ).toHaveCount(1);
  await expect(first.getByRole('list', { name: 'Phrases' })).toContainText('PAC');
  await expect(first.getByRole('list', { name: 'Keys' })).toBeVisible();
  await expect(first.getByRole('button', { name: 'Show the form' })).toHaveCount(0);
});

test('lesson: a named work as a timeline and table, with its sources', async ({ page }) => {
  await page.goto('/course/sonata-form');
  await page.addStyleTag({ content: HIDE_DOCK });
  const work = page.locator('figure').filter({ hasText: 'K. 310' }).first();
  await expect(work.getByRole('list', { name: 'Sections' })).toContainText('Development');
  await expect(work.getByRole('list', { name: 'Keys' })).toContainText('C (III)');
  await expect(
    work.getByRole('row', { name: /Secondary theme 23–44 C major \(III\)/ }),
  ).toBeVisible();
  // The recapitulation's secondary theme from about bar 104, its closing after the ESC at bar 129.
  await expect(work.getByRole('row', { name: /Secondary theme 104–128 A minor/ })).toBeVisible();
  await expect(work.getByRole('row', { name: /Closing 129–133 A minor/ })).toBeVisible();
  await expect(work.getByRole('link', { name: 'IMSLP' })).toHaveAttribute(
    'href',
    /imslp\.org\/wiki\/Piano_Sonata_No\.8/,
  );
  await expect(work.getByRole('link', { name: /Open Music Theory/ })).toHaveAttribute(
    'href',
    /3\.08/,
  );
  await work.screenshot({ path: test.info().outputPath('k310.png') });
  // The miniature: large sections, the letter scheme and keys; no staff.
  const sonata = page.locator('figure').filter({ hasText: 'An original sonata form in miniature' });
  await expect(sonata.getByRole('list', { name: 'Form' })).toContainText('Dev');
  await expect(sonata.locator('.vf-stave')).toHaveCount(0);
  await expect(sonata.getByText(/sonata form\./)).toBeVisible();
  await sonata.screenshot({ path: test.info().outputPath('sonata.png') });
});

test('drill: binary and ternary forms, read', async ({ page }) => {
  await page.goto('/drills/form.binary?mode=read&tier=1&questions=1');
  await page.addStyleTag({ content: HIDE_DOCK });
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(page.getByRole('heading', { name: /which form is this piece/ })).toBeVisible();
  await expect(page.locator('.vf-stave').first()).toBeVisible();
  // Rounded binary or ternary: the same eight numbered phrases either way (PR 23 review).
  const prompt = page.getByRole('list', { name: 'Phrases' }).first();
  await expect(prompt.getByRole('listitem')).toHaveCount(8);
  await expect(page.getByRole('list', { name: 'Sections' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Ternary', exact: true }).click();
  const feedback = page.getByRole('region', { name: 'Feedback' });
  await expect(feedback).toContainText(/In full: .*(rounded binary|ternary)\./);
  await expect(feedback.getByRole('list', { name: 'Phrases' })).toBeVisible();
  await page.waitForTimeout(1200);
  await page.locator('main').screenshot({ path: test.info().outputPath('binary-read.png') });
});

test('drill: sectional or continuous, heard', async ({ page }) => {
  await page.goto('/drills/form.binary?mode=hear&tier=0&questions=1');
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(page.getByRole('heading', { name: /sectional or continuous/ })).toBeVisible();
  await expect(page.getByRole('list', { name: 'Sections' }).first()).toContainText('1 again');
  await expect(page.locator('.vf-stave')).toHaveCount(0);
  await page.getByRole('button', { name: 'Sectional', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Feedback' })).toContainText(
    /The first section ends with/,
  );
});

test('drill: sonata and rondo forms, read from a plan', async ({ page }) => {
  await page.goto('/drills/form.large?mode=read&tier=1&questions=1');
  await page.addStyleTag({ content: HIDE_DOCK });
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(page.getByRole('heading', { name: /The plan of a piece/ })).toBeVisible();
  const plan = page.getByRole('list', { name: 'Sections' }).first();
  await expect(plan.getByRole('listitem').first()).toHaveText('A');
  await expect(page.getByRole('list', { name: 'Keys' }).first()).toBeVisible();
  await page.getByRole('button', { name: 'Sonata form', exact: true }).click();
  const feedback = page.getByRole('region', { name: 'Feedback' });
  await expect(feedback.getByRole('list', { name: 'Form' })).toBeVisible();
  await page.locator('main').screenshot({ path: test.info().outputPath('large-read.png') });
});

test('drill: the key of a theme or episode, heard', async ({ page }) => {
  // Tier 2 asks the form or a key; retry until a key question comes up.
  for (let i = 0; i < 12; i++) {
    await page.goto('/drills/form.large?mode=hear&tier=2&questions=1');
    await page.getByRole('button', { name: 'Start' }).click();
    const heading = page.getByRole('heading', { level: 2 });
    await expect(heading).toBeVisible();
    if (!/Which key is section/.test((await heading.textContent()) ?? '')) continue;
    await expect(page.getByRole('list', { name: 'Sections' }).first()).toContainText(
      '1 (the tonic)',
    );
    await page.getByRole('button', { name: /^V: the dominant/ }).click();
    await expect(page.getByRole('region', { name: 'Feedback' })).toContainText(/is in .* of /);
    return;
  }
  throw new Error('no key question in 12 tries');
});

/** Read prompts draw their staff or timeline across the prompt (PR 22 review). */
for (const { drill, staff } of [
  { drill: 'form.binary?mode=read&tier=3', staff: true },
  { drill: 'form.large?mode=read&tier=1', staff: false },
  { drill: 'form.large?mode=hear&tier=1', staff: false },
])
  test(`drill prompt: ${drill} draws ${staff ? 'its staff and ' : ''}a timeline across the prompt`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1200, height: 900 });
    await page.goto(`/drills/${drill}&questions=1`);
    await page.addStyleTag({ content: HIDE_DOCK });
    await page.getByRole('button', { name: 'Start' }).click();
    await expect(page.getByRole('heading', { level: 2 })).toBeVisible();
    if (staff) {
      await expect(page.locator('.vf-stave').first()).toBeVisible();
      const box = await page.getByRole('img', { name: /^Question/ }).boundingBox();
      expect(box?.width ?? 0).toBeGreaterThan(500);
    }
    const box = await page.getByRole('figure', { name: 'Question' }).last().boundingBox();
    expect(box?.width ?? 0).toBeGreaterThan(500);
    await page.waitForTimeout(1200);
    await page.locator('main').screenshot({
      path: test.info().outputPath(`${drill.replace(/[?&=]/g, '-')}-prompt.png`),
    });
  });

/** Every staff in the ch. 24 lessons fits its box, on a desktop and a phone. */
for (const lesson of [
  'binary-and-ternary',
  'sectional-and-continuous',
  'balanced-binary',
  'rounded-binary',
  'simple-binary',
  'ternary-form',
  'rounded-binary-or-ternary',
])
  for (const width of [1280, 420])
    test(`lesson: ${lesson}: every staff fits its box at ${String(width)} px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(`/course/${lesson}`);
      await expect(page.locator('.vf-stave').first()).toBeVisible();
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

test('lesson: a named work’s table fits a phone', async ({ page }) => {
  await page.setViewportSize({ width: 420, height: 900 });
  await page.goto('/course/rondo-form');
  await page.addStyleTag({ content: HIDE_DOCK });
  const work = page.locator('figure').filter({ hasText: 'Pathétique' }).first();
  await expect(work.getByRole('table')).toBeVisible();
  const [figure, page_] = await Promise.all([
    work.boundingBox(),
    page.evaluate(() => document.documentElement.clientWidth),
  ]);
  expect((figure?.x ?? 0) + (figure?.width ?? 0)).toBeLessThanOrEqual(page_ + 0.5);
  await page.waitForTimeout(1200);
  await work.screenshot({ path: test.info().outputPath('pathetique-phone.png') });
});
