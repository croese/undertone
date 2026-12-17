/**
 * M7c acceptance: species counterpoint (book ch. 30.1–30.6): the two-part staff, writing against a cantus
 * firmus with the checker, a fix-it example, the species drill, and the Sandbox's Counterpoint tab.
 */
import { expect, test } from './fixtures';

test('lesson: a first-species example, and fixing the parallel octaves', async ({ page }) => {
  await page.goto('/course/first-species');
  await expect(
    page.getByRole('img', {
      name: /Every interval is a consonance.*Counterpoint \(treble clef\): D5, C5, E5/,
    }),
  ).toBeVisible();
  const fix = page.getByRole('region', { name: 'Fix the parallel octaves.' });
  await expect(fix.getByText('1 error, 0 warnings.')).toBeVisible();
  await expect(fix.getByText(/Parallel octaves from bar 3 to bar 4/)).toBeVisible();
  const staff = fix.getByRole('group', { name: 'Fix the parallel octaves.' });
  await staff.focus();
  // Select the 4th note (D5) and move it up to F5.
  for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('ArrowUp');
  await expect(fix.getByText('No errors or warnings: a correct counterpoint.')).toBeVisible();
  await page.screenshot({ path: test.info().outputPath('first-species.png'), fullPage: true });
});

test('lesson: fourth species draws the rest and the ties', async ({ page }) => {
  await page.goto('/course/fourth-species');
  await expect(
    page
      .getByRole('img', {
        name: /Counterpoint \(treble clef\): half rest, D5 half tied to, D5 half/,
      })
      .first(),
  ).toBeVisible();
  await page.screenshot({ path: test.info().outputPath('fourth-species.png'), fullPage: true });
});

test('drill: write a counterpoint, typed in', async ({ page }) => {
  await page.goto('/drills/counterpoint.first?mode=write&tier=0&questions=1');
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(page.getByRole('heading', { name: /Write a first-species/ })).toBeVisible();
  const entry = page.getByRole('group', { name: 'Your counterpoint' });
  await entry.focus();
  await page.keyboard.press('d');
  await page.keyboard.press('c');
  await expect(entry.getByText(/2 of \d+ notes written/)).toBeVisible();
  await page.getByRole('button', { name: /^Check/ }).click();
  await expect(page.getByRole('region', { name: 'Feedback' })).toContainText('still to write');
  await page.screenshot({ path: test.info().outputPath('counterpoint-drill.png'), fullPage: true });
});

test('sandbox: choose a species and show a solution', async ({ page }) => {
  await page.goto('/sandbox?tab=counterpoint');
  await page.getByLabel('Species').selectOption('3');
  await page.getByRole('button', { name: 'Show a solution' }).click();
  await expect(page.getByText('No errors or warnings: a correct counterpoint.')).toBeVisible();
  await page.screenshot({
    path: test.info().outputPath('sandbox-counterpoint.png'),
    fullPage: true,
  });
});
